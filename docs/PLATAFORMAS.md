# Compatibilidade por plataforma — estado após a versão 0.3.1

Legenda: **testado** = executado automaticamente neste ambiente (Linux, Node 22). **Não validado** = sem execução em
plataforma real. Nenhuma plataforma é declarada compatível sem teste no respectivo sistema.

| Função | Linux | Windows | Android |
|---|---|---|---|
| Servidor: inicia, responde e encerra com SIGINT salvando o banco | **testado** | não validado | não validado |
| Servidor: porta ocupada gera erro claro | **testado** | não validado | não validado |
| Shell do cliente (desktop): sobe, serve a interface, recusa caminhos externos | **testado** | não validado | substituído por `LocalAssetServer` (Kotlin, não compilado) |
| Launcher do cliente (`iniciar-linux.sh`): sobe e encerra o Node junto com SIGTERM | **testado** | — | — |
| Launcher sem Node compatível: informa e não sobe | **testado** | — | — |
| Launcher Windows (`iniciar-windows.cmd`, `iniciar-servidor-windows.cmd`) | — | **não executado**, só revisado | — |
| Descoberta UDP (pedido e anúncio) | **testado** em 127.0.0.1 | não validado | ponte Kotlin **escrita, não compilada** |
| Servidor HTTP local de assets (Kotlin) | — | — | **escrito, não compilado**; mapa de caminhos conferido com o shell |
| Broadcast real na rede Wi-Fi | não testado | não testado | não testado |
| Conexão WebSocket cliente → servidor | **testado** (Node) | não validado | não validado (WebView não executada) |
| Origem do WebSocket (localhost, WebView do Android) | **testado** no servidor | — | origem `http://127.0.0.1:8800` a confirmar |
| Relay HTTP e WebSocket | **testado** em localhost | não validado | não validado |
| Relay com WSS (derivação de URL) | **testado** (cookie simulado) | não validado | não validado |
| Relay com TLS real e proxy | não testado | não testado | não testado |
| Conexão manual por IP | **testado** | não validado | depende da WebView |

## Resumo por plataforma (0.3.7)
| Plataforma | Como obter | Estado |
|---|---|---|
| Linux | `sh scripts/build-linux.sh` (tar.gz com Node embutido) | funcionou no Linux Mint do usuário |
| Windows | `sh scripts/build-windows.sh` (zip com Node embutido, roda no Linux) | **não testado** |
| Android (servidor) | `sh scripts/build-android.sh` | APK compila e instala no aparelho do usuário; o túnel Cloudflare no app falhava por DNS, corrigido na 0.3.7 com cloudflared próprio (**não testado em aparelho**) |
| Android (cliente) | projeto `apps/chess/android`; ou o navegador | cliente nunca compilado/testado em aparelho |
| iPhone/iPad | navegador (Safari) + Adicionar à Tela de Início | **não testado**; app nativo não existe |

## Android servidor (hospedar torneios) — novo na 0.3.1
Projeto em `apps/server/android`, adaptado do 0.3.0 (Node 18 embutido via nodejs-mobile, `src/mobile/main.js`, sql.js). **Escrito, não compilado, não executado.** Exige `node android/scripts/prepare.js` (internet) antes do build; o workflow `android-servidor.yml` faz isso. Riscos conhecidos: Kotlin/Gradle sem compilação; sql.js nunca executado com este servidor; compatibilidade do código com Node 18 conferida só por busca de APIs mais novas, não executada; descoberta UDP em Wi-Fi real; economia de bateria.

## Android — o que falta para confirmar
1. Compilar o projeto (proibido nesta etapa). O Kotlin de `MariaDiscoveryBridge` e `ChessWebActivity` foi escrito sem compilação.
2. Integrar o arranque do Node embutido ao `ChessWebActivity` (hoje pressupõe que o shell já está rodando).
3. Rodar em aparelho: broadcast Wi-Fi, WebSocket para o servidor, relay com dados móveis, economia de energia.
4. Testar o servidor com sql.js real no Node 18 do nodejs-mobile. O sql.js ainda não foi executado; os testes usam `node:sqlite` (Node 22).

## Windows — o que falta para confirmar
Executar `iniciar-windows.cmd` e `iniciar-servidor-windows.cmd` em uma máquina Windows com Node 22.5+, verificar a abertura do navegador após 2 s, e encerrar pela janela.

## Resumo da versão 0.3.1
- Testado neste ambiente (Linux, Node 22): servidor, cliente, protocolo, relay em localhost, launchers Linux, encerramento real.
- **Não testado em nenhuma plataforma real:** Windows (scripts), Android (Gradle, Kotlin, WebView, Wi-Fi, bateria), relay com TLS e proxy.
- Nenhuma plataforma foi declarada compatível sem execução no respectivo sistema.
