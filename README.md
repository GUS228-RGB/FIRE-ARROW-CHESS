# 🔥 FIRE ARROW — Xadrez. Torneios. Conexão.

**Uma plataforma open-source de torneios de xadrez, desenvolvida para conectar enxadristas.**

O **FIRE ARROW** reúne em um único aplicativo ferramentas para organização de torneios, gerenciamento de participantes e partidas de xadrez.

Permite hospedar torneios, conectar jogadores pela rede local e possui arquitetura para conexões pela internet, sem exigir contas, e-mails ou senhas.

## Funcionalidades

- **Organização de torneios:** criação e gerenciamento de torneios, participantes e confrontos.
- **Sistema de pareamento:** organização das partidas e classificação dos jogadores.
- **Partidas de xadrez:** tabuleiro interativo com validação de movimentos pelo servidor.
- **Relógio de partidas:** controle de tempo, com possibilidade de pausa e retomada pelo organizador.
- **Reconexão:** recuperação da identidade temporária do participante após uma queda de conexão.
- **Conexão em rede local:** descoberta automática de servidores e conexão manual por endereço IP.
- **Conexão pela internet:** arquitetura de relay e suporte a túneis de conexão.
- **Análise visual do tabuleiro:** premoves, setas, marcação de casas e animações.
- **Fotos de perfil:** personalização da identidade dos participantes.
- **Exportação:** salvamento de partidas em PGN e resultados em TXT.
- **Segurança:** validação de lances no servidor, proteção de tokens e limites de conexões e mensagens.

## Plataformas

- **Linux:** pacote gerado e executado com sucesso.
- **Windows:** scripts e geração de pacote disponíveis; testes em Windows real pendentes.
- **Android:** projeto do servidor com APK compilado e instalado pelo usuário; validação completa do túnel ainda pendente.
- **iPhone/iPad:** acesso pelo navegador, sem aplicativo nativo.

## Tecnologias

JavaScript, Node.js, Kotlin, Gradle, WebSocket, HTTP, UDP, SQLite, SQL.js, HTML e CSS.

## Testes

Na versão 0.3.7, foram registrados:

- **12 testes** do protocolo compartilhado.
- **69 testes** do servidor.
- **46 testes** do cliente.
- **127 testes automatizados** no total.

Também foram executados testes de interface em Chromium.

## Filosofia

- Gratuito e open-source.
- Sem cadastro ou contas.
- Sem salas livres ou partidas independentes.
- Torneios sob controle do organizador.
- Possibilidade de hospedar a própria infraestrutura.
- Desenvolvido para conectar enxadristas.

## Código Aberto

O código-fonte está disponível publicamente para estudo, consulta e colaboração.

Repositório: [GUS228-RGB/FIRE-ARROW-CHESS](https://github.com/GUS228-RGB/FIRE-ARROW-CHESS)

## Licença

Distribuído sob os termos da **GNU General Public License v3.0 (GNU GPL-3.0)**.

Consulte o arquivo [LICENSE](LICENSE) para ler o texto completo da licença.

---

<p align="center">
  <strong>🔥 FIRE ARROW</strong><br/>
  <em>De Enxadristas para Enxadristas.</em>
</p>
