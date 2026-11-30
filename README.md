# MARIA OPEN — ecossistema de torneios de xadrez (versão 0.3.7)

Dois aplicativos independentes, que funcionam sozinhos e juntos:

- **MARIA OPEN SERVER** (`apps/server`): transforma um computador ou celular em servidor de **torneios**.
- **MARIA OPEN CHESS** (`apps/chess`): cliente para participar dos torneios.

Regras do projeto: não há salas livres, partidas avulsas nem desafios independentes. Toda partida pertence a um torneio e a um confronto. Não há cadastro nem contas: o participante informa nome e rating.

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `apps/server/` | Servidor (HTTP, WebSocket, banco SQLite, torneios, relógio, exportações) e CLI |
| `apps/chess/` | Cliente: interface, conexão, descoberta na rede, relay |
| `packages/shared/` | Protocolo compartilhado v1 e formato da descoberta (usados pelos dois) |
| `packages/chess-core/` | Motor de regras de xadrez original (validado com perft) |
| `relay/` | Relay opcional para jogar pela internet (dentro de `apps/server/relay/`) |
| `backup-original/` | Cópia dos pacotes enviados (intocada) |
| `docs/` | Documentação técnica (ver abaixo) |

## Como usar
- **Linux:** servidor `apps/server/iniciar-servidor-linux.sh`; cliente `apps/chess/iniciar-linux.sh`.
- **Windows:** servidor `apps/server/iniciar-servidor-windows.cmd`; cliente `apps/chess/iniciar-windows.cmd`.
- **Requisito:** Node.js 22.5 ou superior. Não usa Termux. Não há executável nem APK nesta etapa.
- **Android:** arquitetura definida, mas **não validada em aparelho** (ver `docs/PLATAFORMAS.md`).

## Testes
```
cd packages/shared && node --test test/*.test.js
cd apps/server     && node --test --test-force-exit test/*.test.js
cd apps/chess      && node --test --test-force-exit test/*.test.js
```
Os resultados atuais estão em `docs/STATUS.md`.

## Documentação
- `docs/PLATAFORMAS.md` — compatibilidade por plataforma e o que foi testado de fato.
- `docs/SEGURANCA.md` — mensagens, tokens, origens, limites.
- `docs/INTEGRACAO.md` — protocolo, descoberta, relay, fluxo do cliente.
- `docs/STATUS.md` — estado atual, testes e pendências.
- `docs/ANALISE.md` — análise do código original.

## Documentos desta versão
- `INSTRUCOES.md` — como rodar no Linux e Windows, como compilar o APK no Android Studio e como conectar o cliente ao servidor.
- `CHANGELOG.md` — o que mudou desde a 0.3.0.
