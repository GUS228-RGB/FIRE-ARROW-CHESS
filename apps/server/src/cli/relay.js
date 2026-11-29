'use strict';
/**
 * Cliente do RELAY (relay/server.js): o anfitrião abre conexões de SAÍDA até o relay (funciona atrás de CGNAT, sem
 * abrir porta no roteador). Mantém um pequeno pool de sockets ociosos; quando um jogador chega, o relay usa um
 * deles e este código o liga ao servidor local 127.0.0.1:porta. Puro Node — roda também dentro do app Android.
 */
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => Array.from(crypto.randomBytes(12), (b) => ALPHA[b % ALPHA.length]).join('');

/** Endereço do relay: variável OPEN_CHESS_RELAY ou arquivo relay.txt na pasta de dados. */
function configuredRelay() {
  if (process.env.OPEN_CHESS_RELAY) return process.env.OPEN_CHESS_RELAY.trim();
  try { return fs.readFileSync(path.join(process.env.OPEN_CHESS_HOME || path.join(require('node:os').homedir(), 'open-chess'), 'relay.txt'), 'utf8').trim(); } catch (_) { return ''; }
}
function saveRelay(url) {
  const dir = process.env.OPEN_CHESS_HOME || path.join(require('node:os').homedir(), 'open-chess');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'relay.txt');
  if (!url) { try { fs.unlinkSync(f); } catch (_) { /* não existia */ } return ''; }
  const u = normalizeRelay(url); fs.writeFileSync(f, u); return u;
}
function normalizeRelay(raw) {
  let t = String(raw || '').trim(); if (!t) return '';
  if (!/^https?:\/\//i.test(t)) t = 'https://' + t;
  let u; try { u = new URL(t); } catch (_) { throw new Error('Endereço do relay inválido.'); }
  if (u.protocol === 'http:' && !/^(localhost|127\.|10\.|192\.168\.)/.test(u.hostname)) throw new Error('O relay precisa usar https (criptografado).');
  return u.origin;
}

function startRelay({ port, relayUrl, timeoutMs = 20000, log = () => {}, poolSize = 4 }) {
  const origin = normalizeRelay(relayUrl);
  const u = new URL(origin), lib = u.protocol === 'http:' ? http : https;
  const code = newCode(), key = crypto.randomBytes(16).toString('hex');
  let stopped = false, downCb = null, everUp = false, idle = 0, lastUp = Date.now(), fails = 0;
  const sockets = new Set();
  // Temporizadores de reconexão ficam registrados para o stop() cancelá-los (senão o processo não encerra).
  const pend = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { pend.delete(t); fn(); }, ms); pend.add(t); return t; };

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (msg) => { if (settled) return; settled = true; stop(); reject(new Error(`Relay: ${msg}`)); };
    const timer = setTimeout(() => fail('sem resposta do servidor relay'), timeoutMs);

    function open() {
      if (stopped) return;
      const req = lib.request({ hostname: u.hostname, port: u.port || (lib === https ? 443 : 80), path: `/host?code=${code}&key=${key}`, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), 'Sec-WebSocket-Version': '13' } });
      let up = false;
      const retry = () => { if (stopped) return; fails++; later(open, Math.min(15000, 500 * 2 ** Math.min(fails, 5))); };
      req.on('upgrade', (res, socket, head) => {
        if (stopped) { socket.destroy(); return; }
        up = true; idle++; fails = 0; lastUp = Date.now(); sockets.add(socket);
        if (!everUp) { everUp = true; settled = true; clearTimeout(timer); resolve({ url: `${origin}/j/${code}/`, provider: 'relay', label: `Relay (${u.host})`, stop, onDown: (cb) => { downCb = cb; } }); }
        let taken = false;
        socket.setKeepAlive(true, 20000);
        socket.on('error', () => {});
        socket.on('close', () => { sockets.delete(socket); if (!taken) { idle--; retry(); } });
        socket.once('data', (first) => {
          taken = true; idle--; open(); // repõe o pool
          const local = net.connect(port, '127.0.0.1');
          local.on('error', () => socket.destroy()); socket.on('error', () => local.destroy());
          local.write(first); socket.pipe(local); local.pipe(socket);
          local.on('close', () => socket.destroy()); socket.on('close', () => local.destroy());
        });
        if (head && head.length) socket.unshift(head);
      });
      req.on('response', (res) => { res.resume(); if (!everUp) fail(res.statusCode === 409 ? 'código já em uso' : `o relay recusou (HTTP ${res.statusCode})`); else retry(); });
      req.on('error', (e) => { if (!everUp) { if (fails++ >= 2) fail(`não foi possível conectar (${e.code || e.message})`); else later(open, 800); } else if (!up) retry(); });
      req.end();
    }
    for (let i = 0; i < poolSize; i++) open();
    const watch = setInterval(() => { if (everUp && idle <= 0 && Date.now() - lastUp > 45000 && downCb) { const cb = downCb; downCb = null; cb(1); } }, 5000); watch.unref?.();
    function stop() { stopped = true; clearTimeout(timer); clearInterval(watch); for (const t of pend) clearTimeout(t); pend.clear(); downCb = null; for (const s of sockets) s.destroy(); sockets.clear(); }
  });
}

module.exports = { startRelay, configuredRelay, saveRelay, normalizeRelay };
