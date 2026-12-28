package com.holdon.shield

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.security.MessageDigest

/**
 * Persistent local event queue (UNBUILT/UNTESTED on a device: no Android toolchain in the authoring sandbox).
 * Stores only metadata about detections, never message text. Duplicate events are dropped by a content-free key
 * (category + source package + hash of the evaluated indicator) within a window.
 */
class HoldOnLocalEventQueue(ctx: Context) : SQLiteOpenHelper(ctx, "holdon_events.db", null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE events(id INTEGER PRIMARY KEY, dedupe TEXT UNIQUE, category TEXT, severity TEXT, source TEXT, summary TEXT, at INTEGER, synced INTEGER DEFAULT 0)")
    }
    override fun onUpgrade(db: SQLiteDatabase, o: Int, n: Int) {}

    /** Returns true if a new event was stored, false if it was a duplicate inside the window. */
    fun enqueue(category: String, severity: String, source: String, summary: String, indicator: String, windowMs: Long = 6 * 3600_000L): Boolean {
        val key = sha(category + "|" + source + "|" + indicator)
        val db = writableDatabase
        db.delete("events", "at < ? AND synced = 1", arrayOf((System.currentTimeMillis() - 30L * 86400_000).toString()))
        db.rawQuery("SELECT at FROM events WHERE dedupe = ?", arrayOf(key)).use { c ->
            if (c.moveToFirst()) { if (System.currentTimeMillis() - c.getLong(0) < windowMs) return false; db.delete("events", "dedupe = ?", arrayOf(key)) }
        }
        val v = ContentValues().apply { put("dedupe", key); put("category", category); put("severity", severity); put("source", source); put("summary", summary.take(200)); put("at", System.currentTimeMillis()) }
        return db.insert("events", null, v) != -1L
    }
    fun pending(limit: Int = 50): List<Map<String, Any>> = readableDatabase.rawQuery("SELECT id,category,severity,source,summary,at FROM events WHERE synced=0 ORDER BY at LIMIT ?", arrayOf(limit.toString())).use { c ->
        val out = ArrayList<Map<String, Any>>(); while (c.moveToNext()) out.add(mapOf("id" to c.getLong(0), "category" to c.getString(1), "severity" to c.getString(2), "source" to c.getString(3), "summary" to c.getString(4), "at" to c.getLong(5))); out }
    fun markSynced(ids: List<Long>) { ids.forEach { writableDatabase.execSQL("UPDATE events SET synced=1 WHERE id=?", arrayOf(it)) } }
    private fun sha(s: String) = MessageDigest.getInstance("SHA-256").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }
}
