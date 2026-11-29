'use strict';
/** Relay pela internet: derivação de WSS a partir de HTTPS e leitura do cookie, sem rede real. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openRelaySession } = require('../src/net/relay');

const fakeFetch = (cookie) => async () => ({
  ok: true,
  headers: { get: (k) => (k.toLowerCase() === 'set-cookie' ? cookie : null) },
});

test('relay HTTPS: o WebSocket usa WSS e o cookie do relay vai no cabeçalho', async () => {
  const s = await openRelaySession('https://relay.exemplo.com/j/ABC123/', fakeFetch('oc_room=ABC123; Path=/; Secure; HttpOnly'), true);
  assert.equal(s.wsUrl, 'wss://relay.exemplo.com/ws');
  assert.equal(s.headers.cookie, 'oc_room=ABC123');
});

test('relay: link sem cookie de sala (torneio offline) gera erro claro', async () => {
  await assert.rejects(openRelaySession('https://relay.exemplo.com/j/ABC123/', fakeFetch(''), true), /não está online/);
});

test('relay: link http só é aceito para localhost (sem TLS fora da máquina)', async () => {
  const { parseRelayLink } = require('../src/net/address');
  assert.equal(parseRelayLink('http://127.0.0.1:8080/j/ABC123/').code, 'ABC123');
  assert.throws(() => parseRelayLink('http://relay.exemplo.com/j/ABC123/'), /inválido/);
});

test('relay: conexão local continua funcionando sem relay (URL direta)', () => {
  const { parseServerAddress } = require('../src/net/address');
  assert.equal(parseServerAddress('192.168.1.20:8787').wsUrl, 'ws://192.168.1.20:8787/ws');
});
