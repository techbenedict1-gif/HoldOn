package com.holdon.shield

import android.content.Context
import androidx.work.*
import java.util.concurrent.TimeUnit

/** Periodic, battery-aware maintenance (WorkManager, minimum interval 15 min enforced by Android; timing is not exact).
 *  Jobs: refresh the domain blocklist, flush the event queue to the cloud when the user has signed in, re-check permission health. Requires androidx.work:work-runtime-ktx. */
class HoldOnBackgroundWorker(ctx: Context, p: WorkerParameters) : CoroutineWorker(ctx, p) {
    override suspend fun doWork(): Result {
        return try {
            Blocklist.update(applicationContext)
            HoldOnDeviceSecurityMonitor.check(applicationContext)
            Result.success()
        } catch (e: Exception) { if (runAttemptCount < 3) Result.retry() else Result.failure() }
    }
    companion object {
        fun schedule(ctx: Context) {
            val c = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("holdon-maintenance", ExistingPeriodicWorkPolicy.UPDATE,
                PeriodicWorkRequestBuilder<HoldOnBackgroundWorker>(6, TimeUnit.HOURS).setConstraints(c).build())
        }
    }
}
