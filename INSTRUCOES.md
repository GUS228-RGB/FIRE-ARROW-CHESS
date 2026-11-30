# Instruções — MARIA OPEN 0.3.7

Requisito em Linux e Windows: **Node.js 22.5 ou superior** (https://nodejs.org/). Não usa Termux.

## Linux
- Servidor (quem hospeda o torneio): `apps/server/iniciar-servidor-linux.sh`. Ele pergunta os dados do torneio e sobe o servidor. Encerre com Ctrl+C (o banco é salvo antes de sair).
- Cliente (quem joga): `apps/chess/iniciar-linux.sh`. Abre `http://127.0.0.1:8800/`. Encerre com Ctrl+C (o processo Node também é encerrado).
- Testado neste ambiente (Linux, Node 22): o servidor sobe, responde, encerra com SIGINT e libera a porta; o cliente sobe e encerra com SIGTERM.

## Windows (NÃO testado em máquina Windows)
- Servidor: `apps/server/iniciar-servidor-windows.cmd`.
- Cliente: `apps/chess/iniciar-windows.cmd` (abre o navegador após 2 s).
- Estes arquivos foram revisados, mas não foram executados. Antes de usar em torneio, teste em uma máquina Windows.

## Android (NÃO compilado nesta entrega)
1. Instale o Android Studio (versão recente) e o JDK 17 que ele já traz.
2. Abra a pasta `apps/chess/android/` no Android Studio (**File > Open**).
3. Aguarde a sincronização do Gradle. Se o assistente sugerir atualizar o plugin do Android Gradle, aceite; se houver erro de versão, ajuste em `build.gradle.kts`.
4. A tarefa `copyWebAssets` copia `apps/chess/web` e os módulos JS para os assets antes de compilar. Ela roda sozinha no `preBuild`.
5. Em **Build > Build App Bundle(s) / APK(s) > Build APK(s)** gere o APK de depuração. Instale no aparelho com Android 12 ou superior.
6. Na primeira abertura, permita o acesso à rede se o sistema pedir.
7. Se aparecer a mensagem de porta 8800 em uso, feche o app que usa essa porta e abra novamente.

## Conectar o cliente ao servidor
- **Mesma rede Wi-Fi:** no cliente, toque em *Procurar na rede*. O servidor aparece com nome e endereço. Se não aparecer, use *Conexão manual por IP* com o endereço que o servidor mostra (ex.: `192.168.0.10:8787`).
- **Pela internet:** o organizador publica o relay (ver `docs/RELAY-TLS.md`) e envia o link `https://…/j/CODIGO/`. Cole em *Pela internet (relay)*.
- No primeiro acesso, informe **nome e rating**. Não há cadastro, senha nem e-mail. O aparelho guarda um token para retomar a identidade após queda de conexão.
- Torneio privado: informe o código de acesso que o organizador passar.

## Verificação rápida
- `cd apps/server && node --test --test-force-exit test/*.test.js` (69 testes)
- `cd apps/chess && node --test --test-force-exit test/*.test.js` (46 testes)
- `cd packages/shared && node --test test/*.test.js` (12 testes)

## Gerar executáveis pelo terminal (Linux)
- **Linux (sem precisar de Node no destino):** `sh scripts/build-linux.sh` gera `dist/maria-open-0.3.7-linux-<arq>.tar.gz` com Node embutido. Depois: `tar xzf …tar.gz && cd maria-open-* && ./maria-server app` (tela gráfica) ou `./maria-server host`, e `./maria-chess` para o cliente. Testado em Linux x64 com PATH sem Node.
- **Android (APK do servidor):** `sh scripts/build-android.sh` instala o SDK, compila e gera `dist/maria-open-server.apk`. **Não testado**: o projeto Android nunca foi compilado.
- **Windows:** `sh scripts/build-windows.sh` (rode no Linux, com internet) gera `dist/maria-open-0.3.7-windows-x64.zip`; no Windows, extraia e dê dois cliques em *Abrir MARIA OPEN SERVER.cmd*. **Não testado.** Sem o gerador, use `iniciar-*.cmd` com Node instalado.
- **iPhone/iPad:** sem app nativo. Abra o link do torneio no Safari → Compartilhar → *Adicionar à Tela de Início*. Não testado.
- **Internet:** `./maria-server host --tunnel cloudflared` (ou `--tunnel auto`, que é o mesmo). O programa `cloudflared` é baixado sozinho na primeira vez.
