# Integração CHESS ↔ SERVER (atualizada na etapa 4)

## Protocolo v1 (`packages/shared/protocol.js`)
Toda mensagem: `{v:1, t, ...}`, com `id` opcional (a resposta traz `ref`).
- Cliente → servidor: `hello` (inscrição `{name, rating, access?}` ou retomada `{token}`), `ping`, `tournament.get`, `tournament.pairings`, `player.me`, `game.join {game}`, `game.sync {game}`, `game.move {game, from, to, promo?, seq}`, `game.resign`, `game.draw.offer|accept|decline`.
- Servidor → cliente: `welcome`, `tournament.state`, `pairings {rounds, games}`, `player.state`, `game.state {snapshot}`, `pong`, `error {code, message, game?}`.
- Limites: 8 KB por mensagem; 50 mensagens por segundo por conexão.

## Fluxo do cliente
1. Descoberta: `/api/discover` no shell (desktop) ou ponte nativa (Android, pendente). Sem resposta: IP manual.
2. Conectar: `ws://IP:PORTA/ws`, ou `wss` pelo relay (cookie `oc_room` pelo link `/j/CODIGO/`).
3. Identificar: `hello {name, rating}` na primeira vez; depois `hello {token}`.
4. Após queda: reconecta com espera crescente, `hello {token}` e `game.join` da partida aberta.
5. Lance: só se for legal na lista do servidor, for a vez do participante e não houver outro pendente. `seq` = lances já aplicados.

## Origens aceitas pelo WebSocket
Mesma origem; sem origem (apps nativos); `localhost`/`127.0.0.1`; `https://appassets.androidplatform.net`.

## Descoberta (`packages/shared/discovery.js`)
UDP porta 8790. Pedido `{magic:"MARIA-OPEN", v:1, t:"discover"}` em broadcast; resposta `{t:"announce", name, modality, status, wsPort, httpPort}`.
