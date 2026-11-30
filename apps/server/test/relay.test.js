'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, freePort } = require('./helpers');
const { createRelay } = require('../relay/server');
const { startRelay } = require('../src/cli/relay');
const { connect } = require('./support/wsclient');

test('relay: jogador acessa o torneio pelo relay via HTTP e WebSocket, sem porta aberta', async () => {
  const relay = createRelay();
  const rport = await relay.listen(freePort(), '127.0.0.1');
  const s = await setup();
  let link = null;
  try {
    link = await startRelay({ port: s.port, relayUrl: `http://127.0.0.1:${rport}`, timeoutMs: 8000 });
    const code = new URL(link.url).pathname.split('/')[2];
    const http = await fetch(`http://127.0.0.1:${rport}/api/tournament`, { headers: { cookie: `oc_room=${code}` } });
    const body = await http.json();
    assert.equal(body.name, 'Torneio Teste', 'HTTP passa pelo relay');
    const c = await connect({ port: rport, path: '/ws', headers: { cookie: `oc_room=${code}` } });
    c.send({ v: 1, t: 'hello', token: s.tokens.Ana, id: 'h' });
    const w = await c.next((m) => m.ref === 'h');
    assert.equal(w.t, 'welcome', 'identificação via relay com o token');
    assert.equal(w.player.name, 'Ana');
    c.send({ v: 1, t: 'ping', id: 'p' });
    assert.equal((await c.next((m) => m.ref === 'p')).t, 'pong', 'WebSocket passa pelo relay');
    c.close();
  } finally {
    if (link) link.stop();
    await s.stop();
    await relay.close();
  }
});

test('relay: não é obrigatório para conexões locais', async () => {
  const s = await setup();
  try {
    const c = await connect({ port: s.port });
    c.send({ v: 1, t: 'tournament.get', id: 't' });
    assert.equal((await c.next((m) => m.ref === 't')).t, 'tournament.state');
    c.close();
  } finally { await s.stop(); }
});

test('relay: código de sala inexistente recebe página de torneio offline (sem vazar nada)', async () => {
  const relay = createRelay();
  const rport = await relay.listen(freePort(), '127.0.0.1');
  try {
    const r = await fetch(`http://127.0.0.1:${rport}/api/tournament`, { headers: { cookie: 'oc_room=abcdefghijkl' } });
    assert.equal(r.status, 404);
  } finally { await relay.close(); }
});
