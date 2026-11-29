'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup } = require('./helpers');

test('torneio com quatro participantes: cada um vê só as próprias partidas e todos veem os confrontos', async () => {
  const s = await setup({ players: [['Ana', 1500], ['Bruno', 1400], ['Carla', 1300], ['Davi', 1250]] });
  try {
    const pr = await (async () => {
      const c = await s.connect();
      c.send({ v: 1, t: 'tournament.pairings', id: 'p' });
      const r = await c.next((m) => m.ref === 'p');
      c.close();
      return r;
    })();
    assert.equal(pr.games.length, 2, 'duas partidas na primeira rodada');
    const seen = new Map();
    for (const name of ['Ana', 'Bruno', 'Carla', 'Davi']) {
      const c = await s.connect();
      c.send({ v: 1, t: 'hello', token: s.tokens[name], id: 'h' });
      await c.next((m) => m.ref === 'h');
      c.send({ v: 1, t: 'player.me', id: 'm' });
      const me = await c.next((m) => m.ref === 'm');
      seen.set(name, me.games);
      assert.equal(me.games.length, 1, name + ' tem uma partida');
      c.close();
    }
    const ids = new Set([...seen.values()].map((g) => g[0].id));
    assert.equal(ids.size, 2, 'cada partida tem dois participantes');
    // Cada participante tem exatamente um adversário: o outro que aparece com o mesmo id de partida.
    for (const [name, games] of seen) {
      const partners = [...seen].filter(([other, g]) => other !== name && g[0].id === games[0].id);
      assert.equal(partners.length, 1, name + ' tem exatamente um adversário na partida');
    }
  } finally { await s.stop(); }
});
