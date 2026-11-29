# MARIA OPEN

Ecossistema de **torneios de xadrez** com dois aplicativos independentes que funcionam juntos:

- **MARIA OPEN SERVER** (`apps/server`) — transforma um computador em servidor de torneios (rede local ou internet via relay).
- **MARIA OPEN CHESS** (`apps/chess`) — cliente para participar dos torneios (desktop pelo navegador, Android por WebView).

## Princípios do projeto
- **Sem contas.** Não há cadastro, login, e-mail ou senha. O participante informa **nome e rating**; o servidor entrega um token temporário para retomar a identidade após queda de conexão.
- **Só torneios.** Não existem salas livres, partidas avulsas nem desafios independentes. Toda partida pertence a um torneio e a um confronto.
- **Servidor autoritativo.** Lances, relógios e resultados são validados no servidor; o cliente nunca é a fonte da verdade.
- **Sem serviços pagos obrigatórios.** O relay para a internet é opcional e pode ser hospedado por qualquer pessoa.

## Estado real (versão 0.3.1)
| Plataforma | Estado |
|---|---|
| Linux (Node 22) | **Testado** automaticamente: servidor, cliente, protocolo, relay em localhost, descoberta na rede, encerramento |
| Windows | Scripts `.cmd` escritos, **nunca executados em Windows**. O CI tem um job experimental para isso |
| Android (cliente) | Código-fonte Kotlin + Gradle. **Nunca compilado.** O workflow `android.yml` compila o APK de depuração no GitHub |
| Android (servidor) | **Não existe nesta versão.** O app Android é somente cliente |
| Internet (relay, TLS/WSS) | Testado só em localhost. **Não testado** em redes diferentes nem com proxy/TLS reais |
| Wi-Fi real entre aparelhos | **Não testado** |

Detalhes e limitações: [`docs/AUDITORIA-0.3.1.md`](docs/AUDITORIA-0.3.1.md) e [`docs/PLATAFORMAS.md`](docs/PLATAFORMAS.md).

## Início rápido
Requisito: **Node.js 22.5+**. Nada precisa ser compilado em Linux e Windows.

```bash
# Servidor (quem hospeda): responde as perguntas do torneio e sobe na porta 8787
npm run server            # ou apps/server/iniciar-servidor-linux.sh | iniciar-servidor-windows.cmd

# Cliente (quem joga): abre http://127.0.0.1:8800/
npm run chess             # ou apps/chess/iniciar-linux.sh | iniciar-windows.cmd
```
No cliente: informe nome e rating e use **Procurar na rede**, **Conexão manual por IP** ou **link do relay**.
Instruções completas (inclui Android Studio): [`INSTRUCOES.md`](INSTRUCOES.md).

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `apps/server` | Servidor HTTP + WebSocket, banco SQLite, torneios, relógio, PGN/TXT, CLI, relay (`relay/`) |
| `apps/chess` | Cliente (interface web, conexão, descoberta, relay) e projeto Android (`android/`) |
| `packages/shared` | Protocolo v1 e formato da descoberta UDP, usados pelos dois apps |
| `packages/chess-core` | Motor de regras de xadrez (validado com perft) |
| `docs/` | Protocolo, segurança, plataformas, relay/TLS, auditoria |
| `backup-original/` | Pacotes da versão 0.3.0 como recebidos, com hashes. **Não modificar** |

## Testes
```bash
npm test          # 115 testes: protocolo (12) + servidor (57) + cliente (46)
```

## Segurança
Limites de tamanho e frequência de mensagens, limite de conexões e de inscrições por IP, tokens guardados só como hash, logs sem segredos.
Veja [`docs/SEGURANCA.md`](docs/SEGURANCA.md) e [`SECURITY.md`](SECURITY.md).

## Licença
[MIT](LICENSE).
