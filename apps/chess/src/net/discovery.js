'use strict';
/**
 * Busca de servidores na rede local. Três caminhos, nesta ordem:
 *  1. ponte nativa do Android (window.MariaNative.discover), que faz o broadcast UDP no aparelho;
 *  2. shell local (/api/discover), no desktop;
 *  3. Node direto (testes e uso em terminal).
 * Em todos os caminhos, cada resposta é validada pelo formato compartilhado antes de chegar à interface.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../../packages/shared/discovery'));
  else root.MariaDiscoveryClient = factory(root.MariaDiscovery);
})(typeof self !== 'undefined' ? self : this, function (D) {
  /** Filtra e valida uma lista vinda de qualquer ponte: entradas fora do formato são descartadas. */
  function validList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (!item || typeof item.address !== 'string' || !/^[0-9.]{7,15}$/.test(item.address)) continue;
      // Monta o envelope do formato compartilhado e valida com o mesmo validador usado no protocolo.
      const packet = typeof item.packet === 'string' ? item.packet : JSON.stringify({
        magic: D.MAGIC, v: D.VERSION, t: 'announce', name: item.name, modality: item.modality,
        status: item.status, httpPort: item.httpPort, wsPort: item.wsPort });
      const a = D.parseAnnounce(Buffer.from(packet));
      if (a) out.push({ address: item.address, ...a });
    }
    return out;
  }

  async function findServers({ native = (typeof window !== 'undefined' ? window.MariaNative : null), shellBase = '', nodeDiscover = null, fetchImpl = globalThis.fetch, port, timeoutMs = 1200 } = {}) {
    if (native && typeof native.discover === 'function') {
      let raw;
      try { raw = native.discover(timeoutMs); } catch (e) { throw new Error('A busca nativa falhou: ' + e.message); }
      try { return validList(JSON.parse(raw || '[]')); } catch (_) { return []; }
    }
    if (nodeDiscover) return validList(await nodeDiscover({ port }));
    const r = await fetchImpl(`${shellBase}/api/discover`);
    if (!r.ok) throw new Error('A busca na rede não está disponível neste aparelho.');
    const body = await r.json();
    return validList(body.servers);
  }
  return { findServers, validList };
});
