package br.com.mariaopenchess.chess

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.TextView

/**
 * Tela do MARIA OPEN CHESS. Um servidor HTTP local (LocalAssetServer) entrega a interface em
 * http://127.0.0.1:8800/. A ponte MariaNative (MariaDiscoveryBridge) faz a descoberta UDP na rede Wi-Fi.
 * Não usa Node.js nem Termux.
 *
 * STATUS: código-fonte escrito, NÃO compilado nem executado em aparelho.
 */
class ChessWebActivity : Activity() {
    private var web: WebView? = null
    private var assets: LocalAssetServer? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val local = LocalAssetServer(this)
        try {
            local.start()
        } catch (e: Exception) {
            // Porta 8800 ocupada por outro app: mostra o motivo em vez de fechar sem aviso.
            setContentView(TextView(this).apply {
                text = "Não foi possível iniciar a interface local (porta ${LocalAssetServer.DEFAULT_PORT} em uso).\n\nFeche o outro aplicativo que usa essa porta e abra o MARIA OPEN CHESS novamente.\n\nDetalhe: ${e.message}"
                setPadding(48, 48, 48, 48)
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.rgb(20, 23, 28))
            })
            return
        }
        assets = local
        val view = WebView(this)
        web = view
        setContentView(view)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true // o perfil e o token ficam no armazenamento local da página
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
        }
        view.addJavascriptInterface(MariaDiscoveryBridge(this), "MariaNative")
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                // Links externos não abrem dentro do app: só a própria interface local.
                val host = request?.url?.host
                return host != "127.0.0.1" && host != "localhost"
            }
        }
        view.loadUrl("http://127.0.0.1:${LocalAssetServer.DEFAULT_PORT}/")
    }

    override fun onDestroy() {
        web?.destroy()
        assets?.stop()
        super.onDestroy()
    }
}
