#!/usr/bin/env node
'use strict';
/**
 * maria open CHESS — RELAY (retransmissão). Sem dependências.
 * Só repassa bytes entre o navegador do jogador e o celular/PC anfitrião. NÃO conhece regras de xadrez,
 * não guarda partidas nem senhas: o anfitrião continua sendo o servidor autoritativo.
 *
 *  anfitrião --(conexão de saída, "Upgrade: websocket")--> /host?code=...&key=...   (pool de sockets ociosos)
 *  jogador   --> GET /j/<code>  (grava cookie oc_room e vai para /)  --> demais requisições seguem o cookie
 * Cada requisição/WebSocket do jogador consome um socket ocioso do anfitrião, que o liga ao servidor local.
 */
const http = require('node:http');
const crypto = require('node:crypto');

const CODE_RE = /^[A-Za-z0-9]{10,32}$/;
const KEY_RE = /^[a-f0-9]{32,64}$/;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function eq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function cookie(req, name) { const m = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '=')); return m ? m.slice(name.length + 1) : null; }
const page = (res, status, text) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:system-ui;max-width:32rem;margin:15vh auto;padding:0 1rem"><h2>maria open CHESS</h2><p>${text}</p>`); };

function createRelay({ maxRooms = 200, maxIdle = 16, maxActive = 300, idleGraceMs = 60000 } = {}) {
  const rooms = new Map(); // code -> { key, idle:[], active, gone:timer }
  const server = http.createServer();

  const takeSocket = (room) => { while (room.idle.length) { const s = room.idle.shift(); if (!s.destroyed) return s; } return null; };
  const dropIfEmpty = (code, room) => {
    if (room.idle.length || room.active) return;
    clearTimeout(room.gone);
    room.gone = setTimeout(() => { if (!room.idle.length && !room.active && rooms.get(code) === room) rooms.delete(code); }, idleGraceMs);
    room.gone.unref?.();
  };
  const roomOf = (req) => { const c = cookie(req, 'oc_room'); return c && CODE_RE.test(c) ? [c, rooms.get(c)] : [null, null]; };

  server.on('request', (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
    const j = /^\/j\/([A-Za-z0-9]+)\/?$/.exec(u.pathname);
    if (j && (req.method === 'GET' || req.method === 'HEAD')) {
      if (!rooms.has(j[1])) return page(res, 404, 'Este torneio não está online agora. Peça ao organizador para conferir se o servidor está aberto.');
      const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
      res.writeHead(302, { 'set-cookie': `oc_room=${j[1]}; Path=/; Max-Age=86400; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`, location: '/' + u.search, 'cache-control': 'no-store' });
      return res.end();
    }
    const [code, room] = roomOf(req);
    if (!code) return page(res, 200, 'Relay ativo. Abra o link de convite do torneio (começa com <code>/j/…</code>).');
    if (!room) return page(res, 404, 'Este torneio não está online agora. Peça ao organizador para conferir se o servidor está aberto.');
    if (room.active >= maxActive) return page(res, 503, 'Servidor do torneio ocupado. Tente de novo em instantes.');
    const s = takeSocket(room);
    if (!s) return page(res, 503, 'O anfitrião está reconectando. Tente de novo em alguns segundos.');
    room.active++;
    const done = once(() => { room.active--; dropIfEmpty(code, room); });
    const headers = { ...req.headers, connection: 'close' };
    if (!headers['x-forwarded-for']) headers['x-forwarded-for'] = req.socket.remoteAddress || '';
    const p = http.request({ createConnection: () => s, method: req.method, path: req.url, headers });
    p.on('response', (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('end', done); });
    p.on('error', (e) => { if (process.env.RELAY_DEBUG) console.error('proxy', e); done(); if (!res.headersSent) page(res, 502, 'Falha ao falar com o anfitrião.'); else res.destroy(); });
    res.on('close', () => { done(); s.destroy(); });
    req.pipe(p);
  });

  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, 'http://x');
    socket.on('error', () => {});
    if (u.pathname === '/host') return registerHost(req, socket, u);
    const [code, room] = roomOf(req);
    const s = room && room.active < maxActive ? takeSocket(room) : null;
    if (!s) return socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    room.active++;
    const done = once(() => { room.active--; dropIfEmpty(code, room); });
    const upHeaders = { ...req.headers };
    if (!upHeaders['x-forwarded-for']) upHeaders['x-forwarded-for'] = req.socket.remoteAddress || '';
    const p = http.request({ createConnection: () => s, method: 'GET', path: req.url, headers: upHeaders });
    p.on('upgrade', (r, ps, ph) => {
      let h = `HTTP/1.1 101 Switching Protocols\r\n`;
      for (let i = 0; i < r.rawHeaders.length; i += 2) h += `${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}\r\n`;
      socket.write(h + '\r\n'); if (ph.length) socket.write(ph); if (head.length) ps.write(head);
      ps.pipe(socket); socket.pipe(ps);
      ps.on('error', () => {}); const end = () => { done(); ps.destroy(); socket.destroy(); };
      ps.on('close', end); socket.on('close', end);
    });
    p.on('response', (r) => { done(); socket.end(`HTTP/1.1 ${r.statusCode} X\r\nConnection: close\r\n\r\n`); });
    p.on('error', () => { done(); socket.destroy(); });
    p.end();
  });

  function registerHost(req, socket, u) {
    const code = u.searchParams.get('code') || '', key = u.searchParams.get('key') || '';
    const ws = req.headers['sec-websocket-key'];
    const bad = (st, msg) => socket.end(`HTTP/1.1 ${st} ${msg}\r\nConnection: close\r\n\r\n`);
    if (!CODE_RE.test(code) || !KEY_RE.test(key) || !ws) return bad(400, 'Bad Request');
    let room = rooms.get(code);
    if (!room) { if (rooms.size >= maxRooms) return bad(503, 'Full'); room = { key, idle: [], active: 0, gone: null }; rooms.set(code, room); }
    else if (!eq(room.key, key)) return bad(409, 'Conflict');
    if (room.idle.length >= maxIdle) return bad(429, 'Too Many');
    clearTimeout(room.gone);
    const accept = crypto.createHash('sha1').update(ws + WS_GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true); socket.setKeepAlive(true, 20000);
    socket.on('data', () => {}); socket.on('end', () => socket.destroy()); // sem leitor o Node não percebe o fechamento
    room.idle.push(socket);
    socket.on('close', () => { const i = room.idle.indexOf(socket); if (i >= 0) room.idle.splice(i, 1); dropIfEmpty(code, room); });
  }

  return { server, rooms, listen: (port, host = '0.0.0.0') => new Promise((r) => server.listen(port, host, () => r(server.address().port))), close: () => new Promise((r) => { for (const rm of rooms.values()) { clearTimeout(rm.gone); rm.idle.forEach((s) => s.destroy()); } server.close(() => r()); server.closeAllConnections?.(); }) };
}
function once(f) { let d = false; return () => { if (!d) { d = true; f(); } }; }

module.exports = { createRelay };
if (require.main === module) createRelay().listen(Number(process.env.PORT) || 8080).then((p) => console.log(`maria open CHESS relay ouvindo na porta ${p}`));
