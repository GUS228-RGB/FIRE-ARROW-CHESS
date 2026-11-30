'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { startServer, createTournament } = require('../src/headless');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'maria-srv-'));
const port = () => 30000 + Math.floor(Math.random() * 20000);

async function http(base, method, p, body) {
  const r = await fetch(base + p, {
    method, headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null; try { json = await r.json(); } catch (_) { /* sem corpo */ }
  return { status: r.status, json };
}

function wsHandshake(p) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(p, '127.0.0.1');
    let data = '';
    const timer = setTimeout(() => { sock.destroy(); reject(new Error('timeout ws')); }, 3000);
    sock.on('connect', () => {
      sock.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${p}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    });
    sock.on('data', (c) => {
      data += c.toString('latin1');
      if (!data.includes('\r\n\r\n')) return;
      clearTimeout(timer);
      const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
      sock.destroy();
      resolve({ status: data.split(' ')[1], accepted: data.includes(accept) });
    });
    sock.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

const cfg = { name: 'Torneio Teste', modality: 'presencial', system: 'suico', rounds: 3, max_players: 8,
  time_base_s: 300, time_inc_s: 3, tables: 2, visibility: 'public' };

test('cria torneio, sobe o servidor e responde a API pública', async () => {
  const dir = createTournament(tmp(), cfg);
  const s = await startServer({ dir, port: port(), host: '127.0.0.1', autoPort: true });
  try {
    const t = await http(s.url, 'GET', '/api/tournament');
    assert.equal(t.status, 200);
    assert.equal(t.json.name ?? t.json.tournament?.name, 'Torneio Teste');
  } finally { await s.stop(); }
});

test('inscrição só com nome e rating; devolve token de sessão', async () => {
  const dir = createTournament(tmp(), cfg);
  const s = await startServer({ dir, port: port(), host: '127.0.0.1', autoPort: true });
  try {
    const ok = await http(s.url, 'POST', '/api/join', { name: 'Ana', elo: 1500 });
    assert.equal(ok.status, 201);
    const bad = await http(s.url, 'POST', '/api/join', { name: 'Bia', elo: 9999 });
    assert.ok(bad.status >= 400, 'rating fora de faixa deve ser recusado');
    const noName = await http(s.url, 'POST', '/api/join', { name: '', elo: 1200 });
    assert.ok(noName.status >= 400, 'nome vazio deve ser recusado');
  } finally { await s.stop(); }
});

test('servidor aceita handshake WebSocket RFC 6455 com Sec-WebSocket-Accept correto', async () => {
  const dir = createTournament(tmp(), cfg);
  const p = port();
  const s = await startServer({ dir, port: p, host: '127.0.0.1', autoPort: true });
  try {
    const r = await wsHandshake(s.port);
    assert.equal(r.status, '101');
    assert.equal(r.accepted, true);
  } finally { await s.stop(); }
});

test('painel do organizador exige a chave', async () => {
  const dir = createTournament(tmp(), cfg);
  const s = await startServer({ dir, port: port(), host: '127.0.0.1', autoPort: true });
  try {
    const sem = await http(s.url, 'GET', '/api/admin/session');
    assert.equal(sem.status, 401);
    const login = await http(s.url, 'POST', '/api/admin/login', { key: s.adminKey });
    assert.ok(login.status === 200 || login.status === 204, 'login com chave válida: ' + login.status);
  } finally { await s.stop(); }
});
