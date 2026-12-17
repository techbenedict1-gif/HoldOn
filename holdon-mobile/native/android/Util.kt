package com.holdon.shield

import android.app.*
import android.content.Context
import android.content.Intent
import android.net.Uri
import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

object Notif {
    const val CH = "holdon_alerts"
    fun post(ctx: Context, id: Int, title: String, text: String) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(NotificationChannel(CH, "HoldOn alerts", NotificationManager.IMPORTANCE_HIGH))
        val pi = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(id, Notification.Builder(ctx, CH).setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title).setContentText(text).setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(pi).setAutoCancel(true).build())
    }

    /** Scam alert with action buttons: "What to do" opens the Help Center, "Call my bank" opens the dialer (the user taps call). */
    @Suppress("DEPRECATION")
    fun scam(ctx: Context, id: Int, title: String, text: String, score: Int, family: String?, why: String?) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(NotificationChannel(CH, "HoldOn alerts", NotificationManager.IMPORTANCE_HIGH))
        val open = Intent(ctx, MainActivity::class.java).putExtra("help", true).putExtra("score", score)
            .putExtra("family", family).putExtra("why", why).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = Notification.Builder(ctx, CH).setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title).setContentText(text).setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(pi).setAutoCancel(true)
            .addAction(Notification.Action.Builder(android.R.drawable.ic_menu_help, "What to do", pi).build())
        val bank = Prefs.of(ctx).getString("bankNumber", "").orEmpty()
        if (bank.isNotBlank()) {
            val dial = PendingIntent.getActivity(ctx, id + 1, Intent(Intent.ACTION_DIAL, Uri.parse("tel:$bank")), PendingIntent.FLAG_IMMUTABLE)
            b.addAction(Notification.Action.Builder(android.R.drawable.sym_action_call, "Call my bank", dial).build())
        }
        nm.notify(id, b.build())
    }
}

object Prefs { fun of(ctx: Context) = ctx.getSharedPreferences("holdon", Context.MODE_PRIVATE) }

/** Domains (feed + personal) and phone numbers. All local. */
object Blocklist {
    @Volatile private var domains: Set<String> = emptySet()
    @Volatile private var numbers: Set<String> = emptySet()
    private val WANGIRI = setOf("242","246","264","268","284","345","441","473","649","664","721","758","767","784","809","829","849","868","869","876")

    fun load(ctx: Context) {
        val f = File(ctx.filesDir, "blocklist.txt")
        val d = HashSet<String>()
        if (f.exists()) f.forEachLine { val x = it.trim().lowercase(); if (x.isNotEmpty() && !x.startsWith("#")) d.add(x) }
        d.addAll(Prefs.of(ctx).getStringSet("personalDomains", emptySet()) ?: emptySet())
        domains = d
        numbers = Prefs.of(ctx).getStringSet("personalNumbers", emptySet()) ?: emptySet()
    }
    fun size() = domains.size
    fun isBlocked(host: String): Boolean {
        var h = host.lowercase().trimEnd('.')
        while (true) { if (h in domains) return true; val i = h.indexOf('.'); if (i < 0) return false; h = h.substring(i + 1) }
    }
    fun isNumberBlocked(digits: String, blockWangiri: Boolean): Boolean {
        if (digits.length >= 8 && numbers.any { it.takeLast(9) == digits.takeLast(9) }) return true
        return blockWangiri && digits.length == 11 && digits.startsWith("1") && digits.substring(1, 4) in WANGIRI
    }
}

/** Downloads the free OpenPhish community feed (non-commercial licence; swap for a licensed feed if you monetise). Call off the main thread. */
object FeedUpdater {
    private val SHARED = setOf("google.com","github.io","weebly.com","blogspot.com","wixsite.com","netlify.app","pages.dev","web.app","firebaseapp.com","herokuapp.com","vercel.app","glitch.me","wordpress.com","amazonaws.com","cloudfront.net","workers.dev")
    fun update(ctx: Context): Int {
        return try {
            val c = URL("https://openphish.com/feed.txt").openConnection() as HttpURLConnection
            c.connectTimeout = 15000; c.readTimeout = 30000
            val out = HashSet<String>()
            c.inputStream.bufferedReader().useLines { ls -> ls.forEach { line ->
                runCatching { URI(line.trim()).host?.lowercase() }.getOrNull()?.let { h ->
                    val reg = h.split('.').takeLast(2).joinToString(".")
                    if (reg !in SHARED && h !in SHARED) out.add(h)
                } } }
            if (out.isNotEmpty()) File(ctx.filesDir, "blocklist.txt").writeText(out.joinToString("\n"))
            Blocklist.load(ctx); out.size
        } catch (e: Exception) { 0 }
    }
}
