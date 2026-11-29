'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');

test('segurança: rajada de mensagens é recusada com rate_limit e a conexão continua viva', async () => {
  const s = await setup({ start: false });
  try {
    const c = await s.connect();
    for (let i = 0; i < 60; i++) c.send({ v: 1, t: 'ping', n: i, id: 'r' + i });
    const limited = await c.next((m) => m.t === 'error' && m.code === 'rate_limit', 2000);
    assert.equal(limited.code, 'rate_limit');
    assert.equal(c.closed, false, 'ainda aberta após a recusa');
    c.close();
  } finally { await s.stop(); }
});

test('segurança: cliente que não para de enviar é desconectado', async () => {
  const s = await setup({ start: false });
  try {
    const c = await s.connect();
    for (let i = 0; i < 260; i++) c.send({ v: 1, t: 'ping', n: i });
    const t0 = Date.now();
    while (!c.closed && Date.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 20));
    assert.equal(c.closed, true, 'conexão encerrada pelo servidor');
  } finally { await s.stop(); }
});

test('segurança: tokens nunca aparecem no log do servidor', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const s = await setup();
  try {
    const { c } = { c: await s.connect() };
    c.send({ v: 1, t: 'hello', token: s.tokens.Ana, id: 'h' });
    await c.next((m) => m.ref === 'h');
    c.send({ v: 1, t: 'hello', token: 'x'.repeat(43), id: 'bad' });
    await c.next((m) => m.ref === 'bad');
    const logFile = path.join(s.srv.dir, 'logs', 'servidor.log');
    const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    assert.equal(log.includes(s.tokens.Ana), false);
    const audit = JSON.stringify(s.srv.svc.auditLog(500));
    assert.equal(audit.includes(s.tokens.Ana), false, 'auditoria sem token');
    c.close();
  } finally { await s.stop(); }
});

test('segurança: token é guardado só como hash no banco', async () => {
  const s = await setup();
  try {
    const rows = s.srv.store.all('SELECT token_hash FROM players');
    assert.ok(rows.length >= 2);
    for (const r of rows) assert.equal(String(r.token_hash).includes(s.tokens.Ana), false);
  } finally { await s.stop(); }
});

test('segurança: mensagem com campos desconhecidos e tipos errados é recusada', async () => {
  const s = await setup({ start: false });
  try {
    const c = await s.connect();
    c.send({ v: 1, t: 'hello', name: 'Ana', rating: '1500', id: 'a' });
    assert.equal((await c.next((m) => m.ref === 'a')).code, 'bad_message');
    c.send({ v: 1, t: 'game.move', game: '1', from: 'e2', to: 'e4', seq: 0, id: 'b' });
    assert.equal((await c.next((m) => m.ref === 'b')).code, 'bad_message');
    c.close();
  } finally { await s.stop(); }
});

test('segurança: caminho legado (sem campo v) também tem limite de frequência', async () => {
  const s = await setup({ start: false });
  try {
    const c = await s.connect();
    for (let i = 0; i < 60; i++) c.send({ type: 'ping', n: i });
    const m = await c.next((x) => x.code === 'rate_limit', 2000);
    assert.equal(m.code, 'rate_limit');
    c.close();
  } finally { await s.stop(); }
});

test('segurança: no máximo 20 conexões WebSocket por endereço; a 21ª é recusada', async () => {
  const s = await setup({ start: false });
  const open = [];
  try {
    for (let i = 0; i < 20; i++) open.push(await s.connect());
    await assert.rejects(s.connect(), /recusado/);
    open[0].close();
    // O servidor percebe o fechamento com um pequeno atraso: tenta de novo por até 2 s.
    let again = null;
    for (let t = 0; t < 40 && !again; t++) {
      try { again = await s.connect(); } catch (_) { await new Promise((r) => setTimeout(r, 50)); }
    }
    assert.ok(again, 'uma vaga foi liberada após fechar uma conexão');
    again.close();
  } finally {
    for (const c of open) c.close();
    await s.stop();
  }
});
