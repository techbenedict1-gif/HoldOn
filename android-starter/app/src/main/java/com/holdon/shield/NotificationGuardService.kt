package com.holdon.shield

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Reads incoming notifications (SMS, WhatsApp, email, social) ONLY after the user grants
 * Settings > Notification access. Text is analysed on the device and never stored or sent anywhere.
 */
class NotificationGuardService : NotificationListenerService() {
    private lateinit var engine: EngineBridge
    private val seen = LinkedHashSet<Int>()

    override fun onCreate() { super.onCreate(); engine = EngineBridge(this) }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return
        val n = sbn.notification
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        val ex = n.extras
        val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val body = (ex.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: ex.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        val text = "$title\n$body".trim()
        if (text.length < 15) return
        val key = (sbn.key + text).hashCode()
        if (!seen.add(key)) return
        if (seen.size > 300) seen.remove(seen.first())

        engine.analyze(text) { v ->
            if (v.score >= 60) {
                // Optional "neutralise": remove the scam notification so it is not tapped by accident.
                if (Prefs.of(this).getBoolean("hideScams", false)) cancelNotification(sbn.key)
                val why = v.family?.let { "Looks like: $it. ${v.verify ?: ""}" } ?: (v.why.firstOrNull() ?: "Several scam tricks detected.")
                Notif.scam(this, key, "HoldOn: likely scam (${v.score}/100)", why, v.score, v.family, v.why.firstOrNull())
            }
        }
    }
}
