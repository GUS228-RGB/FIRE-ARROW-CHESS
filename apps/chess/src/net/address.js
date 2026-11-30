'use strict';
/**
 * Endereços digitados pelo participante (conexão manual por IP) e links do relay.
 * Não depende de rede: só valida e normaliza texto.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaAddress = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT_PORT = 8787;
  const HOST_RE = /^(localhost|(\d{1,3}\.){3}\d{1,3}|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*)$/i;

  /** "192.168.0.10", "192.168.0.10:8787", "http://192.168.0.10:8787/" -> {host, port, httpUrl, wsUrl} ou erro. */
  function parseServerAddress(raw) {
    let s = String(raw || '').trim();
    if (!s) throw new Error('Informe o endereço do servidor (IP ou nome) e a porta.');
    s = s.replace(/^(https?|wss?|ws):\/\//i, '').replace(/\/.*$/, '');
    let host = s, port = DEFAULT_PORT;
    const m = /^(.*):(\d{1,5})$/.exec(s);
    if (m) { host = m[1]; port = Number(m[2]); }
    if (!HOST_RE.test(host)) throw new Error('Endereço inválido.');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Porta inválida (1 a 65535).');
    return { host, port, httpUrl: `http://${host}:${port}`, wsUrl: `ws://${host}:${port}/ws` };
  }

  /** Aceita "https://relay.exemplo/j/ABC123/" ou o código; devolve {origin, code}. */
  function parseRelayLink(raw) {
    const s = String(raw || '').trim();
    const m = /^(https:\/\/[^/]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)\/j\/([A-Za-z0-9]+)\/?$/i.exec(s);
    if (!m) throw new Error('Link do relay inválido. Use o endereço completo, começando com https://, que termina em /j/CÓDIGO/.');
    return { origin: m[1], code: m[4] };
  }

  return { DEFAULT_PORT, parseServerAddress, parseRelayLink };
});
