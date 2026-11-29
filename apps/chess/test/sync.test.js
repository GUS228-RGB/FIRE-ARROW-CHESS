'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, chessClient, until } = require('./helpers');
const { historyRows, clockText, resultText, boardGrid } = require('../src/core/format');
const { GameView } = require('../src/core/game-view');

/** Dois clientes do CHESS, cada um já identificado com o token do seu participante. */
async function twoClients(s) {
  const a = chessClient(s);
  const b = chessClient(s);
  a.store.set('maria.token.127.0.0.1:' + s.port, s.tokens.Ana);
  b.store.set('maria.token.127.0.0.1:' + s.port, s.tokens.Bruno);
  await a.c.connect(); await until(() => a.c.status === 'identified');
  await b.c.connect(); await until(() => b.c.status === 'identified');
  return { ana: a.c, bruno: b.c };
}

test('tabuleiro sincroniza: lance de um participante aparece no outro em tempo real', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid);
    await bruno.openGame(gid);
    await until(() => ana.view.snap && ana.view.snap.state === 'playing');
    assert.equal(ana.view.myTurn, true, 'brancas começam');
    assert.equal(bruno.view.myTurn, false);
    await ana.move('e2', 'e4');
    await until(() => bruno.view.seq === 1);
    assert.equal(bruno.view.snap.lastMove, 'e2e4');
    assert.equal(bruno.view.myTurn, true, 'agora é a vez das pretas');
    assert.equal(boardGrid(bruno.view.snap.board, true).flat().find((c) => c.sq === 'e4').glyph, '♙', 'peão em e4 aparece para as pretas');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('integridade: cliente recusa lance ilegal ou fora da vez e não envia nada', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    await assert.rejects(ana.move('e2', 'e5'), /não permitido/);
    await assert.rejects(bruno.move('e7', 'e5'), /vez/);
    assert.equal(ana.view.seq, 0, 'nada foi enviado');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('integridade: mesmo forçando o envio, o servidor recusa lance ilegal e lance com seq errado', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    await assert.rejects(ana._send({ v: 1, t: 'game.move', game: gid, from: 'e2', to: 'e5', seq: 0 }), (e) => e.code === 'illegal');
    await assert.rejects(ana._send({ v: 1, t: 'game.move', game: gid, from: 'e2', to: 'e4', seq: 3 }), (e) => e.code === 'stale_seq');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('duplicação: segundo clique enquanto o lance está pendente não gera segundo envio', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    const first = ana.move('e2', 'e4');
    await assert.rejects(ana.move('e2', 'e4'), /confirmação/);
    await first;
    await until(() => bruno.view.seq === 1);
    assert.equal(bruno.view.history().length, 1, 'um lance só, não dois');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('histórico: lances aparecem em SAN, em pares numerados', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    await ana.move('e2', 'e4');
    await until(() => bruno.view.myTurn);
    await bruno.move('e7', 'e5');
    await until(() => ana.view.seq === 2);
    assert.deepEqual(historyRows(ana.view.history()), [{ n: 1, white: 'e4', black: 'e5' }]);
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('relógio: visão local desce só o relógio de quem joga, a partir do último snapshot', () => {
  const v = new GameView();
  v.apply({ moves: [], state: 'playing', turn: 'w', whiteMs: 300000, blackMs: 300000, serverTime: 1000, result: null, you: 'w' }, 1000);
  assert.deepEqual(v.clocks(1000), { w: 300000, b: 300000 });
  assert.deepEqual(v.clocks(4000), { w: 297000, b: 300000 }, 'brancas gastam 3 s');
  v.apply({ moves: ['e4'], state: 'playing', turn: 'b', whiteMs: 302000, blackMs: 300000, serverTime: 5000, result: null, you: 'w' }, 5000);
  assert.deepEqual(v.clocks(7000), { w: 302000, b: 298000 }, 'pretas gastam após o lance');
});

test('relógio: snapshot mais antigo nunca sobrescreve o atual (sem voltar no tempo)', () => {
  const v = new GameView();
  v.apply({ moves: ['e4', 'e5'], state: 'playing', turn: 'w', whiteMs: 1, blackMs: 1, serverTime: 10, result: null }, 1);
  assert.equal(v.apply({ moves: ['e4'], state: 'playing', turn: 'b', whiteMs: 9, blackMs: 9, serverTime: 5, result: null }, 2), false);
  assert.equal(v.seq, 2);
});

test('relógio: encerramento por tempo chega ao cliente como partida finalizada', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    await ana.move('e2', 'e4');
    await until(() => bruno.view.seq === 1);
    s.advance(bruno.view.snap.blackMs + 1);
    await until(() => bruno.view.finished);
    assert.equal(bruno.view.snap.reason, 'timeout');
    assert.equal(resultText(bruno.view.snap.result, bruno.view.snap.reason), 'Brancas venceram por tempo');
    assert.equal(clockText(0), '0.0');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('reconexão do cliente: depois de cair, recupera os lances feitos enquanto estava fora', async () => {
  const s = await setup();
  try {
    const gid = s.game().id;
    const { ana, bruno } = await twoClients(s);
    await ana.openGame(gid); await bruno.openGame(gid);
    await until(() => ana.view.myTurn);
    bruno.ws.close(); // Bruno cai
    await until(() => bruno.status === 'reconnecting' || bruno.status === 'connected' || bruno.status === 'identified');
    await ana.move('e2', 'e4');
    await until(() => bruno.status === 'identified', 4000);
    await until(() => bruno.view.seq === 1, 4000);
    assert.equal(bruno.view.snap.lastMove, 'e2e4');
    ana.close(); bruno.close();
  } finally { await s.stop(); }
});

test('torneio apenas: o cliente não oferece salas, desafios nem partidas avulsas', () => {
  const { ChessConnection } = require('../src/net/connection');
  const { MemoryStorage } = require('../src/core/storage');
  const c = new ChessConnection({ url: 'ws://127.0.0.1:1/ws', store: new MemoryStorage() });
  for (const m of ['createRoom', 'joinRoom', 'challenge', 'sendChallenge', 'quickMatch', 'createGame'])
    assert.equal(typeof c[m], 'undefined', m);
  c.close();
});

test('regressão: todo motivo de término que o servidor envia vira texto em português na interface', () => {
  const { resultText } = require('../src/core/format');
  // Motivos exatos de apps/server/src/chess/game.js e online.js, cada um com o resultado que ele pode ter.
  const decisive = ['checkmate', 'resign', 'timeout', 'abandon'];
  const draws = ['stalemate', 'repetition', 'fifty-move', 'insufficient', 'agreement'];
  for (const r of decisive) {
    const text = resultText('1-0', r);
    assert.match(text, /^Brancas venceram (por|pela) /, r + ' → ' + text);
    assert.equal(new RegExp('\\b' + r + '\\b').test(text), false, 'sem texto cru em inglês: ' + text);
  }
  for (const r of draws) {
    const text = resultText('1/2-1/2', r);
    assert.match(text, /^Empate (por|pela) /, r + ' → ' + text);
    assert.equal(new RegExp('\\b' + r + '\\b').test(text), false, 'sem texto cru em inglês: ' + text);
  }
  assert.equal(resultText('1/2-1/2', 'stalemate'), 'Empate por afogamento');
  assert.equal(resultText('0-1', 'checkmate'), 'Pretas venceram por xeque-mate');
});
