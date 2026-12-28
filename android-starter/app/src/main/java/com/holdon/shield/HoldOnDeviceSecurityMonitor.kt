package com.holdon.shield

import android.content.Context
import android.os.Build
import android.provider.Settings

/** Reports only what unprivileged APIs can show. It cannot detect rooting reliably, cannot inspect other apps' data, and does not claim to. */
object HoldOnDeviceSecurityMonitor {
    fun check(ctx: Context) {
        val q = HoldOnLocalEventQueue(ctx)
        val unknownSrc = try { Settings.Secure.getInt(ctx.contentResolver, "install_non_market_apps", 0) == 1 } catch (e: Exception) { false }
        if (Build.VERSION.SDK_INT < 28 && unknownSrc) q.enqueue("device", "medium", "settings", "Installing apps from unknown sources is enabled.", "unknown_sources")
        val patch = Build.VERSION.SECURITY_PATCH
        if (patch.length >= 7) { val y = patch.take(4).toIntOrNull() ?: 9999; val nowY = java.util.Calendar.getInstance().get(java.util.Calendar.YEAR); if (nowY - y >= 1) q.enqueue("device", "low", "os", "Android security patch level is older than a year ($patch).", "patch_old") }
        for (a in AppAuditor.scan(ctx).filter { it.score >= 60 }.take(10)) q.enqueue("app", "medium", a.pkg, "App ${a.label} requests a risky combination of permissions.", a.pkg)
    }
}
