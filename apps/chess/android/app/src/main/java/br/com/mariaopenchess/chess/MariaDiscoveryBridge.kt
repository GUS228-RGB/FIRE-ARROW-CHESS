package br.com.mariaopenchess.chess

import android.content.Context
import android.net.wifi.WifiManager
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException

/**
 * Ponte nativa da descoberta de servidores MARIA OPEN na rede Wi-Fi, exposta à WebView como
 * window.MariaNative.discover(timeoutMs). A WebView não faz UDP, então o broadcast é feito aqui.
 *
 * Formato (igual a packages/shared/discovery.js, porta 8790):
 *  pedido:  {"magic":"MARIA-OPEN","v":1,"t":"discover"} em broadcast
 *  resposta: pacote UDP unicast do servidor com {"magic":...,"t":"announce",...}
 * Devolve JSON: [{"address":"192.168.0.5","packet":"<texto do anúncio>"}]. A validação final é feita no JS,
 * com o mesmo validador do protocolo.
 *
 * STATUS: código-fonte escrito, NÃO compilado nem executado em aparelho nesta etapa.
 */
class MariaDiscoveryBridge(context: Context) {
    private val appContext = context.applicationContext

    @JavascriptInterface
    fun discover(timeoutMs: Int): String {
        val waitMs = timeoutMs.coerceIn(200, 3000).toLong()
        val wifi = appContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        // O MulticastLock evita que o Wi-Fi descarte pacotes de broadcast em modo de economia de energia.
        val lock = wifi?.createMulticastLock("maria-open-discovery")?.apply { setReferenceCounted(false); acquire() }
        return try {
            val found = LinkedHashMap<String, JSONObject>()
            DatagramSocket(0).use { sock ->
                sock.broadcast = true
                sock.soTimeout = 200
                val request = REQUEST.toByteArray(Charsets.UTF_8)
                for (target in broadcastTargets()) {
                    try { sock.send(DatagramPacket(request, request.size, target, PORT)) } catch (_: Exception) { /* alvo indisponível */ }
                }
                val buf = ByteArray(MAX_PACKET)
                val end = System.currentTimeMillis() + waitMs
                while (System.currentTimeMillis() < end) {
                    val p = DatagramPacket(buf, buf.size)
                    try { sock.receive(p) } catch (_: SocketTimeoutException) { continue }
                    val addr = p.address?.hostAddress ?: continue
                    val text = String(p.data, p.offset, p.length, Charsets.UTF_8)
                    found.putIfAbsent(addr, JSONObject().put("address", addr).put("packet", text))
                }
            }
            JSONArray().also { arr -> found.values.forEach { arr.put(it) } }.toString()
        } catch (_: Exception) {
            "[]"
        } finally {
            lock?.let { if (it.isHeld) it.release() }
        }
    }

    /** 255.255.255.255 e o broadcast de cada rede IPv4 ativa do aparelho. */
    private fun broadcastTargets(): List<InetAddress> {
        val out = LinkedHashSet<InetAddress>()
        out.add(InetAddress.getByName("255.255.255.255"))
        try {
            val all = NetworkInterface.getNetworkInterfaces() ?: return out.toList()
            for (ni in java.util.Collections.list(all)) {
                if (!ni.isUp || ni.isLoopback) continue
                for (ia in ni.interfaceAddresses) ia.broadcast?.let { out.add(it) }
            }
        } catch (_: Exception) { /* sem lista de interfaces: fica só o broadcast global */ }
        return out.toList()
    }

    companion object {
        const val PORT = 8790
        const val MAX_PACKET = 512
        const val REQUEST = "{\"magic\":\"MARIA-OPEN\",\"v\":1,\"t\":\"discover\"}"
    }
}
