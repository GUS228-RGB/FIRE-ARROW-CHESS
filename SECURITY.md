# Política de segurança

## Versões com correções de segurança
Apenas a série **0.3.x**.

## Como relatar uma vulnerabilidade
**Não abra uma issue pública.** Use o botão **Security > Report a vulnerability** deste repositório (relato privado do GitHub).
Informe: versão, plataforma, passos para reproduzir e o impacto.

## O que já é protegido (veja `docs/SEGURANCA.md`)
Tokens só como hash; limites de tamanho e frequência de mensagens; limite de conexões e de inscrições por IP; validação de todas as mensagens no servidor.

## Limitações conhecidas
Tráfego na rede local sem TLS; sem revogação de token pelo participante; relay aberto a qualquer anfitrião.
