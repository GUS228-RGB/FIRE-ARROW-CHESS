# MARIA OPEN CHESS — cliente

Cliente independente. Fala com o MARIA OPEN SERVER pelo protocolo compartilhado v1. Não cria salas, desafios nem partidas avulsas.

## Rodar
- Linux: `./iniciar-linux.sh` (abre `http://127.0.0.1:8800/`).
- Windows: `iniciar-windows.cmd`.
- Requisito: Node.js 22.5 ou superior. Não usa Termux.

## Estrutura
- `src/core/` — formatação, estado da partida, armazenamento local.
- `src/net/` — conexão (reconexão e envio seguro de lances), IP manual, relay, descoberta.
- `src/shell.js` — shell local (desktop) que serve a interface e faz a busca na rede.
- `web/` — interface em HTML, CSS e JS puro, sem build.

## Testes
`node --test --test-force-exit test/*.test.js`. Os testes usam um servidor real. A interface em si não é executada em navegador nos testes; ver `docs/PLATAFORMAS.md`.
