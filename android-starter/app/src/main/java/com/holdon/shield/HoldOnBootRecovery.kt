package com.holdon.shield

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** After reboot or app update, re-schedule background work. It does NOT silently start a VPN (Android requires the user's consent flow) and does not claim protection is active until HoldOnPermissionManager says so. */
class HoldOnBootRecovery : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) HoldOnBackgroundWorker.schedule(ctx)
    }
}
