# MARIA OPEN — Análise do MARIA OPEN CHESS 0.3.0 (etapa 1)

Cópia de segurança dos três arquivos originais: `backup-original/` (bytes idênticos aos enviados).

## O que foi encontrado (verificado, não presumido)
- **Tecnologia:** Node.js ≥ 22.5 (sem dependências npm), SQLite nativo, HTTP + WebSocket (RFC 6455 próprio),
  interface web em JavaScript puro. ~4.700 linhas em `src/`.
- **Android / Windows / Linux:** `src/` e `web/` são **byte a byte idênticos** nas três versões (diff executado).
  Mudam só os lançadores: `.cmd`+PowerShell (Windows), shell (Linux), projeto Kotlin/Gradle + libnode (Android).
- **O que o produto é hoje:** servidor de **torneios** (suíço, round-robin, eliminatória), painel do organizador,
  jogo no navegador com relógio, reconexão, PGN/TXT, relay HTTP simples, túneis de terceiros.
- **Motor de regras:** validado agora com perft (posição inicial prof. 4 = 197.281; Kiwipete prof. 3 = 97.862;
  posições 3 e 4 do perft) — **todos corretos**. Reaproveitar.
- **Ausências importantes:**
  - **Não há IA** (nenhuma busca/minimax no código).
  - **Os pacotes não trazem a suíte de testes** (o README cita 110 testes e `test/`, mas a pasta não existe nos zips).
    Não posso afirmar que passam.
  - **Não há protocolo compartilhado:** mensagens WS definidas à mão em `server/app.js`.
  - O app é navegador-participante; **não existe um app CHESS separado** do servidor, nem salas/desafio livres (tudo é torneio).
  - Android: Kotlin/Gradle/JNI **nunca compilados** (diz o próprio LEIA-ME); pasta `android/vendor` vazia (libnode e sql.js baixam via `prepare.js`).
  - Túnel/relay dependem de serviços de terceiros ou de hospedagem do usuário.

## Decisões de arquitetura
1. **Manter Node.js + web UI.** Motor de regras validado, servidor WS existente e Android com Node embutido (sem Termux) já apontam
   nessa direção; reescrever em Flutter/Kotlin duplicaria o motor e o servidor.
2. **Monorepo com pacotes:** `packages/shared` (protocolo v1, validação), `packages/chess-core` (motor + IA),
   depois `apps/server` (MARIA OPEN SERVER) e `apps/chess` (MARIA OPEN CHESS).
3. **Servidor autoritativo:** cliente envia só intenção (`game.move`), servidor valida com o motor e é dono do relógio.
4. **Sem contas:** `hello{name,rating}` → sessão temporária + token aleatório (retomada impede se passar por outro jogador).
5. **Internet:** relay auto-hospedável (já existe em `relay/`, a reaproveitar) + WSS atrás de proxy; NAT/CGNAT não são prometidos.

## Estado desta entrega
Feito e testado: protocolo compartilhado v1 (`packages/shared`, 10 testes passando) e motor importado.
Pendente: IA, MARIA OPEN SERVER, MARIA OPEN CHESS novo, relay, integração, builds Android/desktop.
Limite do ambiente: **sem internet** aqui → não consigo baixar Android SDK/Gradle/libnode, então **APK não pode ser gerado nesta sessão**.
