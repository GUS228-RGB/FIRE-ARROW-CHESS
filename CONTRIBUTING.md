# Contribuindo

Obrigado por ajudar! Antes de abrir um pull request:

1. Use **Node.js 22.5+** e rode `npm test` (os 115 testes precisam passar).
2. Toda correção de bug precisa de um **teste de regressão**.
3. Não afirme que algo funciona em uma plataforma sem tê-lo executado nela. Se não testou, diga no PR.

## Regras do projeto (PRs que as violarem serão recusados)
- Nada de cadastro, login, senha, e-mail ou contas de usuário.
- Nada de salas livres, partidas avulsas ou desafios independentes: toda partida pertence a um torneio.
- O servidor é a autoridade sobre lances, relógios e resultados.
- Nenhum token, chave ou segredo no código ou em logs.
- Não remova funcionalidades existentes sem justificar no PR.
- Não altere `backup-original/`.

## Estrutura de testes
- `packages/shared/test` — protocolo e descoberta.
- `apps/server/test` — servidor, segurança, torneios, relay, ciclo de vida.
- `apps/chess/test` — cliente, ponte Android (contrato), launchers.
