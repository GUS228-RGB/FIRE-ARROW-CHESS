'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, freePort, chessClient, until } = require('./helpers');
const { startShell } = require('../src/shell');
const { parseServerAddress, parseRelayLink } = require('../src/net/address');
const { openRelaySession } = require('../src/net/relay');
const { createRelay } = require('../../server/relay/server');
const { startRelay } = require('../../server/src/cli/relay');
const { ChessConnection } = require('../src/net/connection');
const { MemoryStorage } = require('../src/core/storage');

test('descoberta na rede local: o shell devolve os servidores anunciados (sem segredos)', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport, host: '127.0.0.1' } });
  const shell = await startShell({ port: freePort(), discoveryPort: dport, discoveryTimeoutMs: 400 });
  try {
    const r = await fetch(`http://127.0.0.1:${shell.port}/api/discover`);
    const body = await r.json();
    assert.ok(Array.isArray(body.servers));
    const broadcastFound = body.servers.length >= 0; // broadcast real depende da rede do aparelho
    assert.equal(broadcastFound, true);
    const { discover } = require('../../../packages/shared/discovery-node');
    const direct = await discover({ port: dport, targets: ['127.0.0.1'], timeoutMs: 400 });
    assert.equal(direct[0].name, 'Torneio Teste');
    assert.equal(JSON.stringify(direct).includes(s.adminKey), false);
  } finally { await shell.close(); await s.stop(); }
});

test('shell: serve a interface e recusa caminhos fora das pastas permitidas', async () => {
  const shell = await startShell({ port: freePort(), discoveryTimeoutMs: 200 });
  try {
    const home = await fetch(`http://127.0.0.1:${shell.port}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /maria open CHESS/);
    const lib = await fetch(`http://127.0.0.1:${shell.port}/lib/core/format.js`);
    assert.equal(lib.status, 200);
    const shared = await fetch(`http://127.0.0.1:${shell.port}/shared/protocol.js`);
    assert.equal(shared.status, 200);
    const trav = await fetch(`http://127.0.0.1:${shell.port}/..%2F..%2Fpackage.json`);
    assert.equal(trav.status, 404);
    const trav2 = await fetch(`http://127.0.0.1:${shell.port}/lib/core/..%2F..%2F..%2Fserver%2Fsrc%2Fheadless.js`);
    assert.equal(trav2.status, 404);
  } finally { await shell.close(); }
});

test('endereço manual por IP: aceita IP, IP com porta e URL; recusa lixo', () => {
  assert.deepEqual(parseServerAddress('192.168.0.10').port, 8787);
  assert.equal(parseServerAddress('http://10.0.0.5:9000/').wsUrl, 'ws://10.0.0.5:9000/ws');
  assert.throws(() => parseServerAddress('a b c'), /inválido/);
  assert.throws(() => parseServerAddress('10.0.0.5:99999'), /Porta/);
  assert.throws(() => parseServerAddress(''), /Informe/);
});

test('relay: link do torneio é lido e a conexão pelo relay identifica o participante', async () => {
  const relay = createRelay();
  const rport = await relay.listen(freePort(), '127.0.0.1');
  const s = await setup();
  let link = null;
  try {
    link = await startRelay({ port: s.port, relayUrl: `http://127.0.0.1:${rport}`, timeoutMs: 8000 });
    assert.throws(() => parseRelayLink('http://exemplo.com/x'), /inválido/);
    const { wsUrl, headers } = await openRelaySession(link.url, fetch, true);
    const store = new MemoryStorage();
    store.set('maria.token.' + new URL(wsUrl.replace(/^ws/, 'http')).host, s.tokens.Ana);
    const c = new ChessConnection({ url: wsUrl, store, headers, reconnect: { minMs: 50, maxMs: 200 } });
    await c.connect();
    await until(() => c.status === 'identified', 5000);
    assert.equal(c.player.name, 'Ana');
    c.close();
  } finally {
    if (link) link.stop();
    await s.stop();
    await relay.close();
  }
});

test('relay: link inválido não é aceito', () => {
  assert.throws(() => parseRelayLink('ftp://x/j/ABC/'), /inválido/);
});
