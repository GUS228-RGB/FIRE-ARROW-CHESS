'use strict';
/**
 * MARIA OPEN SERVER — entrada sem terminal.
 * Usado pelo aplicativo (Android/desktop) e pelos testes. Hospeda UM torneio por processo,
 * sem partidas avulsas: toda partida pertence a um torneio e a um confronto.
 */
const path = require('node:path');
const fs = require('node:fs');
const { OpenChessServer } = require('./server/app');
const { Store } = require('./db/db');
const { TournamentService } = require('./core/tournament');

const WEB_DIR = path.resolve(__dirname, '..', 'web');

/** Cria o banco do torneio (se ainda não existir) e devolve o caminho da pasta. */
function createTournament(dir, cfg) {
  fs.mkdirSync(dir, { recursive: true });
  const dbFile = path.join(dir, 'torneio.db');
  if (fs.existsSync(dbFile)) return dir;
  const store = new Store(dbFile);
  try { TournamentService.create(store, cfg); } finally { store.close(); }
  return dir;
}

/** Sobe o servidor. Devolve { srv, url, adminKey, stop }. */
async function startServer({ dir, port = 8787, host = '0.0.0.0', autoPort = false, log = null, discovery = null }) {
  const srv = new OpenChessServer({ dir, webDir: WEB_DIR, log, discovery: discovery || false });
  srv.controlToken = require('node:crypto').randomBytes(16).toString('hex');
  await srv.listen({ port, host, autoPort });
  const adminKey = srv.adminKey;
  return {
    srv,
    port: srv.port,
    url: `http://127.0.0.1:${srv.port}`,
    adminKey,
    discoveryPort: srv.discovery ? srv.discovery.port : null,
    stop: () => srv.close(),
  };
}

module.exports = { startServer, createTournament, WEB_DIR };
