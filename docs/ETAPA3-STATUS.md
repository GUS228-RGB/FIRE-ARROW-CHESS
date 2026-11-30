# MARIA OPEN — etapa 3: MARIA OPEN CHESS (cliente)

## Regras respeitadas
- Nada compilado (sem APK, EXE nem executável).
- Sem salas livres, partidas avulsas ou desafios: um teste verifica que o cliente não tem esses métodos, e outro verifica que a interface não os menciona.
- Sem cadastro: nome e rating; o token fica no aparelho para retomar a identidade.
- Sem Termux.
- Motor de xadrez reutilizado: o cliente não tem regras próprias. Lances legais vêm do servidor (`snapshot.legal`).
- Protocolo compartilhado usado em todas as mensagens (`packages/shared/protocol.js`).
- Originais preservados em `backup-original/`; `apps/server/src` e `packages/chess-core` não foram alterados nesta etapa.

## Testes (resultado real)
- `apps/chess`: 25/25. Cobrem:
  - identificação por nome e rating, token guardado e validação local (2 testes);
  - participação: confrontos, "minhas partidas" (1);
  - reconexão automática com retomada da partida (1) e recuperação dos lances feitos na queda (1);
  - sincronização do tabuleiro entre dois clientes (1);
  - integridade: lance ilegal ou fora da vez não sai do cliente; o servidor recusa mesmo forçado (2);
  - duplicação: segundo clique com lance pendente não gera segundo envio (1);
  - histórico em SAN (1);
  - relógio: visão local, snapshot antigo não sobrescreve, estouro de tempo chega ao cliente (3);
  - validação de promoção (3);
  - descoberta pelo shell, interface servida, caminhos fora da pasta recusados (2);
  - endereço manual por IP (1); relay com identificação por token (1); link inválido (1);
  - ausência de salas livres/desafios (2); conexão recusada sem travar (1).
- `apps/server`: 30/30 (inclui os novos testes de confrontos, perfil e origem).
- `packages/shared`: 12/12.

## Alterações no servidor nesta etapa
- `protocol.js`: mensagens `tournament.pairings`, `player.me`, `game.join`, `pairings`, `player.state`; `hello` com token ou nome e rating.
- `protocol-v1.js`: tradução dessas mensagens (confrontos sem tokens nem códigos).
- `app.js`: `_originOk` aceita localhost e a WebView do Android; recusa outros sites. Teste de origem incluído.

## Pendências e limites honestos
- **Não testei a interface em um navegador real.** Não há navegador disponível neste ambiente. Os testes cobrem a lógica do cliente, o shell e a integridade dos arquivos, mas não cliques na tela.
- Android: WebView, busca nativa na rede e o risco de conteúdo misto ainda não foram resolvidos nem testados.
- Windows e Linux: rodam com `node src/shell.js`; lançadores de duplo clique não foram feitos.
- Relógio exibido é estimado entre atualizações; sem sincronização de latência real.
- Pausas do relógio: continuam não existindo (decisão pendente de regra).
- Inteligência artificial: não iniciada.
- Relay real (Render/Fly) e WSS: não testados aqui.
