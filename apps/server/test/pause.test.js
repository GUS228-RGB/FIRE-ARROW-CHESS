'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, startGame } = require('./helpers');

const BASE = 300000;
const snapOf = (s, gid) => s.srv.online.snapshot(gid, null);
async function adminPost(s, path) {
  const login = await fetch(`${s.url}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: s.adminKey }) });
  const { token } = await login.json();
  return fetch(`${s.url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' });
}

test('pausa: anfitrião congela o relógio, lance é recusado e a retomada continua de onde parou', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    s.advance(5000);
    assert.equal((await adminPost(s, `/api/admin/games/${g.id}/pause`)).status, 200);
    assert.equal(snapOf(s, g.id).paused, true);
    s.advance(60000);
    assert.equal(snapOf(s, g.id).whiteMs, BASE - 5000, 'tempo parado não é cobrado');
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm' });
    const err = await w.next((m) => m.ref === 'm');
    assert.equal(err.code || (err.error && err.error.code), 'paused');
    assert.equal((await adminPost(s, `/api/admin/games/${g.id}/resume`)).status, 200);
    assert.equal(snapOf(s, g.id).paused, false);
    s.advance(3000);
    assert.equal(snapOf(s, g.id).whiteMs, BASE - 8000);
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('pausa: participante não consegue pausar, nem pelo WebSocket nem sem login', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    const r = await fetch(`${s.url}/api/admin/games/${g.id}/pause`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.notEqual(r.status, 200);
    w.send({ v: 1, t: 'game.pause', game: g.id, id: 'p' });
    await w.next((m) => m.ref === 'p');
    assert.equal(snapOf(s, g.id).paused, false);
    w.close(); b.close();
  } finally { await s.stop(); }
});
