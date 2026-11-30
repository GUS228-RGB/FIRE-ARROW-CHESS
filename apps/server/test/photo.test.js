'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');

// JPEG mínimo válido o bastante para os testes (cabeçalho FFD8FF + preenchimento + FFD9)
const jpegBuf = (n = 400) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 7), Buffer.from([0xff, 0xd9])]);
const dataUrl = (b) => 'data:image/jpeg;base64,' + b.toString('base64');
const call = (s, method, path, body, headers = {}) => fetch(s.url + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });

async function join(s, name) {
  const r = await call(s, 'POST', '/api/join', { name, elo: 1500 });
  assert.equal(r.status, 201);
  const j = await r.json();
  return { token: j.token, id: j.player.id };
}

test('foto: participante envia, todos veem, só o dono troca e remove', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const a = await join(s, 'Ana'), b = await join(s, 'Bruno');
    const buf = jpegBuf();
    const put = await call(s, 'PUT', '/api/me/photo', { image: dataUrl(buf) }, { 'x-player-token': a.token });
    assert.equal(put.status, 200);
    const { photo } = await put.json();
    assert.ok(photo > 0);
    const get = await fetch(`${s.url}/api/players/${a.id}/photo`);
    assert.equal(get.status, 200);
    assert.equal(get.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await get.arrayBuffer()), buf);
    const list = await (await fetch(s.url + '/api/players')).json();
    assert.equal(list.players.find((p) => p.id === a.id).photo, photo);
    assert.equal(list.players.find((p) => p.id === b.id).photo, null);
    assert.equal((await fetch(`${s.url}/api/players/${b.id}/photo`)).status, 404);
    // Bruno não consegue mexer na foto da Ana (a rota só age sobre o próprio token)
    await call(s, 'DELETE', '/api/me/photo', null, { 'x-player-token': b.token });
    assert.equal((await fetch(`${s.url}/api/players/${a.id}/photo`)).status, 200);
    // sem token
    assert.equal((await call(s, 'PUT', '/api/me/photo', { image: dataUrl(buf) })).status, 401);
    // dono remove
    assert.equal((await call(s, 'DELETE', '/api/me/photo', null, { 'x-player-token': a.token })).status, 200);
    assert.equal((await fetch(`${s.url}/api/players/${a.id}/photo`)).status, 404);
  } finally { await s.stop(); }
});

test('foto: recusa o que não é JPEG, é grande demais ou vem em formato errado', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const a = await join(s, 'Ana');
    const h = { 'x-player-token': a.token };
    const put = (image) => call(s, 'PUT', '/api/me/photo', { image }, h);
    assert.equal((await put('data:image/png;base64,iVBORw0KGgo=')).status, 400);
    assert.equal((await put('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).status, 400);
    assert.equal((await put('http://exemplo.com/a.jpg')).status, 400);
    const naoJpeg = Buffer.concat([Buffer.from('<svg onload=alert(1)>'), Buffer.alloc(300, 1)]);
    const r1 = await put(dataUrl(naoJpeg));
    assert.equal(r1.status, 400, 'conteúdo que não começa com FFD8FF é recusado mesmo com rótulo jpeg');
    const r2 = await put(dataUrl(jpegBuf(70000)));
    assert.ok([400, 413].includes(r2.status), 'foto acima do limite é recusada: ' + r2.status);
    assert.equal((await fetch(`${s.url}/api/players/${a.id}/photo`)).status, 404);
  } finally { await s.stop(); }
});

test('foto: a resposta tem cabeçalhos seguros e o organizador pode remover', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const a = await join(s, 'Ana');
    await call(s, 'PUT', '/api/me/photo', { image: dataUrl(jpegBuf()) }, { 'x-player-token': a.token });
    const g = await fetch(`${s.url}/api/players/${a.id}/photo`);
    assert.equal(g.headers.get('x-content-type-options'), 'nosniff');
    const login = await fetch(`${s.url}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: s.adminKey }) });
    const { token } = await login.json();
    const del = await fetch(`${s.url}/api/admin/players/${a.id}/photo`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    assert.equal(del.status, 200);
    assert.equal((await fetch(`${s.url}/api/players/${a.id}/photo`)).status, 404);
  } finally { await s.stop(); }
});
