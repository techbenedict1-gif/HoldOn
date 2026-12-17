package com.holdon.shield

import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings

data class AppRisk(val pkg: String, val label: String, val score: Int, val why: List<String>)

/** Reads what the OS allows a normal app to read: installed apps, their declared permissions, installer, and enabled special accesses. */
object AppAuditor {
    private val STORES = setOf("com.android.vending", "com.sec.android.app.samsungapps", "com.huawei.appmarket", "com.amazon.venezia", "com.xiaomi.mipicks", "com.heytap.market", "com.oppo.market")

    @Suppress("DEPRECATION")
    fun scan(ctx: Context): List<AppRisk> {
        val pm = ctx.packageManager
        val acc = Settings.Secure.getString(ctx.contentResolver, "enabled_accessibility_services").orEmpty()
        val lis = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners").orEmpty()
        val admins = (ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager).activeAdmins?.map { it.packageName }.orEmpty()
        val flags = PackageManager.GET_PERMISSIONS or PackageManager.GET_SERVICES
        return pm.getInstalledPackages(flags).filter { it.packageName != ctx.packageName }.mapNotNull { pi ->
            val ai = pi.applicationInfo ?: return@mapNotNull null
            if (ai.flags and ApplicationInfo.FLAG_SYSTEM != 0 && ai.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP == 0) return@mapNotNull null
            val perms = pi.requestedPermissions?.toSet().orEmpty(); val why = ArrayList<String>(); var s = 0
            val accOn = acc.contains(pi.packageName + "/"); val lisOn = lis.contains(pi.packageName + "/")
            val overlay = "android.permission.SYSTEM_ALERT_WINDOW" in perms
            if (accOn) { s += 40; why.add("Accessibility service is ON. It can read your screen and tap for you.") }
            if (lisOn) { s += 25; why.add("Can read all your notifications, including codes.") }
            if (pi.packageName in admins) { s += 25; why.add("Is a device administrator.") }
            if ("android.permission.READ_SMS" in perms || "android.permission.RECEIVE_SMS" in perms) { s += 25; why.add("Can read your text messages.") }
            if ("android.permission.SEND_SMS" in perms) { s += 10; why.add("Can send text messages.") }
            if (overlay) { s += 15; why.add("Can draw over other apps.") }
            if ("android.permission.REQUEST_INSTALL_PACKAGES" in perms) { s += 15; why.add("Can install other apps.") }
            if (accOn && overlay) { s += 20; why.add("Accessibility plus overlay is the classic banking-trojan pattern.") }
            val installer = if (Build.VERSION.SDK_INT >= 30) runCatching { pm.getInstallSourceInfo(pi.packageName).installingPackageName }.getOrNull() else pm.getInstallerPackageName(pi.packageName)
            if (installer == null || installer !in STORES) { s += 20; why.add("Installed outside an official app store.") }
            if (s >= 20) AppRisk(pi.packageName, pm.getApplicationLabel(ai).toString(), minOf(100, s), why) else null
        }.sortedByDescending { it.score }
    }
}
