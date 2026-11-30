'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, chessClient, sleep, until } = require('./helpers');

test('identificação só com nome e rating; o token fica guardado no aparelho', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const { c, store } = chessClient(s);
    await c.connect();
    const player = await new Promise((resolve, reject) => {
      c.on('identified', resolve);
      c.register({ name: 'Carla Souza', rating: 1450 }).catch(reject);
    });
    assert.equal(player.name, 'Carla Souza');
    assert.equal(player.rating, 1450);
    assert.ok(store.get('maria.token.127.0.0.1:' + s.port), 'token guardado para retomar');
    c.close();
  } finally { await s.stop(); }
});

test('validação local recusa nome com HTML e rating fora da faixa antes de enviar', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const { c } = chessClient(s);
    await c.connect();
    await assert.rejects(c.register({ name: '<b>x</b>', rating: 1200 }), /nome/);
    await assert.rejects(c.register({ name: 'Ana', rating: 9000 }), /Rating/);
    c.close();
  } finally { await s.stop(); }
});

test('participação no torneio: aparece nos confrontos e na própria lista de partidas', async () => {
  const s = await setup({ players: [['Ana', 1500]], start: false });
  try {
    const { c } = chessClient(s);
    await c.connect();
    await c.register({ name: 'Bruno', rating: 1400 });
    s.srv.svc.start();
    s.srv.svc.startRound(1);
    const pr = await c.pairings();
    assert.equal(pr.rounds[0].number, 1);
    const mine = await c.me();
    assert.equal(mine.player.name, 'Bruno');
    assert.equal(mine.games.length, 1);
    assert.equal(mine.games[0].white.name === 'Bruno' || mine.games[0].black.name === 'Bruno', true);
    c.close();
  } finally { await s.stop(); }
});

test('reconexão automática: após queda, reidentifica com o token e retoma a partida aberta', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { c, store } = chessClient(s, { reconnect: { minMs: 40, maxMs: 200 } });
    const statuses = [];
    c.on('status', (st) => statuses.push(st));
    await c.connect();
    c.ws.onopen; // conexão aberta
    // Ana é identificada com o token dela (como faria o app após inscrição)
    await c.register({ name: 'Ana', rating: 1500 }).catch(() => {});
    store.set('maria.token.127.0.0.1:' + s.port, s.tokens.Ana);
    c.attempt = 0;
    c.ws.close(); // queda de rede
    await until(() => c.status === 'identified');
    await c.openGame(gid);
    assert.equal(c.view.snap.id, gid);
    assert.ok(statuses.includes('reconnecting'), 'passou por reconectando');
    assert.equal(c.player.name, 'Ana');
    c.close();
  } finally { await s.stop(); }
});

test('conexão a um endereço sem servidor falha com erro claro (sem travar)', async () => {
  const { ChessConnection } = require('../src/net/connection');
  const { MemoryStorage } = require('../src/core/storage');
  const c = new ChessConnection({ url: 'ws://127.0.0.1:1/ws', store: new MemoryStorage(), reconnect: { minMs: 10000, maxMs: 10000 } });
  await assert.rejects(c.connect());
  c.close();
  await sleep(10);
});

test('waitIdentified: resolve quando identificado e rejeita se o servidor não identifica a tempo', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const { c } = chessClient(s);
    await c.connect();
    const pending = c.waitIdentified(150);
    await assert.rejects(pending, /a tempo/);
    await c.register({ name: 'Dani', rating: 1100 });
    assert.equal((await c.waitIdentified(500)).name, 'Dani');
    c.close();
  } finally { await s.stop(); }
});
