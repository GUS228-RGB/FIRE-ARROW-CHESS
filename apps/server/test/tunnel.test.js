'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTunnelUrl } = require('../src/cli/tunnel');

test('cloudflared: pega o endereço do túnel e ignora o da API da Cloudflare (mensagem de erro)', () => {
  assert.equal(parseTunnelUrl('cloudflared', 'Post "https://api.trycloudflare.com/tunnel": dial tcp: lookup'), null);
  assert.equal(parseTunnelUrl('cloudflared', '|  https://Nome-Qualquer-12.trycloudflare.com  |'), 'https://nome-qualquer-12.trycloudflare.com');
});
test('ssh: reconhece lhr.life', () => {
  assert.equal(parseTunnelUrl('ssh', 'tunneled with tls termination, https://abc123.lhr.life'), 'https://abc123.lhr.life');
});
