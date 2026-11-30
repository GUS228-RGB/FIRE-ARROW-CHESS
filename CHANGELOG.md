# Histórico de versões — MARIA OPEN

## 0.3.7

- Mesmas mudanças da 0.3.5 (listadas abaixo), com a versão 0.3.7 em todos os pacotes.
- **Android (servidor), correção do túnel Cloudflare:** no aparelho o cloudflared oficial falhava com `lookup api.trycloudflare.com on [::1]:53`, pois o Android não tem `/etc/resolv.conf`. Agora o APK leva um cloudflared compilado por nós (arm64, `android/vendor/cloudflared/`) que usa `1.1.1.1`/`8.8.8.8` (variável `CLOUDFLARED_DNS`) e os certificados do sistema (`SSL_CERT_DIR`). **Não testado em aparelho.**
- **Android:** se o cloudflared cair antes de dar o endereço, isso agora é erro imediato (antes esperava o tempo todo). O SSH (localhost.run) saiu da ordem automática do app (só com `--tunnel ssh`); ordem: Cloudflare, depois localtunnel. `libcloudflared.so` precisa de `useLegacyPackaging = true` (já configurado no Gradle).

## 0.3.5

- **Túnel:** o modo automático (`--tunnel auto`) agora usa só o Cloudflare (cloudflared) e o baixa sozinho na primeira vez para `~/open-chess/bin`. O localhost.run só entra se pedido (`--tunnel ssh`). Corrigido: o endereço da API da Cloudflare (que aparece em mensagens de erro) era confundido com o link do torneio.
- **Android (servidor):** o túnel pela Cloudflare agora roda dentro do app (cloudflared embutido para arm64, baixado pelo `prepare.js`). Ordem no app (a partir da 0.3.7): Cloudflare, depois localtunnel. **Não testado em aparelho**; o log fica em `filesDir/runtime/cloudflared.log`.
- **Tabuleiro (navegador):** premove (jogada adiantada, executada quando chega a sua vez; cancelada com aviso se ficar impossível), setas e casas marcadas estilo chess.com (botão direito do mouse; no celular, toque longo e arrastar), e correção do "piscar": ao tocar numa peça todas as peças repetiam a animação; agora só a peça que acabou de se mover anima. Testado em Chromium (`test-ui/board-ui.js`, 15 verificações).
- **Foto de perfil:** cada participante pode adicionar, trocar e remover a própria foto (reduzida para 256x256 JPEG no navegador, até 60 KB no servidor; só JPEG validado pelo cabeçalho). Aparece no cadastro, na lista de participantes, na classificação e no tabuleiro. O organizador pode remover qualquer foto. Testes: `test/photo.test.js` (3) e `test-ui/photo-ui.js` (8, Chromium).
- **Windows:** `scripts/build-windows.sh` monta um zip com Node embutido e lançadores `.cmd` (**não testado**: o download do Node não é possível no ambiente de desenvolvimento; só a montagem foi testada com um node.exe falso).
- **iPhone/iPad:** não existe app nativo (exigiria Mac e Xcode). Use o navegador: abra o link do torneio no Safari e *Compartilhar → Adicionar à Tela de Início* (manifesto e ícones incluídos). **Não testado em iPhone.**
- Versão 0.3.5 em todos os pacotes. Removida uma pasta vazia com nome `{src…}` que sobrou no cliente.
- Testes: shared 12, servidor 64, cliente 46 (122 no total; na 0.3.7: servidor 69).

## 0.3.1 — auditoria de integração (acrescentado)
- Descoberta UDP integrada ao `listen()`/`close()` do servidor (CLI, app e testes usam o mesmo caminho).
- Limites por IP usam o IP real do cliente (relay acrescenta `X-Forwarded-For`); limite agregado de mensagens por IP; limite de tentativas de token e de inscrições por IP no protocolo v1.
- Servidor empacotado fora do monorepo encontra o pacote compartilhado (`src/shared-path.js`).
- Cliente: motivos de término iguais aos do servidor (corrige texto cru em inglês na tela).
- Gradle Wrapper (8.9) incluído no projeto Android do cliente.
- Ajuda e mensagens do CLI do servidor agora dizem "MARIA OPEN SERVER"; `INSTRUCOES.md` com as contagens corretas de testes.
- Pausa do relógio, somente pelo anfitrião: congela o tempo, bloqueia lances, sobrevive a reinício do servidor; botões no painel e aviso nas telas dos jogadores.
- Servidor no Android: projeto `apps/server/android` (nodejs-mobile + WebView + serviço em primeiro plano) adaptado do 0.3.0, com workflow `.github/workflows/android-servidor.yml`. **Não compilado nem testado.**
- Scripts `scripts/build-linux.sh` (pacote Linux com Node embutido, testado) e `scripts/build-android.sh` (APK, não testado). Ajuda do CLI do servidor usa `maria-server`.
- Testes: shared 12, servidor 59, cliente 46 (117 no total). Relatório: `docs/AUDITORIA-0.3.1.md`.

## 0.3.1 (base)
Continuidade da 0.3.0. Os pacotes originais continuam em `backup-original/` (verificados por hash).

### Segurança
- Caminho WebSocket legado (mensagens sem `v`) passa a ter o mesmo limite de frequência do protocolo v1 (antes ficava de fora).
- Máximo de 20 conexões WebSocket por endereço de origem; a 21ª é recusada (403).
- Encerramento real de conexões: todo socket de WebSocket é destruído no encerramento do servidor, e um peer que só fecha
  a metade de envio libera a conexão. Antes, um cliente desconectado podia segurar o encerramento do servidor.
- Verificações já existentes foram reexecutadas: tokens não aparecem em log nem auditoria, o banco guarda só o hash do token.

### Android (código-fonte; não compilado nesta entrega)
- Projeto Gradle novo em `apps/chess/android/` (minSdk 31, Android 12+; targetSdk 34; versão 0.3.1).
- Interface servida por servidor HTTP local em Kotlin (`LocalAssetServer`, 127.0.0.1:8800). Não depende mais de Node embutido para o cliente.
- Ponte `MariaDiscoveryBridge` (UDP, broadcast, MulticastLock) exposta como `window.MariaNative`.
- Configuração de rede libera `ws://` para IPs da LAN (trade-off em `docs/SEGURANCA.md`).
- Activity com tratamento de porta ocupada e sem links externos dentro do app.

### Corrigido
- Shell e servidor: o encerramento não ficava preso após conexões WebSocket fechadas pelo cliente.
- Ponte Android: a validação da lista usa o mesmo validador do protocolo.
- Versões unificadas em 0.3.1 (servidor, cliente e pacote compartilhado).

### Testes
- `packages/shared`: 12/12. `apps/server`: 41/41. `apps/chess`: 45/45.

## 0.3.0
Versão de referência recebida. Motor de regras validado por perft, servidor de torneios com interface web, relatórios e exportações.
