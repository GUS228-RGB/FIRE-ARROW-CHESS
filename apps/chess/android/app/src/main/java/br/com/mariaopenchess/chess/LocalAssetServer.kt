package br.com.mariaopenchess.chess

import android.content.Context
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Servidor HTTP local (somente 127.0.0.1) que entrega a interface do MARIA OPEN CHESS a partir dos assets do app.
 * Substitui o Node embutido para o cliente: a página fica em http://127.0.0.1:8800/, então o WebSocket ws://
 * para o IP do servidor não é conteúdo misto. Só responde GET; caminhos com ".." ou barra invertida são recusados.
 *
 * Mapa de caminhos (igual ao de apps/chess/src/shell.js, testado em Node):
 *   /              -> assets/web/index.html
 *   /lib/core/...  -> assets/lib/core/...
 *   /lib/net/...   -> assets/lib/net/...
 *   /shared/...    -> assets/shared/...
 *   demais         -> assets/web/...
 *
 * STATUS: código-fonte escrito, NÃO compilado nem executado em aparelho.
 */
class LocalAssetServer(private val context: Context, private val port: Int = DEFAULT_PORT) {
    private var server: ServerSocket? = null
    private var pool: ExecutorService? = null

    /** Abre a porta. Lança IOException se a porta estiver ocupada (a Activity mostra a mensagem). */
    @Synchronized
    fun start() {
        if (server != null) return
        val s = ServerSocket()
        s.reuseAddress = true
        s.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 16)
        val p = Executors.newFixedThreadPool(4)
        server = s
        pool = p
        Thread({
            while (!s.isClosed) {
                val sock = try { s.accept() } catch (_: Exception) { break }
                try { p.execute { handle(sock) } } catch (_: Exception) { sock.close() }
            }
        }, "maria-assets").apply { isDaemon = true }.start()
    }

    @Synchronized
    fun stop() {
        try { server?.close() } catch (_: Exception) { /* já fechado */ }
        pool?.shutdownNow()
        server = null
        pool = null
    }

    private fun handle(sock: Socket) {
        sock.use { sk ->
            sk.soTimeout = 5000
            val reader = BufferedReader(InputStreamReader(sk.getInputStream(), Charsets.ISO_8859_1))
            val requestLine = reader.readLine() ?: return
            if (requestLine.length > MAX_REQUEST_LINE) return
            var header = reader.readLine()
            var count = 0
            while (header != null && header.isNotEmpty() && count++ < MAX_HEADERS) header = reader.readLine()
            val out = sk.getOutputStream()
            val parts = requestLine.split(' ')
            if (parts.size < 2 || parts[0] != "GET") {
                respond(out, 405, "Method Not Allowed", "text/plain; charset=utf-8", "método não permitido".toByteArray())
                return
            }
            val asset = resolveAsset(parts[1].substringBefore('?'))
            val bytes = asset?.let { try { context.assets.open(it).use { s -> s.readBytes() } } catch (_: Exception) { null } }
            if (bytes == null) respond(out, 404, "Not Found", "text/plain; charset=utf-8", "não encontrado".toByteArray())
            else respond(out, 200, "OK", mimeOf(asset!!), bytes)
        }
    }

    companion object {
        const val DEFAULT_PORT = 8800
        private const val MAX_REQUEST_LINE = 2048
        private const val MAX_HEADERS = 100

        /** Converte a URL em caminho de asset, ou null se for inválido ou estiver fora da área permitida. */
        internal fun resolveAsset(rawPath: String): String? {
            val decoded = try { URLDecoder.decode(rawPath, "UTF-8") } catch (_: Exception) { return null }
            if (decoded.contains("..") || decoded.contains('\\') || decoded.contains('\u0000')) return null
            val p = if (decoded == "/") "/index.html" else decoded
            val asset = when {
                p.startsWith("/lib/core/") -> "lib/core/" + p.removePrefix("/lib/core/")
                p.startsWith("/lib/net/") -> "lib/net/" + p.removePrefix("/lib/net/")
                p.startsWith("/shared/") -> "shared/" + p.removePrefix("/shared/")
                else -> "web/" + p.removePrefix("/")
            }
            return if (asset.isEmpty() || asset.endsWith("/")) null else asset
        }

        internal fun mimeOf(path: String): String = when (path.substringAfterLast('.', "")) {
            "html" -> "text/html; charset=utf-8"
            "js" -> "text/javascript; charset=utf-8"
            "css" -> "text/css; charset=utf-8"
            "json" -> "application/json; charset=utf-8"
            "svg" -> "image/svg+xml"
            else -> "application/octet-stream"
        }

        private fun respond(out: OutputStream, code: Int, reason: String, type: String, body: ByteArray) {
            val head = "HTTP/1.1 $code $reason\r\nContent-Type: $type\r\nContent-Length: ${body.size}\r\n" +
                "Cache-Control: no-cache\r\nConnection: close\r\n\r\n"
            out.write(head.toByteArray(Charsets.ISO_8859_1))
            out.write(body)
            out.flush()
        }
    }
}
