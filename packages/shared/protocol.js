'use strict';
/**
 * MARIA OPEN — protocolo compartilhado v1 (CHESS <-> SERVER).
 * JSON sobre WebSocket. Uma única fonte de verdade para tipos de mensagem,
 * limites, códigos de erro e validação. Funciona em Node e no navegador.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaProtocol = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PROTOCOL_VERSION = 1;
  const LIMITS = Object.freeze({
    maxMessageBytes: 8 * 1024, nameMax: 24, ratingMin: 0, ratingMax: 4000,
    clockBaseMaxS: 10800, clockIncMaxS: 180,
  });

  const ERR = Object.freeze({
    BAD_MESSAGE: 'bad_message', TOO_LARGE: 'too_large', BAD_VERSION: 'bad_version',
    NOT_HELLO: 'not_hello', RATE_LIMIT: 'rate_limit', FULL: 'server_full',
    NO_TOURNAMENT: 'no_tournament', NO_GAME: 'no_game', NOT_YOUR_TURN: 'not_your_turn',
    ILLEGAL_MOVE: 'illegal_move', STALE_SEQ: 'stale_seq', FORBIDDEN: 'forbidden',
    BAD_SESSION: 'bad_session', GAME_OVER: 'game_over', INTERNAL: 'internal',
  });

  // Somente mensagens de torneio. Não existem salas livres, desafios nem partidas avulsas.
  const C2S = Object.freeze([
    'hello', 'ping', 'tournament.get', 'tournament.pairings', 'player.me', 'game.join',
    'game.move', 'game.resign', 'game.draw.offer', 'game.draw.accept', 'game.draw.decline',
    'game.sync',
  ]);
  const S2C = Object.freeze([
    'welcome', 'error', 'pong', 'tournament.state', 'pairings', 'player.state', 'game.start', 'game.state', 'game.over', 'peer.status',
  ]);

  const SQ = /^[a-h][1-8]$/;
  const CTRL = /[\u0000-\u001f\u007f<>]/;
  const isStr = (v, max, min = 1) => typeof v === 'string' && v.length >= min && v.length <= max;
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const cleanName = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim();

  function validName(v) {
    return typeof v === 'string' && !CTRL.test(v) && isStr(cleanName(v), LIMITS.nameMax);
  }
  function validClock(c) {
    return !!c && isInt(c.baseS, 10, LIMITS.clockBaseMaxS) && isInt(c.incS, 0, LIMITS.clockIncMaxS);
  }
  // validClock e LIMITS.clock* permanecem para o relógio do torneio (usado pelo servidor)
  const isGame = (v) => Number.isInteger(v) && v > 0 && v <= 2147483647; // id de partida (inteiro)
  const gameOnly = (m) => (isGame(m.game) ? null : 'game inválido');


  const CHECK = {
    // Duas formas: entrar no torneio (nome + rating [+ código de acesso]) ou retomar com o token recebido.
    'hello': (m) => {
      if (m.token !== undefined) return isStr(m.token, 128) ? null : 'token inválido';
      if (!validName(m.name)) return 'nome inválido';
      if (!isInt(m.rating, LIMITS.ratingMin, LIMITS.ratingMax)) return 'rating inválido';
      if (m.access !== undefined && !isStr(m.access, 32)) return 'access inválido';
      if (m.client !== undefined && !isStr(m.client, 40)) return 'client inválido';
      return null;
    },

    'ping': (m) => (m.n === undefined || isInt(m.n, 0, 2 ** 31) ? null : 'n inválido'),
    'tournament.get': () => null,
    'tournament.pairings': () => null,
    'player.me': () => null,
    'game.join': gameOnly,
    'game.move': (m) => {
      if (!isGame(m.game)) return 'game inválido';
      if (typeof m.from !== 'string' || typeof m.to !== 'string' || !SQ.test(m.from) || !SQ.test(m.to)) return 'casas inválidas';
      if (m.promo !== undefined && !['q', 'r', 'b', 'n'].includes(m.promo)) return 'promoção inválida';
      if (!isInt(m.seq, 0, 100000)) return 'seq inválido';
      return null;
    },
    'game.resign': gameOnly, 'game.draw.offer': gameOnly, 'game.draw.accept': gameOnly,
    'game.draw.decline': gameOnly, 'game.sync': gameOnly,
  };

  function byteLength(s) {
    if (typeof Buffer !== 'undefined') return Buffer.byteLength(s, 'utf8');
    return new TextEncoder().encode(s).length;
  }
  const bad = (code, message) => ({ ok: false, code, message });

  /** Valida o texto bruto de um cliente. */
  function parseClientMessage(raw) {
    if (typeof raw !== 'string') return bad(ERR.BAD_MESSAGE, 'mensagem não é texto');
    if (byteLength(raw) > LIMITS.maxMessageBytes) return bad(ERR.TOO_LARGE, 'mensagem grande demais');
    let m;
    try { m = JSON.parse(raw); } catch { return bad(ERR.BAD_MESSAGE, 'JSON inválido'); }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return bad(ERR.BAD_MESSAGE, 'objeto esperado');
    if (m.v !== PROTOCOL_VERSION) return bad(ERR.BAD_VERSION, `versão ${PROTOCOL_VERSION} esperada`);
    if (typeof m.t !== 'string' || !C2S.includes(m.t)) return bad(ERR.BAD_MESSAGE, 'tipo desconhecido');
    if (m.id !== undefined && !isStr(m.id, 32)) return bad(ERR.BAD_MESSAGE, 'id inválido');
    const e = CHECK[m.t](m);
    if (e) return bad(ERR.BAD_MESSAGE, e);
    if (m.t === 'hello' && m.name !== undefined) m.name = cleanName(m.name);
    return { ok: true, msg: m };
  }

  function serverMessage(t, payload = {}, ref) {
    if (!S2C.includes(t)) throw new Error('tipo S2C desconhecido: ' + t);
    const m = { v: PROTOCOL_VERSION, t, ...payload };
    if (ref !== undefined) m.ref = ref;
    return JSON.stringify(m);
  }
  function clientMessage(t, payload = {}, id) {
    if (!C2S.includes(t)) throw new Error('tipo C2S desconhecido: ' + t);
    const m = { v: PROTOCOL_VERSION, t, ...payload };
    if (id !== undefined) m.id = id;
    return JSON.stringify(m);
  }

  return { PROTOCOL_VERSION, LIMITS, ERR, C2S, S2C, parseClientMessage, serverMessage,
    clientMessage, cleanName, validName, validClock };

});
