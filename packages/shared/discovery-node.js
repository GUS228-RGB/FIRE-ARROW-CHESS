'use strict';
/** Cliente de descoberta (Node / Android com Node). Usa só dgram; nenhum serviço externo. */
const dgram = require('node:dgram');
const D = require('./discovery');

/**
 * Envia o pedido para cada alvo (broadcast local por padrão) e junta as respostas durante timeoutMs.
 * Se nada for encontrado, o app deve oferecer conexão manual por IP:porta.
 */
function discover({ port = D.DISCOVERY_PORT, targets = ['255.255.255.255'], timeoutMs = 1500 } = {}) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    const found = new Map();
    const req = Buffer.from(D.buildRequest());
    sock.on('error', (e) => { try { sock.close(); } catch (_) { /* já fechado */ } reject(e); });
    sock.on('message', (buf, rinfo) => {
      const a = D.parseAnnounce(buf);
      if (!a) return;
      found.set(`${rinfo.address}:${a.httpPort}`, { address: rinfo.address, ...a });
    });
    sock.bind(0, () => {
      sock.setBroadcast(true);
      for (const t of targets) sock.send(req, port, t, () => { /* erro de rede ignorado: outros alvos seguem */ });
      setTimeout(() => { sock.close(); resolve([...found.values()]); }, timeoutMs);
    });
  });
}

module.exports = { discover };
