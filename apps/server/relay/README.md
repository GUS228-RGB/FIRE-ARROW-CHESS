# maria open CHESS — Relay (retransmissão)

Serviço pequeno, **sem dependências**, que liga jogadores ao celular/PC do organizador mesmo atrás de CGNAT,
sem abrir porta no roteador e **sem página de aviso de terceiros**. É só transporte: não conhece regras de xadrez
e não guarda partidas. O organizador continua sendo o servidor autoritativo.

## Como funciona
1. O aplicativo do organizador abre conexões **de saída** até o relay (`/host`) e gera o link `https://SEU-RELAY/j/CODIGO/`.
2. O jogador abre o link: o relay grava um cookie (`oc_room`) e passa a repassar tudo (HTTP e WebSocket) ao organizador.
3. Acesso ao torneio continua protegido pelo **código de acesso** do próprio torneio (torneio privado).

## Instalar (3 opções)
- **Render (grátis):** crie um Web Service Docker apontando para `relay/` (ou use `relay/render.yaml`). Endereço: `https://NOME.onrender.com`.
  O plano gratuito dorme após ~15 min sem uso (primeiro acesso demora cerca de 1 min) e tem limite de horas/banda.
- **Fly.io:** `fly launch --dockerfile relay/Dockerfile` (exige cartão; pode gerar custo acima da cota gratuita).
- **VPS / Oracle Always Free / Raspberry Pi:** `PORT=8080 node relay/server.js` atrás de um proxy HTTPS (Caddy/nginx) que **não** altere os cabeçalhos `Upgrade`/`Connection`.

## Configurar no organizador
- Tela inicial do app: campo **Relay próprio** (fica salvo), marque "Permitir jogadores de outras redes".
- Linha de comando: `open-chess host --relay https://SEU-RELAY`  (ou variável `OPEN_CHESS_RELAY`).
- Com relay configurado, ele é tentado **antes** de cloudflared/ssh/loca.lt, que ficam como reserva.

## Trocar por outro serviço
O relay é opcional e substituível: `--tunnel cloudflared|ssh|lt` continuam funcionando; o relay só precisa falar HTTP/WebSocket padrão.

## Limites e segurança (leia)
- Só `https://` é aceito para relays públicos (o tráfego jogador↔relay é criptografado pelo proxy da hospedagem; relay↔anfitrião também).
- O relay vê o tráfego em claro dentro dele (não é criptografia ponta a ponta). Hospede você mesmo se isso importa.
- Limites: 200 salas, 300 conexões simultâneas por sala. Não há dado pessoal guardado; só a chave da sala, em memória.
- **Não testado ainda** atrás de proxies reais (Render/Fly) nem em celular: os testes automáticos usam o relay local. Alguns proxies
  podem encerrar conexões ociosas; o anfitrião as reabre sozinho.
