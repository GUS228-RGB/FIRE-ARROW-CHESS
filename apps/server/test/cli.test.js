'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const BIN = path.resolve(__dirname, '..', 'bin', 'maria-server.js');

test('linha de comando: ajuda do MARIA OPEN SERVER responde sem Termux', () => {
  const out = execFileSync(process.execPath, ['--no-warnings', BIN, 'help'], { encoding: 'utf8', timeout: 15000 });
  assert.match(out, /COMANDOS/);
  assert.match(out, /host/);
});
