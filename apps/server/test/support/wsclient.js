'use strict';
/** Cliente WebSocket mínimo para testes (RFC 6455, mascaramento do cliente). */
const net = require('node:net');
const crypto = require('node:crypto');

function encodeFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length >= 65536) throw new Error('frame grande demais para o teste');
  const mask = crypto.randomBytes(4);
  const head = payload.length < 126
    ? Buffer.from([0x81, 0x80 | payload.length])
    : Buffer.from([0x81, 0x80 | 126, payload.length >> 8, payload.length & 0xff]);
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
  return Buffer.concat([head, mask, masked]);
}

/** Conecta em host:port (cabeçalhos extras opcionais, ex.: cookie do relay). Resolve com o cliente. */
function connect({ host = '127.0.0.1', port, path = '/ws', headers = {} }) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(port, host);
    let buf = Buffer.alloc(0), upgraded = false, closed = false;
    const inbox = [], waiters = [];
    const extra = Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('');
    const client = {
      inbox,
      get closed() { return closed; },
      send(obj) { sock.write(encodeFrame(JSON.stringify(obj))); },
      /** Espera a primeira mensagem que satisfaça pred (já recebida ou futura). */
      next(pred = () => true, ms = 3000) {
        const hit = inbox.findIndex(pred);
        if (hit >= 0) return Promise.resolve(inbox.splice(hit, 1)[0]);
        return new Promise((res, rej) => {
          const w = { pred, res };
          waiters.push(w);
          const t = setTimeout(() => {
            const i = waiters.indexOf(w);
            if (i >= 0) { waiters.splice(i, 1); rej(new Error('timeout esperando mensagem')); }
          }, ms);
          w.res = (v) => { clearTimeout(t); res(v); };
        });
      },
      // Fechamento educado: frame de close (opcode 8) e depois fim do TCP, como um navegador faz.
      close() {
        // Frame de fechamento mascarado (0x88 = FIN + opcode 8, sem payload) e depois fim do TCP.
        if (!closed && sock.writable) sock.write(Buffer.concat([Buffer.from([0x88, 0x80]), crypto.randomBytes(4)]));
        sock.end();
      },
    };
    const deliver = (msg) => {
      const w = waiters.findIndex((x) => x.pred(msg));
      if (w >= 0) waiters.splice(w, 1)[0].res(msg); else inbox.push(msg);
    };
    const parse = () => {
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        const payload = buf.subarray(off, off + len);
        buf = buf.subarray(off + len);
        if (op === 1) deliver(JSON.parse(payload.toString('utf8')));
        else if (op === 8) { closed = true; sock.end(); }
      }
    };
    sock.on('connect', () => sock.write(
      `GET ${path} HTTP/1.1\r\nHost: ${host}:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${extra}\r\n`));
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (!upgraded) {
        const i = buf.indexOf('\r\n\r\n');
        if (i < 0) return;
        const head = buf.subarray(0, i).toString('latin1');
        buf = buf.subarray(i + 4);
        if (!/^HTTP\/1\.1 101/.test(head)) { sock.destroy(); reject(new Error('handshake recusado: ' + head.split('\r\n')[0])); return; }
        upgraded = true;
        resolve(client);
      }
      parse();
    });
    sock.on('close', () => { closed = true; });
    sock.on('error', reject);
  });
}

module.exports = { connect };
