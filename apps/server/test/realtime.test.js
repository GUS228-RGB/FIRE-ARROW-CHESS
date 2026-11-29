'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, startGame } = require('./helpers');

const tick = () => new Promise((r) => setTimeout(r, 30));

test('comunicação: inscrição por nome e rating devolve token e só para quem se inscreveu', async () => {
  const s = await setup({ players: [], start: false });
  try {
    const c = await s.connect();
    c.send({ v: 1, t: 'hello', name: 'Carla', rating: 1300, id: 'h' });
    const w = await c.next((m) => m.ref === 'h');
    assert.equal(w.t, 'welcome');
    assert.equal(w.player.name, 'Carla');
    assert.equal(w.player.rating, 1300);
    assert.ok(typeof w.token === 'string' && w.token.length >= 20, 'token emitido na inscrição');
    const other = await s.connect();
    other.send({ v: 1, t: 'tournament.get', id: 't' });
    const info = await other.next((m) => m.ref === 't');
    assert.equal(info.t, 'tournament.state');
    assert.equal(JSON.stringify(info).includes(w.token), false, 'token nunca aparece para outros');
    c.close(); other.close();
  } finally { await s.stop(); }
});

test('comunicação: ping, mensagem inválida e mensagem grande geram resposta de erro, sem derrubar a conexão', async () => {
  const s = await setup({ start: false });
  try {
    const c = await s.connect();
    c.send({ v: 1, t: 'ping', n: 7, id: 'p' });
    assert.equal((await c.next((m) => m.ref === 'p')).t, 'pong');
    c.send({ v: 1, t: 'nao-existe', id: 'x' });
    assert.equal((await c.next((m) => m.t === 'error' && m.ref === 'x')).code, 'bad_message');
    c.send({ v: 1, t: 'hello', name: '<script>', rating: 1000, id: 'y' });
    assert.equal((await c.next((m) => m.t === 'error' && m.ref === 'y')).code, 'bad_message');
    c.send({ v: 1, t: 'ping', pad: 'x'.repeat(9000), id: 'z' });
    assert.equal((await c.next((m) => m.t === 'error' && m.ref === 'z')).code, 'too_large');
    c.send({ v: 1, t: 'ping', n: 8, id: 'p2' });
    assert.equal((await c.next((m) => m.ref === 'p2')).t, 'pong', 'conexão continua viva');
    c.close();
  } finally { await s.stop(); }
});

test('reconexão: participante volta com o token e recupera o estado exato da partida', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm1' });
    await w.next((m) => m.ref === 'm1' && m.t === 'game.state');
    b.send({ v: 1, t: 'game.move', game: g.id, from: 'e7', to: 'e5', seq: 1, id: 'm2' });
    await b.next((m) => m.ref === 'm2' && m.t === 'game.state');
    w.close(); // queda de internet do Ana
    await tick();
    const w2 = await s.connect();
    w2.send({ v: 1, t: 'hello', token: s.tokens.Ana, id: 'r1' });
    const back = await w2.next((m) => m.ref === 'r1');
    assert.equal(back.t, 'welcome');
    assert.equal(back.resumed, true);
    assert.equal(back.player.name, 'Ana');
    w2.send({ v: 1, t: 'game.join', game: g.id, id: 'r2' });
    const st = (await w2.next((m) => m.ref === 'r2')).snapshot;
    assert.equal(st.moves.length, 2, 'os dois lances persistem');
    assert.equal(st.fen.split(' ')[1], 'w', 'é a vez das brancas');
    assert.equal(st.you, 'w', 'Ana continua com as brancas');
    assert.equal(st.state, 'playing');
    w2.close(); b.close();
  } finally { await s.stop(); }
});

test('reconexão: estado sobrevive a reinício do servidor (recuperação do banco)', async () => {
  const { createTournament } = require('../src/headless');
  const { startServer } = require('../src/headless');
  const s = await setup();
  const dir = s.srv.dir;
  const tokens = s.tokens;
  const gid = s.game().id;
  const { w, b } = await startGame(s);
  w.send({ v: 1, t: 'game.move', game: gid, from: 'd2', to: 'd4', seq: 0, id: 'a' });
  await w.next((m) => m.ref === 'a');
  w.close(); b.close();
  await s.stop();
  const s2 = await startServer({ dir, port: 30000 + Math.floor(Math.random() * 20000), host: '127.0.0.1', autoPort: true });
  s2.srv.online.now = () => Date.now();
  s2.srv.online.timers = { set: (fn, ms) => ({ fn, ms, unref() {} }), clear: () => {} };
  try {
    const c = await require('./support/wsclient').connect({ port: s2.srv.port });
    c.send({ v: 1, t: 'hello', token: tokens.Ana, id: 'h' });
    await c.next((m) => m.ref === 'h');
    c.send({ v: 1, t: 'game.join', game: gid, id: 'j' });
    const st = (await c.next((m) => m.ref === 'j')).snapshot;
    assert.equal(st.moves.length, 1, 'lance anterior à queda foi recuperado do banco');
    assert.equal(st.lastMove, 'd2d4');
    c.close();
  } finally { await s2.stop(); }
  void createTournament;
});

