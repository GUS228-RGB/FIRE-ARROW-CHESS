'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, startGame } = require('./helpers');

const snapOf = (s, gid) => s.srv.online.snapshot(gid, null);
const BASE = 300000, INC = 2000;

test('relógio: começa com o tempo base dos dois lados quando a partida inicia', async () => {
  const s = await setup();
  try {
    const { g, w, b, state } = await startGame(s);
    assert.equal(state.state, 'playing');
    assert.equal(snapOf(s, g.id).whiteMs, BASE);
    assert.equal(snapOf(s, g.id).blackMs, BASE);
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('relógio: só desconta de quem está pensando e o incremento entra após o lance', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    s.advance(5000);
    assert.equal(snapOf(s, g.id).whiteMs, BASE - 5000, 'brancas pensaram 5s');
    assert.equal(snapOf(s, g.id).blackMs, BASE, 'pretas intactas');
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm' });
    await w.next((m) => m.ref === 'm' && m.t === 'game.state');
    assert.equal(snapOf(s, g.id).whiteMs, BASE - 5000 + INC, 'lance desconta o tempo gasto e soma o incremento');
    s.advance(10000);
    assert.equal(snapOf(s, g.id).blackMs, BASE - 10000, 'agora as pretas gastam');
    assert.equal(snapOf(s, g.id).whiteMs, BASE - 5000 + INC, 'brancas param de gastar');
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('relógio: desconexão não reinicia, não dá tempo extra e não altera o desconto', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm' });
    await w.next((m) => m.ref === 'm' && m.t === 'game.state');
    s.advance(10000);
    const antes = snapOf(s, g.id).blackMs;
    assert.equal(antes, BASE - 10000);
    b.close(); // Bruno cai da rede no próprio turno
    await new Promise((r) => setTimeout(r, 30));
    s.advance(10000);
    const durante = snapOf(s, g.id).blackMs;
    assert.equal(durante, BASE - 20000, 'o relógio continua correndo enquanto o participante está fora');
    const b2 = await s.connect();
    b2.send({ v: 1, t: 'hello', token: s.tokens.Bruno, id: 'h' });
    await b2.next((m) => m.ref === 'h');
    b2.send({ v: 1, t: 'game.join', game: g.id, id: 'j' });
    await b2.next((m) => m.ref === 'j');
    assert.equal(snapOf(s, g.id).blackMs, BASE - 20000, 'reconectar não devolve nem reinicia o tempo');
    w.close(); b2.close();
  } finally { await s.stop(); }
});

test('relógio: encerramento por tempo define o resultado e bloqueia novos lances', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, id: 'm' });
    await w.next((m) => m.ref === 'm' && m.t === 'game.state');
    s.advance(snapOf(s, g.id).blackMs + 1); // estoura o relógio das pretas
    const st = snapOf(s, g.id);
    assert.equal(st.state, 'finished');
    assert.equal(st.result, '1-0', 'pretas perdem por tempo');
    assert.equal(st.reason, 'timeout');
    b.send({ v: 1, t: 'game.move', game: g.id, from: 'e7', to: 'e5', seq: 1, id: 'tarde' });
    assert.equal((await b.next((m) => m.ref === 'tarde' && m.t === 'error')).code, 'finished');
    w.close(); b.close();
  } finally { await s.stop(); }
});

test('relógio: o cliente não consegue alterar o tempo enviando campos extras', async () => {
  const s = await setup();
  try {
    const { g, w, b } = await startGame(s);
    w.send({ v: 1, t: 'game.move', game: g.id, from: 'e2', to: 'e4', seq: 0, whiteMs: 999999999, id: 'm' });
    await w.next((m) => m.ref === 'm' && m.t === 'game.state');
    assert.equal(snapOf(s, g.id).whiteMs, BASE + INC, 'campo whiteMs enviado pelo cliente é ignorado');
    w.close(); b.close();
  } finally { await s.stop(); }
});
