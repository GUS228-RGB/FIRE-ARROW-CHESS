'use strict';
/** Torneio de ponta a ponta: pareamento, duas partidas simultâneas até o fim, resultados, PGN e TXT. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setup } = require('./helpers');

const NAMES = ['Ana', 'Bruno', 'Carla', 'Davi'];

async function login(s, name) {
  const c = await s.connect();
  c.send({ v: 1, t: 'hello', token: s.tokens[name], id: 'h' });
  await c.next((m) => m.ref === 'h');
  return c;
}
async function open(c, game) {
  c.send({ v: 1, t: 'game.join', game, id: 'j' + game });
  return (await c.next((m) => m.ref === 'j' + game)).snapshot;
}
async function move(c, game, from, to, seq) {
  const id = `m${game}_${seq}`;
  c.send({ v: 1, t: 'game.move', game, from, to, seq, id });
  const r = await c.next((m) => m.ref === id);
  assert.equal(r.t, 'game.state', `lance ${from}${to} aceito: ` + JSON.stringify(r));
}

test('torneio: duas partidas simultâneas terminam, resultados e exportações PGN/TXT são gerados', async () => {
  const s = await setup({ players: NAMES.map((n, i) => [n, 1500 - i * 50]), cfg: { rounds: 1 } });
  try {
    const games = s.srv.svc.games().filter((g) => g.kind === 'online');
    assert.equal(games.length, 2, 'duas partidas na rodada');
    const name = (id) => s.srv.svc.players().find((p) => p.id === id).name;
    const [g1, g2] = games;
    // Partida 1: mate do louco (pretas vencem). Partida 2: as brancas desistem (pretas vencem).
    const w1 = await login(s, name(g1.white_id)), b1 = await login(s, name(g1.black_id));
    const w2 = await login(s, name(g2.white_id)), b2 = await login(s, name(g2.black_id));
    await open(w1, g1.id); await open(b1, g1.id); await open(w2, g2.id); await open(b2, g2.id);

    // As duas partidas estão em andamento ao mesmo tempo, cada uma com seu relógio.
    assert.equal(s.srv.online.snapshot(g1.id, null).state, 'playing');
    assert.equal(s.srv.online.snapshot(g2.id, null).state, 'playing');

    await move(w1, g1.id, 'f2', 'f3', 0);
    await move(w2, g2.id, 'e2', 'e4', 0);            // lance na outra partida, intercalado
    await move(b1, g1.id, 'e7', 'e5', 1);
    await move(b2, g2.id, 'e7', 'e5', 1);
    await move(w1, g1.id, 'g2', 'g4', 2);
    assert.equal(s.srv.online.snapshot(g2.id, null).moves.length, 2, 'lances de uma partida não afetam a outra');
    await move(b1, g1.id, 'd8', 'h4', 3);             // xeque-mate

    const f1 = s.srv.online.snapshot(g1.id, null);
    assert.equal(f1.state, 'finished');
    assert.equal(f1.result, '0-1');
    assert.equal(f1.reason, 'checkmate');

    w2.send({ v: 1, t: 'game.resign', game: g2.id, id: 'rs' });
    await w2.next((m) => m.ref === 'rs');
    const f2 = s.srv.online.snapshot(g2.id, null);
    assert.equal(f2.result, '0-1');
    assert.equal(f2.reason, 'resign');

    // Resultados registrados e classificação: os dois vencedores (pretas) têm 1 ponto.
    const st = s.srv.svc.standings();
    const pts = new Map(st.map((r) => [r.id, r.points]));
    assert.equal(pts.get(g1.black_id), 1);
    assert.equal(pts.get(g2.black_id), 1);
    assert.equal(pts.get(g1.white_id), 0);
    assert.equal(pts.get(g2.white_id), 0);

    // PGN por partida, PGN do torneio e TXT de resultados, pelas rotas HTTP reais.
    const pgn1 = await (await fetch(`${s.url}/api/games/${g1.id}/pgn`)).text();
    assert.match(pgn1, /\[Result "0-1"\]/);
    assert.match(pgn1, /1\. f3 e5 2\. g4 Qh4#/);
    const all = await (await fetch(`${s.url}/api/pgn`)).text();
    assert.equal((all.match(/\[Result "0-1"\]/g) || []).length, 2, 'as duas partidas no PGN do torneio');
    const txt = await (await fetch(`${s.url}/api/results.txt`)).text();
    for (const n of NAMES) assert.ok(txt.includes(n), 'TXT lista ' + n);

    for (const c of [w1, b1, w2, b2]) c.close();
  } finally { await s.stop(); }
});

test('torneio: o organizador encerra a rodada e finaliza; o TXT de resultados é gravado na pasta do torneio', async () => {
  const s = await setup({ players: NAMES.map((n, i) => [n, 1500 - i * 50]), cfg: { rounds: 1 } });
  try {
    const games = s.srv.svc.games().filter((g) => g.kind === 'online');
    const name = (id) => s.srv.svc.players().find((p) => p.id === id).name;
    for (const g of games) {
      const w = await login(s, name(g.white_id)), b = await login(s, name(g.black_id));
      await open(w, g.id); await open(b, g.id);
      w.send({ v: 1, t: 'game.resign', game: g.id, id: 'rs' });
      await w.next((m) => m.ref === 'rs');
      w.close(); b.close();
    }
    // Com todas as partidas terminadas o torneio continua "em andamento": a finalização é do organizador.
    assert.equal(s.srv.svc.tournament().status, 'running');
    assert.equal(fs.readdirSync(s.srv.dir).some((f) => f.endsWith('_resultados.txt')), false, 'TXT ainda não existe');

    const login1 = await fetch(`${s.url}/api/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: s.adminKey }) });
    assert.ok(login1.status === 200 || login1.status === 204);
    const cookie = (login1.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(cookie, 'sessão do organizador');
    const post = (p) => fetch(`${s.url}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ number: 1 }) });
    assert.equal((await post('/api/admin/round/finish')).status, 200);
    assert.equal((await post('/api/admin/finish')).status, 200);
    assert.equal(s.srv.svc.tournament().status, 'finished');

    const txtFiles = fs.readdirSync(s.srv.dir).filter((f) => f.endsWith('_resultados.txt'));
    assert.equal(txtFiles.length, 1, 'TXT gravado: ' + fs.readdirSync(s.srv.dir).join(', '));
    const body = fs.readFileSync(path.join(s.srv.dir, txtFiles[0]), 'utf8');
    for (const n of NAMES) assert.ok(body.includes(n), 'TXT lista ' + n);
  } finally { await s.stop(); }
});

test('torneio: sem sessão do organizador, encerrar rodada e finalizar são recusados', async () => {
  const s = await setup({ players: NAMES.map((n, i) => [n, 1500 - i * 50]), cfg: { rounds: 1 } });
  try {
    for (const p of ['/api/admin/round/finish', '/api/admin/finish']) {
      const r = await fetch(`${s.url}${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      assert.equal(r.status, 401, p);
    }
    assert.equal(s.srv.svc.tournament().status, 'running');
  } finally { await s.stop(); }
});
