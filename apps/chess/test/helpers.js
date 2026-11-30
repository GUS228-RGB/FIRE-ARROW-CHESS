'use strict';
/** Ambiente de teste: um MARIA OPEN SERVER real (mesmo código do app) e clientes do MARIA OPEN CHESS. */
const path = require('node:path');
const SRV = path.resolve(__dirname, '..', '..', 'server', 'test', 'helpers.js');
const { setup, startGame, freePort, tmpDir } = require(SRV);
const { MemoryStorage } = require('../src/core/storage');
const { ChessConnection } = require('../src/net/connection');

/** Cliente do CHESS apontado para o servidor de teste, com armazenamento próprio. */
function chessClient(s, opts = {}) {
  const store = opts.store || new MemoryStorage();
  const c = new ChessConnection({ url: `ws://127.0.0.1:${s.port}/ws`, store, reconnect: { minMs: 50, maxMs: 300 }, ...opts });
  return { c, store };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera uma condição (polling) com tempo limite. */
async function until(fn, ms = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(15); }
  throw new Error('condição não atingida a tempo');
}

module.exports = { setup, startGame, freePort, tmpDir, chessClient, sleep, until };
