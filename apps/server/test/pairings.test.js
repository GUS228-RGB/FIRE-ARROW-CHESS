'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, startGame, freePort } = require('./helpers');
const { connect } = require('./support/wsclient');

test('confrontos: participante vê rodadas e partidas sem tokens ou códigos', async () => {
  const s = await setup();
  try {
    const { w, b, g } = await startGame(s);
    const c = await s.connect();
    c.send({ v: 1, t: 'tournament.pairings', id: 'pr' });
    const pr = await c.next((m) => m.ref === 'pr');
    assert.equal(pr.t, 'pairings');
    assert.equal(pr.rounds[0].number, 1);
    const game = pr.games.find((x) => x.id === g.id);
    assert.equal(game.white.name, 'Ana');
    assert.equal(game.black.name, 'Bruno');
    assert.equal(JSON.stringify(pr).includes(s.tokens.Ana), false);
    c.close(); w.close(); b.close();
  } finally { await s.stop(); }
});

test('perfil: player.me mostra as próprias partidas e exige identificação', async () => {
  const s = await setup();
  try {
    const { w, b, g } = await startGame(s);
    const c = await s.connect();
    c.send({ v: 1, t: 'player.me', id: 'x' });
    assert.equal((await c.next((m) => m.ref === 'x')).code, 'unauthorized');
    c.send({ v: 1, t: 'hello', token: s.tokens.Bruno, id: 'h' });
    await c.next((m) => m.ref === 'h');
    c.send({ v: 1, t: 'player.me', id: 'me' });
    const me = await c.next((m) => m.ref === 'me');
    assert.equal(me.t, 'player.state');
    assert.equal(me.player.name, 'Bruno');
    assert.equal(me.currentGame, g.id);
    assert.equal(me.games.length, 1);
    c.close(); w.close(); b.close();
  } finally { await s.stop(); }
});

test('origem: aceita localhost e WebView do Android, recusa site de terceiros', async () => {
  const s = await setup({ start: false });
  try {
    const ok = await connect({ port: s.port, headers: { origin: 'http://localhost:9999' } });
    ok.close();
    const wv = await connect({ port: s.port, headers: { origin: 'https://appassets.androidplatform.net' } });
    wv.close();
    await assert.rejects(connect({ port: s.port, headers: { origin: 'https://site-malicioso.example' } }), /recusado/);
  } finally { await s.stop(); }
});
