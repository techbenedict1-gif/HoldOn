package com.holdon.shield

import android.app.Notification
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.content.Intent
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Device-wide link blocking without root. Android sends every app's DNS lookups to this local VPN
 * (only DNS is routed, no other traffic). Blocked domains get NXDOMAIN, everything else is forwarded
 * to a malware-filtering resolver (Quad9). Nothing is logged or uploaded.
 */
class DnsShieldService : VpnService() {
    companion object {
        const val VDNS = "10.111.222.1"
        @Volatile var running = false
        val blocked = AtomicInteger(0)
    }
    private var tun: ParcelFileDescriptor? = null
    private val pool = Executors.newFixedThreadPool(8)
    private val upstream: InetAddress by lazy { InetAddress.getByName("9.9.9.9") }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "STOP") { stopSelf(); return START_NOT_STICKY }
        if (!running) begin()
        return START_STICKY
    }

    private fun begin() {
        Blocklist.load(this)
        val n = Notification.Builder(this, Notif.CH).setSmallIcon(android.R.drawable.ic_lock_idle_lock)
            .setContentTitle("HoldOn DNS Shield is on").setContentText("Blocking known scam and phishing domains").build()
        Notif.post(this, 1, "HoldOn DNS Shield is on", "Blocking known scam and phishing domains")
        startForeground(2, n)
        tun = Builder().setSession("HoldOn DNS Shield").addAddress("10.111.222.2", 32)
            .addDnsServer(VDNS).addRoute(VDNS, 32).setBlocking(true).establish() ?: return
        running = true
        Thread { loop() }.start()
    }

    private fun loop() {
        val fd = tun ?: return
        val input = FileInputStream(fd.fileDescriptor); val output = FileOutputStream(fd.fileDescriptor)
        val buf = ByteArray(32767)
        while (running) {
            val n = try { input.read(buf) } catch (e: Exception) { break }
            if (n <= 0) { Thread.sleep(10); continue }
            val pkt = buf.copyOf(n)
            pool.execute { handle(pkt, output) }
        }
    }

    private fun handle(p: ByteArray, out: FileOutputStream) {
        if (p.size < 28 || (p[0].toInt() ushr 4) != 4) return
        val ihl = (p[0].toInt() and 0x0F) * 4
        if (p[9].toInt() != 17 || p.size < ihl + 8) return
        val dport = u16(p, ihl + 2); if (dport != 53) return
        val udpLen = u16(p, ihl + 4); if (ihl + udpLen > p.size) return
        val dns = p.copyOfRange(ihl + 8, ihl + udpLen)
        val q = parseQuestion(dns) ?: return
        val resp = if (Blocklist.isBlocked(q.first)) { blocked.incrementAndGet(); nxdomain(dns, q.second) } else forward(dns)
        resp ?: return
        synchronized(out) { out.write(reply(p, ihl, resp)) }
    }

    private fun u16(b: ByteArray, i: Int) = ((b[i].toInt() and 0xFF) shl 8) or (b[i + 1].toInt() and 0xFF)

    /** Returns (hostname, end offset of the question section). */
    private fun parseQuestion(d: ByteArray): Pair<String, Int>? {
        if (d.size < 17) return null
        var i = 12; val sb = StringBuilder()
        while (i < d.size) {
            val l = d[i].toInt() and 0xFF
            if (l == 0) { i++; break }
            if (l > 63 || i + 1 + l > d.size) return null
            if (sb.isNotEmpty()) sb.append('.')
            sb.append(String(d, i + 1, l, Charsets.US_ASCII)); i += 1 + l
        }
        return if (i + 4 <= d.size) Pair(sb.toString().lowercase(), i + 4) else null
    }

    private fun nxdomain(d: ByteArray, qEnd: Int): ByteArray {
        val r = d.copyOf(qEnd)
        r[2] = (r[2].toInt() or 0x80).toByte()        // response
        r[3] = 0x83.toByte()                           // recursion available + NXDOMAIN
        for (k in 6..11) r[k] = 0                      // no answer/authority/additional records
        return r
    }

    private fun forward(d: ByteArray): ByteArray? = try {
        DatagramSocket().use { s ->
            protect(s); s.soTimeout = 4000
            s.send(DatagramPacket(d, d.size, upstream, 53))
            val b = ByteArray(4096); val rp = DatagramPacket(b, b.size); s.receive(rp); b.copyOf(rp.length)
        }
    } catch (e: Exception) { null }

    private fun reply(p: ByteArray, ihl: Int, dns: ByteArray): ByteArray {
        val total = 20 + 8 + dns.size; val o = ByteArray(total)
        o[0] = 0x45; o[2] = (total shr 8).toByte(); o[3] = total.toByte(); o[6] = 0x40; o[8] = 64; o[9] = 17
        System.arraycopy(p, 16, o, 12, 4); System.arraycopy(p, 12, o, 16, 4)            // swap IPs
        var sum = 0; for (k in 0 until 20 step 2) sum += u16(o, k)
        while (sum shr 16 != 0) sum = (sum and 0xFFFF) + (sum shr 16)
        val ck = sum.inv() and 0xFFFF; o[10] = (ck shr 8).toByte(); o[11] = ck.toByte()
        o[20] = p[ihl + 2]; o[21] = p[ihl + 3]; o[22] = p[ihl]; o[23] = p[ihl + 1]       // swap ports
        val ul = 8 + dns.size; o[24] = (ul shr 8).toByte(); o[25] = ul.toByte()           // UDP checksum 0 is valid for IPv4
        System.arraycopy(dns, 0, o, 28, dns.size)
        return o
    }

    override fun onDestroy() { running = false; tun?.close(); pool.shutdownNow(); super.onDestroy() }
    override fun onRevoke() { stopSelf() }
}
