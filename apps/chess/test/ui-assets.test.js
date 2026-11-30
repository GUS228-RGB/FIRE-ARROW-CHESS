'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const WEB = path.resolve(__dirname, '..', 'web');

test('interface: todo script referenciado existe e o app não usa innerHTML com dados da rede', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length >= 8);
  const shell = require('../src/shell');
  for (const src of srcs) {
    const f = shell.resolveFile(src.startsWith('/') ? src : '/' + src);
    assert.ok(f && fs.existsSync(f), 'arquivo ausente: ' + src);
  }
  const app = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8');
  assert.equal(/\.innerHTML\s*=|insertAdjacentHTML/.test(app), false, 'interface não insere HTML de dados externos');
});

test('interface: nenhum recurso de sala livre, desafio ou partida avulsa na tela', () => {
  const app = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8').toLowerCase();
  for (const word of ['criar sala', 'desafio', 'partida avulsa', 'quick match', 'criar partida']) assert.equal(app.includes(word), false, word);
});
