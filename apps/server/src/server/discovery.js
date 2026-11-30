'use strict';
/** Respondedor de descoberta na rede local. Só responde pedidos válidos e nunca expõe segredos. */
const dgram = require('node:dgram');
const D = require(require('node:path').join(require('../shared-path'), 'discovery'));

function startDiscoveryResponder({ port = D.DISCOVERY_PORT, host = '0.0.0.0', info, log = () => {} }) {
  const sock = dgram.createSocket('udp4');
  sock.on('message', (buf, rinfo) => {
    if (!D.parseRequest(buf)) return; // pacote estranho: ignorado em silêncio
    try {
      sock.send(Buffer.from(D.buildAnnounce(info())), rinfo.port, rinfo.address);
    } catch (e) { log('aviso', 'descoberta: ' + e.message); }
  });
  sock.on('error', (e) => log('erro', 'descoberta: ' + e.message));
  return new Promise((resolve, reject) => {
    sock.once('error', reject);
    sock.bind(port, host, () => {
      sock.removeListener('error', reject);
      resolve({ port: sock.address().port, close: () => new Promise((r) => sock.close(() => r())) });
    });
  });
}

module.exports = { startDiscoveryResponder };
