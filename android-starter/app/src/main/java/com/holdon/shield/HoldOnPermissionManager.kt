package com.holdon.shield

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Honest per-capability state. UNBUILT/UNTESTED on a device. A capability is ACTIVE only when its grant is verifiably present. */
enum class Health { ACTIVE, DEGRADED, PAUSED, UNAVAILABLE }

data class Capability(val id: String, val title: String, val why: String, val health: Health, val detail: String, val settingsIntent: Intent?)

object HoldOnPermissionManager {
    /** Each capability is requested only from its own screen (contextual), never all at first launch. */
    fun snapshot(ctx: Context): List<Capability> {
        val p = Prefs.of(ctx)
        val list = ArrayList<Capability>()
        val notifListener = NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName)
        list += Capability("notification_access", "Message and notification scanning",
            "Lets HoldOn read the text of incoming notifications on this device to spot scams. Text is analysed on the device and not stored or uploaded.",
            when { !notifListener -> Health.UNAVAILABLE; p.getBoolean("off_notif", false) -> Health.PAUSED; else -> Health.ACTIVE },
            if (notifListener) "Notification access granted." else "Not granted. Turn on in Settings > Notification access.",
            Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        val postOk = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        list += Capability("alerts", "Security alerts", "Lets HoldOn show you a warning. Alert text on the lock screen is kept generic.",
            if (postOk && NotificationManagerCompat.from(ctx).areNotificationsEnabled()) Health.ACTIVE else Health.UNAVAILABLE,
            if (postOk) "Alerts allowed." else "Alerts blocked by the system.", Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName))
        val vpnPrepared = VpnService.prepare(ctx) == null
        list += Capability("network_protection", "Network protection (local DNS filter)", "Blocks known bad domains using a local VPN-style filter. Traffic is not sent to HoldOn servers.",
            when { !vpnPrepared -> Health.UNAVAILABLE; p.getBoolean("off_dns", false) -> Health.PAUSED; DnsShieldService.running -> Health.ACTIVE; else -> Health.DEGRADED },
            if (!vpnPrepared) "VPN permission not granted." else if (DnsShieldService.running) "Filter running." else "Permission granted but the filter is not running.", null)
        val battery = (ctx.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(ctx.packageName)
        list += Capability("background_reliability", "Background reliability", "Some phones stop background apps. Excluding HoldOn from battery optimisation keeps scheduled checks running. Optional.",
            if (battery) Health.ACTIVE else Health.DEGRADED, if (battery) "Excluded from battery optimisation." else "Battery optimisation may delay checks.", Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        return list
    }
    /** Overall state is the worst capability the user has not deliberately paused. */
    fun overall(ctx: Context): Health { val s = snapshot(ctx).filter { it.health != Health.PAUSED }; return when { s.isEmpty() -> Health.PAUSED; s.any { it.health == Health.UNAVAILABLE } -> Health.DEGRADED; s.any { it.health == Health.DEGRADED } -> Health.DEGRADED; else -> Health.ACTIVE } }
    fun setPaused(ctx: Context, id: String, paused: Boolean) { Prefs.of(ctx).edit().putBoolean(when (id) { "notification_access" -> "off_notif"; "network_protection" -> "off_dns"; else -> "off_$id" }, paused).apply() }
}