test('duplicação: reenvio do mesmo lance (mesmo seq) não é aplicado duas vezes', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm1' });
    await w.next((m) => m.ref === 'm1' && m.t === 'game.state');
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'dup' });
    const err = await w.next((m) => m.ref === 'dup' && m.t === 'error');
    assert.equal(err.code, 'stale_seq');
    const st = await w.next((m) => m.ref === 'dup' && m.t === 'game.state');
    assert.equal(st.snapshot.moves.length, 1, 'tabuleiro não mudou com o reenvio');
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('duplicação: lance fora de ordem (seq à frente) é recusado', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 5, id: 'f' });
    assert.equal((await w.next((m) => m.ref === 'f' && m.t === 'error')).code, 'stale_seq');
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('identidade: token errado é recusado e não identifica ninguém', async () => {
  const s = await setup();
  try {
    const c = await s.connect();
    c.send({ v: 1, t: 'hello', token: 'a'.repeat(43), id: 'bad' });
    const e = await c.next((m) => m.ref === 'bad');
    assert.equal(e.t, 'error');
    assert.equal(e.code, 'bad_session');
    c.send({ v: 1, t: 'game.move', game: s.game().id, from: 'e2', to: 'e4', seq: 0, id: 'mv' });
    assert.equal((await c.next((m) => m.ref === 'mv')).code, 'unauthorized');
    c.close();
  } finally { await s.stop(); }
});

test('identidade: outro participante não consegue jogar pelo adversário nem usar o nome dele', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    // Bruno tenta mover no lugar de Ana (vez das brancas): recusado.
    b.send({ v: 1, t: 'game.move', game: g.id, from: 'e7', to: 'e5', seq: 0, id: 'roubo' });
    assert.equal((await b.next((m) => m.ref === 'roubo' && m.t === 'error')).code, 'not_your_turn');
    // Inscrever de novo na mesma conexão é recusado (não troca de identidade).
    b.send({ v: 1, t: 'hello', name: 'Ana', rating: 1500, id: 'again' });
    assert.equal((await b.next((m) => m.ref === 'again')).code, 'forbidden');
    // Inscrever outra conexão com o mesmo nome cria um participante NOVO, sem acesso à conta da Ana.
    // Torneio já começou: inscrições estão fechadas, então ninguém novo entra com esse nome.
    const c = await s.connect();
    c.send({ v: 1, t: 'hello', name: 'Ana', rating: 1500, id: 'homonimo' });
    const resp = await c.next((m) => m.ref === 'homonimo');
    assert.equal(resp.t, 'error', 'inscrição fechada após o início do torneio');
    assert.equal(s.srv.svc.players().filter((p) => p.name === 'Ana').length, 1, 'nenhum participante duplicado');
    c.close(); w.close(); b.close();
  } finally { await s.stop(); }
});

test('espectador sem identificação vê a partida, mas não joga', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    const spec = await s.connect();
    spec.send({ v: 1, t: 'game.join', game: g.id, id: 'sp' });
    const st = (await spec.next((m) => m.ref === 'sp')).snapshot;
    assert.equal(st.you, null);
    spec.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'sm' });
    assert.equal((await spec.next((m) => m.ref === 'sm')).code, 'unauthorized');
    spec.close(); w.close(); b.close();
  } finally { await s.stop(); }
});

test('watchers recebem a atualização do lance em tempo real', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    const spec = await s.connect();
    spec.send({ v: 1, t: 'game.join', game: g.id, id: 'sp' });
    await spec.next((m) => m.ref === 'sp');
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm1' });
    const push = await spec.next((m) => m.t === 'game.state' && m.snapshot.moves.length === 1);
    assert.equal(push.snapshot.lastMove, 'e2e4');
    spec.close(); w.close(); b.close();
  } finally { await s.stop(); }
});
