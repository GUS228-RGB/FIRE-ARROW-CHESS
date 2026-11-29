# Histórico de versões — MARIA OPEN

## 0.3.1 — auditoria de integração (acrescentado)
- Descoberta UDP integrada ao `listen()`/`close()` do servidor (CLI, app e testes usam o mesmo caminho).
- Limites por IP usam o IP real do cliente (relay acrescenta `X-Forwarded-For`); limite agregado de mensagens por IP; limite de tentativas de token e de inscrições por IP no protocolo v1.
- Servidor empacotado fora do monorepo encontra o pacote compartilhado (`src/shared-path.js`).
- Cliente: motivos de término iguais aos do servidor (corrige texto cru em inglês na tela).
- Gradle Wrapper (8.9) incluído no projeto Android do cliente.
- Testes: shared 12, servidor 57, cliente 46 (115 no total). Relatório: `docs/AUDITORIA-0.3.1.md`.

## 0.3.1 (base)
Continuidade da 0.3.0. Os pacotes originais continuam em `backup-original/` (verificados por hash).

### Segurança
- Caminho WebSocket legado (mensagens sem `v`) passa a ter o mesmo limite de frequência do protocolo v1 (antes ficava de fora).
- Máximo de 20 conexões WebSocket por endereço de origem; a 21ª é recusada (403).
- Encerramento real de conexões: todo socket de WebSocket é destruído no encerramento do servidor, e um peer que só fecha
  a metade de envio libera a conexão. Antes, um cliente desconectado podia segurar o encerramento do servidor.
- Verificações já existentes foram reexecutadas: tokens não aparecem em log nem auditoria, o banco guarda só o hash do token.

### Android (código-fonte; não compilado nesta entrega)
- Projeto Gradle novo em `apps/chess/android/` (minSdk 31, Android 12+; targetSdk 34; versão 0.3.1).
- Interface servida por servidor HTTP local em Kotlin (`LocalAssetServer`, 127.0.0.1:8800). Não depende mais de Node embutido para o cliente.
- Ponte `MariaDiscoveryBridge` (UDP, broadcast, MulticastLock) exposta como `window.MariaNative`.
- Configuração de rede libera `ws://` para IPs da LAN (trade-off em `docs/SEGURANCA.md`).
- Activity com tratamento de porta ocupada e sem links externos dentro do app.

### Corrigido
- Shell e servidor: o encerramento não ficava preso após conexões WebSocket fechadas pelo cliente.
- Ponte Android: a validação da lista usa o mesmo validador do protocolo.
- Versões unificadas em 0.3.1 (servidor, cliente e pacote compartilhado).

### Testes
- `packages/shared`: 12/12. `apps/server`: 41/41. `apps/chess`: 45/45.

## 0.3.0
Versão de referência recebida. Motor de regras validado por perft, servidor de torneios com interface web, relatórios e exportações.
