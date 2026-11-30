'use strict';
/**
 * MARIA OPEN — descoberta na rede local (UDP). Formato compartilhado entre CHESS e SERVER.
 * Um pedido é enviado em broadcast; cada servidor responde em unicast com um anúncio público.
 * O anúncio NUNCA contém chave do organizador, tokens de participantes ou código de acesso.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaDiscovery = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DISCOVERY_PORT = 8790;
  const MAGIC = 'MARIA-OPEN';
  const VERSION = 1;
  const MAX_PACKET = 512;

  const buildRequest = () => JSON.stringify({ magic: MAGIC, v: VERSION, t: 'discover' });

  function parseRequest(buf) {
    if (!buf || buf.length > MAX_PACKET) return null;
    let m; try { m = JSON.parse(buf.toString('utf8')); } catch { return null; }
    return m && m.magic === MAGIC && m.v === VERSION && m.t === 'discover' ? m : null;
  }

  function buildAnnounce(info) {
    const a = {
      magic: MAGIC, v: VERSION, t: 'announce',
      name: String(info.name || '').slice(0, 100),
      modality: String(info.modality || ''),
      status: String(info.status || ''),
      wsPort: Number(info.wsPort), httpPort: Number(info.httpPort),
    };
    return JSON.stringify(a);
  }

  function parseAnnounce(buf) {
    if (!buf || buf.length > MAX_PACKET) return null;
    let m; try { m = JSON.parse(buf.toString('utf8')); } catch { return null; }
    if (!m || m.magic !== MAGIC || m.v !== VERSION || m.t !== 'announce') return null;
    if (!Number.isInteger(m.httpPort) || m.httpPort < 1 || m.httpPort > 65535) return null;
    if (typeof m.name !== 'string' || m.name.length > 100) return null;
    return { name: m.name, modality: String(m.modality || ''), status: String(m.status || ''),
      httpPort: m.httpPort, wsPort: Number.isInteger(m.wsPort) ? m.wsPort : m.httpPort };
  }

  return { DISCOVERY_PORT, MAGIC, VERSION, MAX_PACKET, buildRequest, parseRequest, buildAnnounce, parseAnnounce };
});
