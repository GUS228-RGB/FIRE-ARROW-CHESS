'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { setup, freePort } = require('./helpers');
const { discover } = require('../../../packages/shared/discovery-node');
const D = require('../../../packages/shared/discovery');
const { connect } = require('./support/wsclient');

test('descoberta: o servidor responde ao pedido com anúncio público (nome e portas)', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport, host: '127.0.0.1' } });
  try {
    const found = await discover({ port: dport, targets: ['127.0.0.1'], timeoutMs: 400 });
    assert.equal(found.length, 1);
    assert.equal(found[0].name, 'Torneio Teste');
    assert.equal(found[0].httpPort, s.port);
    assert.equal(found[0].wsPort, s.port);
  } finally { await s.stop(); }
});

test('descoberta: anúncio nunca vaza chave do organizador, tokens nem código de acesso', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport, host: '127.0.0.1' }, cfg: { visibility: 'private' } });
  try {
    const sock = dgram.createSocket('udp4');
    const got = await new Promise((resolve) => {
      sock.on('message', (buf) => resolve(buf.toString('utf8')));
      sock.bind(0, () => sock.send(Buffer.from(D.buildRequest()), dport, '127.0.0.1'));
    });
    sock.close();
    assert.equal(got.includes(s.adminKey), false, 'chave do organizador ausente');
    assert.equal(got.includes(s.tokens.Ana), false, 'token ausente');
    assert.equal(got.includes('access_code'), false);
    assert.equal(got.includes('token'), false);
  } finally { await s.stop(); }
});

test('descoberta: pacotes inválidos são ignorados sem resposta', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport, host: '127.0.0.1' } });
  try {
    const sock = dgram.createSocket('udp4');
    let replies = 0;
    sock.on('message', () => { replies++; });
    await new Promise((r) => sock.bind(0, r));
    for (const junk of ['lixo', '{"magic":"OUTRO","v":1,"t":"discover"}', JSON.stringify({ magic: D.MAGIC, v: 9, t: 'discover' }), 'x'.repeat(2000)])
      sock.send(Buffer.from(junk), dport, '127.0.0.1');
    await new Promise((r) => setTimeout(r, 300));
    sock.close();
    assert.equal(replies, 0);
  } finally { await s.stop(); }
});

test('descoberta: o caminho manual por IP e porta funciona quando a descoberta não acha nada', async () => {
  const s = await setup({ discovery: null });
  try {
    const r = await fetch(`http://127.0.0.1:${s.port}/api/tournament`);
    assert.equal(r.status, 200);
    const c = await connect({ port: s.port });
    c.send({ v: 1, t: 'tournament.get', id: 't' });
    assert.equal((await c.next((m) => m.ref === 't')).t, 'tournament.state');
    c.close();
  } finally { await s.stop(); }
});

test('descoberta: parse do anúncio rejeita campos fora do formato', () => {
  assert.equal(D.parseAnnounce(Buffer.from(JSON.stringify({ magic: D.MAGIC, v: 1, t: 'announce', name: 'x', httpPort: 99999 }))), null);
  assert.equal(D.parseAnnounce(Buffer.from('nope')), null);
});
