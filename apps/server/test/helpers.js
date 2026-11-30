'use strict';
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { startServer, createTournament } = require('../src/headless');
const { connect } = require('./support/wsclient');

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'maria-srv-'));
const freePort = () => 30000 + Math.floor(Math.random() * 25000);

const CFG = { name: 'Torneio Teste', modality: 'online', system: 'suico', rounds: 3, max_players: 8,
  time_base_s: 300, time_inc_s: 2, tables: 2, visibility: 'public' };

/**
 * Torneio online com relógio controlado: now() e os temporizadores são injetados, então o tempo
 * só anda quando o teste manda (advance). Nada depende do relógio real.
 */
async function setup({ players = [['Ana', 1500], ['Bruno', 1400]], cfg = {}, discovery = null, start = true } = {}) {
  const dir = createTournament(tmpDir(), { ...CFG, ...cfg });
  const s = await startServer({ dir, port: freePort(), host: '127.0.0.1', autoPort: true, discovery });
  const clock = { t: Date.now() };
  s.srv.online.now = () => clock.t;
  s.srv.online.timers = { set: (fn, ms) => ({ fn, ms, unref() {} }), clear: () => {} };
  const tokens = {};
  for (const [name, elo] of players) {
    const r = s.srv.svc.addPlayer(name, elo, { actor: 'teste' });
    tokens[name] = r.token;
  }
  if (start) { s.srv.svc.start(); s.srv.svc.startRound(1); }
  s.clock = clock;
  s.tokens = tokens;
  s.game = () => s.srv.svc.games().find((g) => g.kind === 'online' && g.black_id != null);
  s.advance = (ms) => { clock.t += ms; s.srv.online.tick(); };
  s.connect = () => connect({ port: s.srv.port });
  return s;
}

/** Dois participantes conectados e na partida (ambos entraram com game.join, então a partida começa). */
async function startGame(s, { white = 'Ana', black = 'Bruno' } = {}) {
  const g = s.game();
  const w = await s.connect();
  const b = await s.connect();
  w.send({ v: 1, t: 'hello', token: s.tokens[white], id: 'hw' });
  await w.next((m) => m.ref === 'hw');
  b.send({ v: 1, t: 'hello', token: s.tokens[black], id: 'hb' });
  await b.next((m) => m.ref === 'hb');
  w.send({ v: 1, t: 'game.join', game: g.id, id: 'jw' });
  await w.next((m) => m.ref === 'jw');
  b.send({ v: 1, t: 'game.join', game: g.id, id: 'jb' });
  const st = await b.next((m) => m.ref === 'jb');
  return { g, w, b, state: st.snapshot };
}

module.exports = { setup, startGame, CFG, tmpDir, freePort };
