# Auditoria de integração — MARIA OPEN 0.3.1

Resultados reais, obtidos em Linux com Node 22. Nada aqui foi executado em Android, Windows ou aparelho.

## Arquitetura: quem serve o quê
**MARIA OPEN SERVER** (um processo Node, `apps/server`):
- **Servidor HTTP da interface e da administração** — porta TCP 8787: páginas web, painel do organizador e REST (`/api/*`, `/api/pgn`, `/api/results.txt`).
- **Servidor de partidas** — mesma porta, caminho `/ws` (WebSocket): lances, relógios, reconexão. É a única autoridade sobre o estado das partidas.
- **Respondedor de descoberta** — UDP 8790, só anuncia nome e portas.

**MARIA OPEN CHESS** (`apps/chess`):
- Um servidor HTTP **local** (`shell.js` no desktop, `LocalAssetServer` no Android) em `127.0.0.1:8800`, que só entrega a interface do cliente. Não é servidor de partidas.
- A interface abre `ws://` para o servidor de partidas (LAN) ou `wss://` pelo relay.

## Problemas encontrados e corrigidos
| # | Problema | Correção | Teste de regressão |
|---|---|---|---|
| 1 | **A descoberta UDP só era iniciada pelos testes.** CLI e app Android criavam o servidor sem respondedor: um servidor iniciado pelo launcher não seria encontrado. | O respondedor passou a fazer parte de `listen()`/`close()` do servidor. Desligado em `--local`; porta ocupada só gera aviso. | CLI real responde UDP; `--local` não responde; porta liberada ao parar; segundo servidor não cai |
| 2 | **O limite de 20 conexões por IP contava todos os jogadores do relay como `127.0.0.1`.** | Limites usam o IP real (`clientIp`). O relay acrescenta `X-Forwarded-For` quando ausente. | 25 IPs distintos pelo mesmo túnel conectam; o mesmo IP externo continua limitado; relay informa o IP |
| 3 | Várias conexões multiplicavam o limite de mensagens. | Limite agregado por IP (400/s). | 10 conexões do mesmo IP são encerradas |
| 4 | Força bruta de token sem limite. | 30 tentativas inválidas por minuto por IP. | 40 tentativas → `rate_limit` |
| 5 | Inscrição via WebSocket sem o limite que a inscrição HTTP tinha (inundação de participantes falsos). | 20 inscrições por minuto por IP. | 26 tentativas → 20 aceitas, 6 recusadas |
| 6 | Servidor empacotado fora do monorepo (layout do APK) não achava `packages/shared`. | `shared-path.js` aceita `shared/` ao lado de `src/` ou `packages/shared`. | Servidor copiado para um layout isolado sobe e responde |
| 7 | O cliente mostrava o motivo cru (`checkmate`, `fifty-move`) em vez de português: chaves erradas em `format.js`. | Chaves iguais às do servidor, incluindo `abandon`. | Todos os motivos do servidor viram texto em português |
| 8 | Um teste meu de torneio não provava nada (asserção que nunca falha). | Reescrito: exige o estado real e a gravação do TXT. | Fluxo completo do organizador |
| 9 | (versão anterior) Encerramento do servidor travava com WebSocket fechado pelo peer. | Corrigido em `ws.js`. | Encerramento em ~155 ms |

## Torneios (verificado)
- Quatro participantes, pareamento da rodada, **duas partidas simultâneas** intercaladas sem interferência: mate do louco (`0-1`, `checkmate`) e desistência (`0-1`, `resign`); classificação com 1 ponto para cada vencedor.
- PGN por partida (`1. f3 e5 2. g4 Qh4#`, `[Result "0-1"]`), PGN do torneio com as duas partidas e TXT de resultados, pelas rotas HTTP reais.
- Ao terminar a última partida, o torneio **continua `running`**: o organizador encerra a rodada e finaliza (`/api/admin/round/finish`, `/api/admin/finish`). Só então o TXT é gravado na pasta do torneio. Sem sessão do organizador, ambas as rotas retornam 401.

## Android — estado real
- **O app MARIA OPEN CHESS no Android é somente cliente. Ele NÃO hospeda torneios.** Não depende de Node nem de Termux.
- **Não existe projeto Android do MARIA OPEN SERVER na árvore 0.3.1.** A hospedagem no Android só existiria pelo projeto organizador original da 0.3.0 (`backup-original`), que usa nodejs-mobile. Ele **não foi adaptado ao código 0.3.1**, nunca foi compilado, e exige `libnode.so` por ABI e `sql.js` (baixados por script, não presentes no pacote). O código do servidor também nunca foi executado no Node 18 do nodejs-mobile. **Portanto: hospedar torneios no Android não foi alcançado nem verificado.**
- Impedimentos à compilação do cliente (conhecidos): compilador Kotlin e Gradle não existem neste ambiente, então **nenhum arquivo Kotlin foi compilado**. Foi incluído o Gradle Wrapper real (Gradle 8.9) do projeto original. Sem ícone de launcher próprio. Versões AGP 8.5.2 / Kotlin 1.9.24 não foram validadas.

## Rede local
- Testado: descoberta por pedido UDP, por **broadcast de loopback** (127.255.255.255) e pelo servidor iniciado via CLI; conexão por IP manual; reconexão com o token; vários jogadores (2 e 4) no mesmo torneio.
- Não testado: broadcast real em Wi-Fi, redes com isolamento de clientes (AP isolation), IPv6.

## Internet
- Testado: relay em localhost (HTTP e WebSocket), identificação por token, repasse do IP do jogador, vários jogadores atrás do mesmo túnel.
- **Não testado:** jogadores em redes diferentes de verdade, TLS real, WSS contra um proxy, Render/Fly. O TLS termina no proxy; o relay e o servidor falam HTTP/WS por trás dele. O relay enxerga o tráfego em claro, inclusive tokens.
- Limitações do relay: qualquer um pode registrar um anfitrião (até 200 salas); se o proxy acrescenta (e não substitui) `X-Forwarded-For`, um cliente pode falsificar o IP de origem e driblar os limites por IP.

## Segurança — tentativas de contorno testadas
Reconexão para zerar o limite (agregado por IP), várias conexões, força bruta de token, inundação de inscrições, estado público de torneio privado (sem código de acesso, hash do organizador ou tokens).
**Ainda aberto:** limite por rede inteira (só por IP), sem revogação de token pelo participante, tráfego LAN sem TLS.

## Não testado
Windows (scripts), Android (tudo que é Kotlin, WebView, Wi-Fi, bateria), TLS/WSS reais, redes diferentes, import de PGN, PGN com roque/en passant/promoção em torneio completo, torneios de várias rodadas ponta a ponta.
