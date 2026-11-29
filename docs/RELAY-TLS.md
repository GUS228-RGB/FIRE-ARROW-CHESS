# Relay pela internet, WSS e proxy

## Como funciona
O torneio roda na máquina do organizador (rede local). O relay (`apps/server/relay/server.js`) é um serviço público
que recebe a conexão de saída do servidor e encaminha as conexões dos participantes. O participante abre o link
`https://relay.exemplo.com/j/CODIGO/`; o relay grava o cookie `oc_room` e o cliente abre `wss://relay.exemplo.com/ws`.

## Requisitos de TLS
- O relay público deve ser servido somente por HTTPS. O cliente deriva `wss://` a partir de `https://` automaticamente (testado).
- `ws://` só é aceito pelo cliente para `localhost`/`127.0.0.1` (testado): o tráfego em claro sai da máquina só com TLS.
- Certificado válido do sistema (o cliente Android confia só nos certificados do sistema).

## Requisitos de proxy (Render, Fly, Nginx, Caddy ou similar)
- Encaminhar os cabeçalhos `Upgrade` e `Connection` para o WebSocket (sem isso o handshake falha).
- Tempo limite de conexão ociosa maior que 60 s, ou o proxy derruba partidas paradas. O relay envia tráfego de manutenção; confirme na configuração do proxy.
- Repassar `Cookie` e `Set-Cookie` sem alteração (o cookie `oc_room` identifica a sala).
- Repassar `X-Forwarded-Proto` (o relay usa para marcar cookies como `Secure`).

## O que não é garantido
- Conexão direta entre dois aparelhos pela internet: o servidor sai pelo relay; não há NAT traversal.
- Desempenho do relay em nuvem: não medido.
- Nenhum teste contra Render, Fly ou um proxy real: os testes usam HTTP em localhost e um cookie simulado para a derivação WSS.

## Conexões locais
Continuam sem relay: `ws://IP:8787/ws` na mesma rede Wi-Fi (testado com o servidor real).
