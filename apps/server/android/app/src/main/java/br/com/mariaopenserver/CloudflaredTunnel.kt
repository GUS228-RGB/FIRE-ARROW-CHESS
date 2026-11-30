package br.com.mariaopenserver

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader

/**
 * Túnel pela Cloudflare (cloudflared, endereço https://...trycloudflare.com): o provedor preferido no app.
 * O binário vai dentro do APK como libcloudflared.so (arm64) e é executado a partir de nativeLibraryDir.
 * Protocolo de arquivos igual ao do SshTunnel: o Node pede em tunnel-req.json com "provider":"cf";
 * a resposta vai em tunnel-url.json ({id,url} | {id,error} | {id,down:true}).
 * Sem o binário (ex.: aparelho de 32 bits), responde erro e o Node cai para o SSH/localtunnel.
 */
object CloudflaredTunnel {
    private var proc: Process? = null
    private var runningId = ""
    @Volatile private var gotUrl = false
    private val URL_RE = Regex("https://(?!api\\.)[a-z0-9-]+\\.trycloudflare\\.com", RegexOption.IGNORE_CASE)

    private fun reqFile(ctx: Context) = File(NodeRuntime.runtimeDir(ctx), "tunnel-req.json")
    private fun urlFile(ctx: Context) = File(NodeRuntime.runtimeDir(ctx), "tunnel-url.json")
    private fun answer(ctx: Context, o: JSONObject) {
        val tmp = File(NodeRuntime.runtimeDir(ctx), "tunnel-url.json.tmp")
        tmp.writeText(o.toString()); tmp.renameTo(urlFile(ctx))
    }

    @Synchronized
    fun tick(ctx: Context) {
        val rf = reqFile(ctx)
        if (!rf.exists()) { if (proc != null || runningId.isNotEmpty()) stop(); return }
        val req = try { JSONObject(rf.readText()) } catch (_: Exception) { return }
        if (req.optString("provider") != "cf") return
        val id = req.optString("id")
        if (id == runningId) {
            val p = proc
            if (p != null && !p.isAlive) {
                // caiu depois de ter dado o endereço = túnel derrubado; caiu antes = erro (o Node tenta o próximo provedor)
                answer(ctx, if (gotUrl) JSONObject().put("id", id).put("down", true)
                            else JSONObject().put("id", id).put("error", "o cloudflared encerrou sem gerar o endereço (veja cloudflared.log)"))
                kill()   // mantém runningId: não relança enquanto o Node ainda não tirou o pedido
            }
            return
        }
        stop(); runningId = id; gotUrl = false
        val port = req.optInt("port")
        val bin = File(ctx.applicationInfo.nativeLibraryDir, "libcloudflared.so")
        if (!bin.exists()) {
            answer(ctx, JSONObject().put("id", id).put("error", "o Cloudflare não vem neste aparelho (precisa de arm64)"))
            return
        }
        val home = NodeRuntime.runtimeDir(ctx)
        Thread {
            try {
                val pb = ProcessBuilder(bin.absolutePath, "tunnel", "--no-autoupdate", "--protocol", "http2", "--url", "http://127.0.0.1:" + port)
                pb.redirectErrorStream(true)
                pb.directory(home)
                val env = pb.environment()
                env["HOME"] = home.absolutePath
                env["TMPDIR"] = home.absolutePath
                // o Android não tem /etc/resolv.conf nem /etc/ssl/certs: damos o DNS e a pasta de certificados
                env["CLOUDFLARED_DNS"] = "1.1.1.1:53,8.8.8.8:53"
                env["SSL_CERT_DIR"] = "/apex/com.android.conscrypt/cacerts:/system/etc/security/cacerts"
                val p = pb.start()
                synchronized(this) { proc = p }
                val found = booleanArrayOf(false)
                // watchdog: sem endereço em 40 s, desiste e deixa o Node tentar o próximo provedor
                Thread {
                    try { Thread.sleep(40000) } catch (_: InterruptedException) { return@Thread }
                    synchronized(this) {
                        if (!found[0] && runningId == id) {
                            answer(ctx, JSONObject().put("id", id).put("error", "o Cloudflare não devolveu o endereço a tempo"))
                            kill()
                        }
                    }
                }.start()
                // lê a saída até o processo terminar (também evita que o buffer trave o cloudflared)
                val log = File(home, "cloudflared.log")   // primeiras linhas da saída, para diagnosticar (ex.: DNS no Android)
                try { log.writeText("") } catch (_: Exception) {}
                var logged = 0
                BufferedReader(InputStreamReader(p.inputStream)).forEachLine { line ->
                    if (logged < 200) { logged++; try { log.appendText(line + "\n") } catch (_: Exception) {} }
                    if (!found[0]) {
                        val m = URL_RE.find(line)?.value
                        if (m != null) synchronized(this) {
                            found[0] = true; gotUrl = true
                            if (runningId == id) answer(ctx, JSONObject().put("id", id).put("url", m.lowercase()))
                        }
                    }
                }
            } catch (e: Exception) {
                synchronized(this) { if (runningId == id) answer(ctx, JSONObject().put("id", id).put("error", e.message ?: e.javaClass.simpleName)) }
            }
        }.start()
    }

    @Synchronized
    private fun kill() { try { proc?.destroy() } catch (_: Exception) {}; proc = null }

    @Synchronized
    fun stop() { try { proc?.destroy() } catch (_: Exception) {}; proc = null; runningId = "" }
}
