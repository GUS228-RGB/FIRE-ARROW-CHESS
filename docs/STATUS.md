# MARIA OPEN — status da versão 0.3.7

## Regras respeitadas
Sem salas livres, partidas avulsas ou desafios (testado). Sem cadastro. Sem Termux. Backups em `backup-original/`. Executáveis: Linux e APK foram compilados pelo usuário com `scripts/build-linux.sh` e `scripts/build-android.sh`; Windows (`scripts/build-windows.sh`) nunca foi executado de verdade.

## Testes (resultado real)
- `packages/shared`: 12/12.
- `apps/server`: 69/69 (segurança, linha de comando, torneio, pausa, foto, túneis).
- `apps/chess`: 46/46.
- Navegador (Chromium, `apps/server/test-ui/`): `board-ui.js` (premove, setas, animação) e `photo-ui.js` (foto de perfil), todos OK.
- Total: 127 testes automáticos + 2 roteiros de navegador.

## Problemas corrigidos nesta etapa
1. **Sem limite de frequência no protocolo v1** → limite por conexão (50/s recusa, 200/s encerra).
2. **Interface: relógio continuava rodando ao sair da partida** → intervalo cancelado ao voltar.
3. **Interface: falha de conexão deixava reconexão infinita em segundo plano** → tentativa encerrada e erro mostrado.
4. **Interface: identidade guardada inválida travava a tela** → espera pela identificação; se recusada, descarta o token e pede nome e rating.
5. **Interface: tela de torneio falhava inteira sem partidas do participante** → mostra a tela como espectador.
6. **Interface: erros da tela de torneio não apareciam** → área de mensagem adicionada.
7. **Validação de promoção aceitava peça em lance comum** → corrigida (etapa 3, confirmada aqui).

## Verificado em navegador
Tabuleiro (premove, setas, animação) e foto de perfil foram executados em Chromium (Playwright) contra o servidor real. Os demais fluxos da interface foram revisados no código. Safari/iPhone não foi testado.

## Pendências reais
- Android (servidor): o APK compila e instala; **hospedar pela Cloudflare no aparelho ainda não foi confirmado**. A 0.3.7 traz um cloudflared próprio com correção de DNS, testada só em x86.
- Túnel real pela Cloudflare nunca foi testado de ponta a ponta (a rede do ambiente de desenvolvimento bloqueia a Cloudflare).
- Windows: script escrito, não executado em sistema real. Linux: pacote funcionou para o usuário.
- Relay real (Render, Fly) e WSS: não testados.
- Pausa do relógio: só o anfitrião pausa e retoma (rotas `/api/admin/games/:id/pause|resume`, botões no painel); testada em `test/pause.test.js`, não testada em aparelho nem no navegador. Sem limite de duração nem de quantidade (decisão pendente se quiser limites).
- Mensagem do CLI ainda diz "maria open CHESS" dentro do servidor: texto a corrigir.
- Inteligência artificial: não iniciada (fora do escopo desta etapa).


## Etapa 5 — resultados (executados nesta sessão, Linux, Node 22)
- `packages/shared`: 12/12.
- `apps/server`: 39/39 (novos: ciclo de vida real com SIGINT e porta ocupada).
- `apps/chess`: 40/40 (novos: launcher Linux com SIGTERM e sem Node; ponte Android (contrato, validação, fallback, interoperabilidade UDP com o servidor real); WSS derivado; relay sem rede).

## Problemas corrigidos nesta etapa
1. Launcher Linux deixava o Node órfão ao receber SIGTERM → `trap` encerra o processo filho.
2. Launcher Windows abria o navegador antes do shell escutar → atraso de 2 s e `chcp 65001`.
3. Configuração Android bloqueava `ws://` para IPs da LAN → cleartext liberado de forma geral (trade-off em SEGURANCA.md).
4. Busca de servidores não tinha caminho nativo para Android → ponte `MariaDiscoveryBridge` (Kotlin) + validação no JS.
5. Teste de launcher usava `spawn('sh')` com PATH vazio → caminho absoluto `/bin/sh`.

## Não confirmado (sem teste na plataforma)
- Android: nada foi compilado nem executado em aparelho. WebView, ponte e broadcast são código escrito.
- Windows: os `.cmd` não foram executados.
- Relay real com TLS e proxy: não testado.
- Servidor no Node 18 do nodejs-mobile com sql.js: não testado.

## Pendências
- Integração do arranque do Node embutido no app do cliente Android.
- Servidor no Android (hospedar torneios): projeto `apps/server/android` criado a partir do 0.3.0; não compilado, não executado (ver PLATAFORMAS.md).
- Pausa do relógio: implementada (ver acima); limites de duração/quantidade não definidos.
- Inteligência artificial: não iniciada, conforme pedido.


## Versão 0.3.1 — resultados desta sessão (Linux, Node 22)
- `packages/shared`: 12/12.
- `apps/server`: 41/41.
- `apps/chess`: 45/45.

### Auditoria (estado encontrado)
- Caminho WebSocket legado sem limite de frequência → corrigido (testado).
- Sem limite de conexões por IP → 20 por IP (testado).
- Encerramento do servidor travava com cliente desconectado sem frame de fechamento → corrigido em `ws.js` (testado; encerramento em ~155 ms).
- Versões inconsistentes (0.4.0-dev, 0.3.0) → 0.3.1 em servidor, cliente e pacote compartilhado.
- Launcher Linux sem tratamento de sinal → corrigido na etapa 5 (testado).
- Projeto Android dependia de Node embutido para o cliente → substituído por servidor HTTP local em Kotlin (fonte, não compilado).

### Não validado (sem evidência)
- Compilação do Kotlin e do Gradle (será feita pelo usuário no Android Studio).
- Descoberta UDP por broadcast em Wi-Fi real; WebSocket entre aparelhos.
- Relay pela internet com TLS e proxy real.
- Servidor no Android (Node embutido ou sql.js no Node 18): não integrado nem testado.
- Windows: scripts não executados.
- Segundo plano e economia de bateria: não tratados.

### Pendências
- Pausa do relógio: implementada só para o anfitrião; falta teste em navegador e aparelho.
- Texto "maria open CHESS" no CLI do servidor (rebranding parcial).
- Inteligência artificial: fora do escopo desta versão.
