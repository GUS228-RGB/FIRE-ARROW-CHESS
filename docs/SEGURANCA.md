# Segurança (revisão da etapa 4)

## Identidade e tokens
- Não há login, senha nem e-mail. A identidade é um **token aleatório** emitido na inscrição (`welcome.token`).
- O servidor guarda **somente o hash** do token (`players.token_hash`). Testado: o token não aparece no banco, no log nem na auditoria.
- O token é enviado só à conexão que se inscreveu. Testado: outros participantes não o recebem.
- O cliente guarda o token no armazenamento local do aparelho (uma chave por servidor). Nada de senha é guardado.
- Limite conhecido: quem tem acesso ao aparelho do participante tem o token. Não há revogação pelo participante; o organizador pode remover o participante.

## Mensagens
- Tamanho máximo de 8 KB por mensagem (protocolo) e 64 KB na camada WebSocket.
- Validação de tipo, faixa e formato em todas as mensagens. Testado com rating em texto, nome com HTML e ids de partida em texto.
- **Limite de frequência por conexão:** 50 mensagens por segundo são aceitas; acima disso a mensagem é recusada (`rate_limit`); acima de 200 a conexão é encerrada. Testado.
- Lances: o cliente só envia lances legais segundo a visão do servidor; o servidor revalida tudo e aceita apenas `seq` igual ao número de lances aplicados. Testado.

## Origem do WebSocket
- Aceita: mesma origem, clientes sem origem (apps nativos), `localhost`/`127.0.0.1` e `https://appassets.androidplatform.net` (WebView do Android).
- Recusa: qualquer outro site. Testado com `https://site-malicioso.example`.

## Dados públicos
- Confrontos mostram nome e rating. Não mostram tokens nem código de acesso.
- O anúncio de descoberta mostra nome e portas. Testado: não contém chave do organizador, token nem código de acesso.

## Limitações conhecidas (não resolvidas)
- Tráfego local sem TLS (`ws://`). Na internet, o relay usa HTTPS/WSS, mas o relay vê o tráfego em claro dentro dele.
- Sem proteção contra um cliente que finge ser outro aparelho na mesma rede, além do token.
- Não há limite de conexões simultâneas por IP.

## Android: tráfego sem TLS na rede local (decisão da etapa 5)
A configuração de rede do cliente libera `cleartextTrafficPermitted` de forma geral, porque o `ws://` para o IP do servidor
não tem domínio fixo. Efeito: quem estiver na mesma rede Wi-Fi pode ler o tráfego local (lances, nomes, tokens).
Mitigações atuais: tokens são temporários e só valem para um torneio; o relay pela internet usa WSS.
Alternativa futura: TLS na LAN com certificado autoassinado fixado no cliente (não implementado).

## Revisão da versão 0.3.1
- **Limite de frequência:** vale para todo caminho WebSocket, inclusive o legado. Até 50 mensagens por segundo por conexão; acima disso, `rate_limit`; acima de 200, a conexão é encerrada. Testado (v1 e legado).
- **Conexões por endereço:** no máximo 20 WebSockets por IP de origem; a 21ª recebe 403. Testado.
- **Encerramento:** todo socket de WebSocket é destruído ao encerrar o servidor, e um peer que fecha só a metade de envio libera a conexão. Testado (o encerramento não trava mais).
- **Tamanho:** 8 KB por mensagem no protocolo v1; 64 KB de quadro na camada WebSocket. Testado.
- **Logs:** nenhum token ou chave do organizador aparece no log do servidor nem na auditoria. Testado.
- **Banco:** o token fica só como hash. Testado.
- **Credenciais no código:** nenhuma. Chave do organizador é gerada em tempo de execução; tokens são aleatórios e emitidos na inscrição.
- **Origem do WebSocket:** mesma origem, sem origem (apps nativos), localhost, 127.0.0.1 e `https://appassets.androidplatform.net`. Outros sites são recusados. Testado.
- **Android:** a Activity não abre links externos; o servidor local só escuta em 127.0.0.1 e só responde GET; caminhos com `..` ou barra invertida são recusados (lógica testada no shell; Kotlin não executado).
- **Limitações abertas:** tráfego na LAN sem TLS; sem revogação de token pelo participante; sem limite de conexões por rede inteira (só por IP).
