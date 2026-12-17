package com.holdon.shield

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.net.VpnService
import android.provider.Settings
import com.facebook.react.bridge.*
import org.json.JSONArray
import org.json.JSONObject

/** JavaScript name: NativeModules.HoldOn. Every method resolves a Promise so the JS side never blocks. */
class HoldOnModule(private val rc: ReactApplicationContext) : ReactContextBaseJavaModule(rc), ActivityEventListener {
    init { rc.addActivityEventListener(this) }
    override fun getName() = "HoldOn"

    private fun newTask(i: Intent) = i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    @ReactMethod fun status(p: Promise) {
        try {
            val lis = Settings.Secure.getString(rc.contentResolver, "enabled_notification_listeners").orEmpty()
            val role = rc.getSystemService(RoleManager::class.java)
            Blocklist.load(rc)
            p.resolve(JSONObject().put("notif", lis.contains(rc.packageName)).put("dns", DnsShieldService.running)
                .put("call", role.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)).put("listSize", Blocklist.size())
                .put("blockedDns", DnsShieldService.blocked.get()).toString())
        } catch (e: Exception) { p.reject("status", e) }
    }
    @ReactMethod fun openNotificationAccess(p: Promise) { rc.startActivity(newTask(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))); p.resolve(true) }
    @ReactMethod fun startDns(p: Promise) {
        val a = currentActivity ?: return p.resolve(false)
        val i = VpnService.prepare(a)
        if (i != null) a.startActivityForResult(i, 10) else rc.startService(Intent(rc, DnsShieldService::class.java))
        p.resolve(true)
    }
    @ReactMethod fun stopDns(p: Promise) { rc.startService(Intent(rc, DnsShieldService::class.java).setAction("STOP")); p.resolve(true) }
    @ReactMethod fun requestCallGuard(p: Promise) {
        val a = currentActivity ?: return p.resolve(false)
        a.startActivityForResult(rc.getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), 11); p.resolve(true)
    }
    @ReactMethod fun updateFeed(p: Promise) { Thread { p.resolve(FeedUpdater.update(rc)) }.start() }
    @ReactMethod fun setBlocklist(domains: ReadableArray, numbers: ReadableArray, p: Promise) {
        val d = HashSet<String>(); for (i in 0 until domains.size()) domains.getString(i)?.let { d.add(it.lowercase()) }
        val n = HashSet<String>(); for (i in 0 until numbers.size()) numbers.getString(i)?.let { n.add(it) }
        Prefs.of(rc).edit().putStringSet("personalDomains", d).putStringSet("personalNumbers", n).apply(); Blocklist.load(rc); p.resolve(true)
    }
    @ReactMethod fun audit(p: Promise) {
        Thread {
            try {
                val a = JSONArray()
                AppAuditor.scan(rc).forEach { a.put(JSONObject().put("pkg", it.pkg).put("label", it.label).put("score", it.score).put("why", JSONArray(it.why))) }
                p.resolve(a.toString())
            } catch (e: Exception) { p.reject("audit", e) }
        }.start()
    }
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == 10 && resultCode == Activity.RESULT_OK) rc.startService(Intent(rc, DnsShieldService::class.java))
    }
    override fun onNewIntent(intent: Intent) {}
}
