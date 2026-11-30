'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ChessConnection } = require('../src/net/connection');
const { MemoryStorage } = require('../src/core/storage');

/** Conexão com um snapshot falso, para testar só a validação local (sem rede). */
function fakeConn(snap) {
  const sent = [];
  const c = new ChessConnection({ url: 'ws://127.0.0.1:1/ws', store: new MemoryStorage() });
  c.ws = { readyState: 1, send: (t) => sent.push(JSON.parse(t)), close() {} };
  c.view.apply(snap, 0);
  return { c, sent };
}
const base = { id: 1, moves: [], state: 'playing', turn: 'w', you: 'w', whiteMs: 1000, blackMs: 1000, serverTime: 1,
  result: null, reason: null, drawOffer: null, board: {}, white: null, black: null, fen: '', lastMove: null, inCheck: false,
  legal: [{ from: 'e2', to: 'e4', san: 'e4' }, { from: 'a7', to: 'a8', promotion: 'q', san: 'a8=Q' }, { from: 'a7', to: 'a8', promotion: 'n', san: 'a8=N' }] };

test('validação: lance comum não aceita peça de promoção', async () => {
  const { c, sent } = fakeConn(base);
  await assert.rejects(c.move('e2', 'e4', 'q'), /não permitido/);
  assert.equal(sent.length, 0);
  c.move('e2', 'e4').catch(() => {});
  assert.equal(sent.length, 1);
  assert.equal(sent[0].promo, undefined);
  c.close();
});

test('validação: promoção exige a peça escolhida, que precisa estar na lista legal', async () => {
  const { c, sent } = fakeConn(base);
  await assert.rejects(c.move('a7', 'a8', null), /não permitido/);
  await assert.rejects(c.move('a7', 'a8', 'r'), /não permitido/);
  c.move('a7', 'a8', 'n').catch(() => {});
  assert.equal(sent[0].promo, 'n');
  c.close();
});

test('validação: nunca envia com a vez do adversário', async () => {
  const { c, sent } = fakeConn({ ...base, turn: 'b' });
  await assert.rejects(c.move('e2', 'e4'), /vez/);
  assert.equal(sent.length, 0);
  c.close();
});
