'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../protocol');

const ok = (o) => P.parseClientMessage(JSON.stringify({ v: 1, ...o }));

test('hello válido normaliza o nome', () => {
  const r = ok({ t: 'hello', name: '  Maria   Silva ', rating: 1500 });
  assert.equal(r.ok, true); assert.equal(r.msg.name, 'Maria Silva');
});
test('hello rejeita nome vazio, com controle ou HTML', () => {
  for (const name of ['', '   ', 'a\u0000b', '<b>x</b>', 'x'.repeat(25), 5])
    assert.equal(ok({ t: 'hello', name, rating: 1000 }).ok, false, String(name));
});
test('hello rejeita rating fora de faixa ou não inteiro', () => {
  for (const rating of [-1, 4001, 1500.5, '1500', null])
    assert.equal(ok({ t: 'hello', name: 'A', rating }).ok, false, String(rating));
});
test('hello aceita retomada só com token', () => {
  assert.equal(ok({ t: 'hello', token: 'a'.repeat(43) }).ok, true);
  assert.equal(ok({ t: 'hello', token: 123 }).ok, false);
  assert.equal(ok({ t: 'hello', token: 'x'.repeat(200) }).ok, false);
});
test('hello de inscrição aceita código de acesso opcional', () => {
  assert.equal(ok({ t: 'hello', name: 'Ana', rating: 1500, access: 'K7M-4QX' }).ok, true);
  assert.equal(ok({ t: 'hello', name: 'Ana', rating: 1500, access: 5 }).ok, false);
});
test('rejeita versão errada, tipo desconhecido, JSON ruim e não-texto', () => {
  assert.equal(P.parseClientMessage('{"v":2,"t":"ping"}').code, P.ERR.BAD_VERSION);
  assert.equal(ok({ t: 'welcome' }).code, P.ERR.BAD_MESSAGE);
  assert.equal(P.parseClientMessage('{oops').code, P.ERR.BAD_MESSAGE);
  assert.equal(P.parseClientMessage('[1]').code, P.ERR.BAD_MESSAGE);
  assert.equal(P.parseClientMessage(Buffer.from('x')).code, P.ERR.BAD_MESSAGE);
});
test('limite de tamanho', () => {
  const big = JSON.stringify({ v: 1, t: 'ping', pad: 'x'.repeat(P.LIMITS.maxMessageBytes) });
  assert.equal(P.parseClientMessage(big).code, P.ERR.TOO_LARGE);
});
test('game.move valida casas, promoção e seq', () => {
  const base = { t: 'game.move', game: 1, from: 'e2', to: 'e4', seq: 0 };
  assert.equal(ok(base).ok, true);
  assert.equal(ok({ ...base, from: 'e9' }).ok, false);
  assert.equal(ok({ ...base, from: 5 }).ok, false);
  assert.equal(ok({ ...base, promo: 'k' }).ok, false);
  assert.equal(ok({ ...base, promo: 'q' }).ok, true);
  assert.equal(ok({ ...base, seq: -1 }).ok, false);
  assert.equal(ok({ ...base, seq: '1' }).ok, false);
});
test('mensagens de sala livre e desafio são rejeitadas (só torneio)', () => {
  for (const t of ['room.create', 'room.join', 'rooms.list', 'challenge.send', 'challenge.accept'])
    assert.equal(ok({ t, room: 'ABC234', to: 'x', id: 'x' }).ok, false, t);
  assert.equal(ok({ t: 'tournament.get' }).ok, true);
});
test('relógio do torneio é validado por validClock', () => {
  assert.equal(P.validClock({ baseS: 300, incS: 3 }), true);
  assert.equal(P.validClock({ baseS: 1, incS: 0 }), false);
  assert.equal(P.validClock({ baseS: 300, incS: 999 }), false);
});
test('__proto__ no JSON não polui objetos', () => {
  const r = P.parseClientMessage('{"v":1,"t":"ping","__proto__":{"x":1}}');
  assert.equal(r.ok, true); assert.equal({}.x, undefined);
});
test('serverMessage/clientMessage só aceitam tipos conhecidos', () => {
  assert.throws(() => P.serverMessage('hello'));
  assert.throws(() => P.clientMessage('welcome'));
  assert.throws(() => P.serverMessage('rooms'));
  assert.equal(JSON.parse(P.serverMessage('pong', { n: 1 }, 'r1')).ref, 'r1');
});
