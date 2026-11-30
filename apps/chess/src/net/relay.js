'use strict';
/**
 * Conexão pela internet via relay (relay/server.js). O cliente visita /j/CÓDIGO/, recebe o cookie oc_room
 * e usa o mesmo cookie no WebSocket. No navegador/WebView o cookie é tratado pelo próprio navegador;
 * em Node (testes) o cookie é lido do Set-Cookie e enviado manualmente.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./address'));
  else root.MariaRelay = factory(root.MariaAddress);
})(typeof self !== 'undefined' ? self : this, function (A) {
  async function openRelaySession(link, fetchImpl = globalThis.fetch, isNode = typeof process !== 'undefined' && !!process.versions?.node) {
    const { origin, code } = A.parseRelayLink(link);
    const visit = `${origin}/j/${code}/`;
    if (isNode) {
      const r = await fetchImpl(visit, { redirect: 'manual' });
      const setCookie = r.headers.get('set-cookie') || '';
      const m = /oc_room=([A-Za-z0-9]+)/.exec(setCookie);
      if (!m) throw new Error('Este torneio não está online agora pelo relay.');
      return { wsUrl: origin.replace(/^http/, 'ws') + '/ws', headers: { cookie: `oc_room=${m[1]}` } };
    }
    const r = await fetchImpl(visit, { redirect: 'follow', credentials: 'include' });
    if (!r.ok) throw new Error('Este torneio não está online agora pelo relay.');
    return { wsUrl: origin.replace(/^http/, 'ws') + '/ws', headers: null };
  }
  return { openRelaySession };
});
