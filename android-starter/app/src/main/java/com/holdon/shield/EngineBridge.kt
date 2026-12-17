package com.holdon.shield

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import org.json.JSONTokener

data class Verdict(val score: Int, val lvl: Int, val family: String?, val verify: String?, val why: List<String>)

/** Runs the exact same JavaScript engine as the web app and the browser extension, in a hidden offline WebView. */
class EngineBridge(ctx: Context) {
    private val main = Handler(Looper.getMainLooper())
    private var web: WebView? = null
    private var ready = false
    private val queue = ArrayDeque<() -> Unit>()

    init {
        main.post {
            val w = WebView(ctx.applicationContext)
            w.settings.javaScriptEnabled = true
            w.settings.blockNetworkLoads = true
            w.webViewClient = object : WebViewClient() {
                override fun onPageFinished(v: WebView, url: String) { ready = true; while (queue.isNotEmpty()) queue.removeFirst()() }
            }
            w.loadUrl("file:///android_asset/engine.html")
            web = w
        }
    }

    fun analyze(text: String, cb: (Verdict) -> Unit) {
        val job = {
            web?.evaluateJavascript("holdonAnalyze(${JSONObject.quote(text)})") { raw ->
                runCatching {
                    val j = JSONObject(JSONTokener(raw).nextValue() as String)
                    val why = j.getJSONArray("why"); 
                    cb(Verdict(j.getInt("score"), j.getInt("lvl"),
                        if (j.isNull("family")) null else j.getString("family"),
                        if (j.isNull("verify")) null else j.getString("verify"),
                        (0 until why.length()).map { why.getString(it) }))
                }
            }; Unit
        }
        main.post { if (ready) job() else queue.addLast(job) }
    }
}
