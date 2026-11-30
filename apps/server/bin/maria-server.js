#!/usr/bin/env node
'use strict';
// MARIA OPEN SERVER — entrada de linha de comando (Linux, Windows e desktop). Usa o CLI do servidor.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`MARIA OPEN SERVER precisa do Node.js 22.5 ou superior (versão atual: ${process.version}).`);
  console.error('Baixe em https://nodejs.org/');
  process.exit(1);
}
process.removeAllListeners('warning');
process.on('warning', (w) => { if (w.name !== 'ExperimentalWarning') console.error(w.message); });
require('../src/cli/main').main().then((code) => { if (code !== null && code !== undefined) process.exitCode = code; });
