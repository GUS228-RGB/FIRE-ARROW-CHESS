# MARIA OPEN CHESS — Android (0.3.1)

Código-fonte Gradle + Kotlin. **Não compilado nesta entrega** (a compilação será feita no Android Studio).

## Arquitetura
- `ChessWebActivity`: WebView em `http://127.0.0.1:8800/`, sem links externos, mixed content bloqueado.
- `LocalAssetServer`: HTTP local (só 127.0.0.1) que entrega a interface dos assets. Sem Node, sem Termux.
- `MariaDiscoveryBridge`: broadcast UDP (porta 8790) com MulticastLock; a página usa `window.MariaNative.discover`.
- A interface, `lib/core`, `lib/net` e `shared` são copiados de `apps/chess` pelo Gradle (`copyWebAssets`).

## Requisitos
- Android 12 (minSdk 31) ou superior; targetSdk 34.
- Android Studio recente, JDK 17.

## Arquivos
- `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, `app/build.gradle.kts`.
- `app/src/main/AndroidManifest.xml` (permissões de rede, activity).
- `app/src/main/java/br/com/mariaopenchess/chess/` (Activity, servidor local, ponte de descoberta).
- `app/src/main/res/` (tema, strings, configuração de rede).

## Testes que existem (em Node, sem aparelho)
`apps/chess/test/android.test.js`: contrato da ponte, validação da lista, interoperabilidade UDP com o servidor real,
consistência de caminhos entre Kotlin e shell, versões e manifesto. Eles **não** executam o Kotlin.

## Pendente (exige aparelho e Android Studio)
1. Compilar e instalar o APK.
2. Broadcast Wi-Fi real: descoberta de servidor na LAN.
3. WebSocket entre aparelho e servidor na mesma rede.
4. Relay pela internet com dados móveis.
5. Economia de bateria e segundo plano (não tratado: a Activity só funciona com o app aberto).
