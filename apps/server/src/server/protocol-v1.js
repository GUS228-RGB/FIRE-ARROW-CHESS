'use strict';
/**
 * Handler do protocolo compartilhado v1 (packages/shared/protocol.js) no WebSocket do servidor.
 * Valida cada mensagem e a traduz para as operações já existentes do servidor (watch, move, resign...),
 * sem duplicar regras: o motor e o relógio continuam em core/online.js.
 * Clientes legados (sem campo "v") continuam funcionando pelo caminho antigo.
 */
const P = require(require('node:path').join(require('../shared-path'), 'protocol'));
const { OnlineError } = require('../core/online');
const { TournamentError } = require('../core/tournament');

const send = (ws, t, payload = {}, ref) => ws.send({ v: P.PROTOCOL_VERSION, t, ...payload, ...(ref !== undefined ? { ref } : {}) });

const publicPlayer = (p) => ({ id: p.id, number: p.number, name: p.name, rating: p.elo ?? p.rating ?? 0, photo: p.photo ?? null });

/** Visão pública de um confronto: nomes e ratings, nunca tokens nem códigos de acesso. */
function publicGames(srv, filter = () => true) {
  const byId = new Map(srv.svc.players().map((p) => [p.id, p]));
  const side = (id) => { const p = id != null ? byId.get(id) : null; return p ? { id: p.id, name: p.name, rating: p.elo ?? 0 } : null; };
  return srv.svc.games().filter(filter).map((g) => ({
    id: g.id, round: g.round, kind: g.kind, state: g.state, result: g.result ?? null,
    white: side(g.white_id), black: side(g.black_id), bye: g.black_id == null,
  }));
}

function sendState(srv, ws, gameId, ref) {
  const snapshot = srv.online.snapshot(gameId, ws.data.player ? ws.data.player.id : null);
  send(ws, 'game.state', { snapshot }, ref);
}

function requirePlayer(ws) {
  if (!ws.data.player) throw new OnlineError('unauthorized', 'Entre no torneio para jogar.');
  return ws.data.player;
}

function dispatch(srv, ws, m) {
  switch (m.t) {
    case 'ping':
      return send(ws, 'pong', { n: m.n ?? null }, m.id);

    case 'hello': {
      if (m.token !== undefined) {
        // Retomada: só o token secreto emitido na inscrição identifica o participante.
        const p = srv.svc.authPlayer(m.token);
        if (!p || p.status !== 'active') {
          // Tentativas de token inválido por endereço são limitadas (impede adivinhar tokens por força bruta).
          if (!srv._rateLimit(srv.tokenAttempts, ws.data_ip || '?', 30, 60000)) {
            return send(ws, 'error', { code: P.ERR.RATE_LIMIT, message: 'Muitas tentativas. Aguarde um minuto.' }, m.id);
          }
          return send(ws, 'error', { code: P.ERR.BAD_SESSION, message: 'Sessão inválida.' }, m.id);
        }
        if (!ws.data.player || ws.data.player.id !== p.id) srv._presenceUp(p.id);
        ws.data.player = p;
        srv._queue('presence');
        return send(ws, 'welcome', { player: publicPlayer(p), resumed: true, serverTime: Date.now() }, m.id);
      }
      // Inscrição: nome + rating. Cada conexão só pode se inscrever uma vez.
      if (ws.data.player) return send(ws, 'error', { code: P.ERR.FORBIDDEN, message: 'Esta conexão já está identificada.' }, m.id);
      if (!srv.svc.checkAccess(m.access)) return send(ws, 'error', { code: P.ERR.FORBIDDEN, message: 'Este torneio é privado: informe o código de acesso.' }, m.id);
      // Mesmo limite de inscrições por endereço que a inscrição por HTTP (/api/join).
      if (!srv._rateLimit(srv.joinAttempts, ws.data_ip || '?', 20, 60000)) {
        return send(ws, 'error', { code: P.ERR.RATE_LIMIT, message: 'Muitas inscrições deste endereço. Aguarde um minuto.' }, m.id);
      }
      const r = srv.svc.addPlayer(m.name, m.rating, { actor: 'participante' });
      ws.data.player = r.player;
      srv._presenceUp(r.player.id);
      srv._queue('presence');
      return send(ws, 'welcome', { player: publicPlayer(r.player), token: r.token, resumed: false, serverTime: Date.now() }, m.id);
    }

    case 'tournament.get':
      return send(ws, 'tournament.state', { tournament: srv.svc.publicInfo() }, m.id);

    case 'tournament.pairings': {
      const rounds = srv.svc.rounds().map((r) => ({ number: r.number, status: r.status }));
      return send(ws, 'pairings', { rounds, games: publicGames(srv) }, m.id);
    }

    case 'player.me': {
      const p = requirePlayer(ws);
      const st = srv.svc.standings().find((r) => r.id === p.id) || null;
      const mine = publicGames(srv, (g) => g.white_id === p.id || g.black_id === p.id);
      const current = srv.online.currentGameFor(p.id);
      return send(ws, 'player.state', {
        player: publicPlayer(p), currentGame: current, games: mine,
        standing: st ? { points: st.points, position: srv.svc.standings().findIndex((r) => r.id === p.id) + 1 } : null,
      }, m.id);
    }

    case 'game.join':
      // Mesma regra do "watch" legado: entra como jogador (se identificado) ou como espectador.
      srv._wsMessage(ws, { type: 'watch', game: m.game });
      return sendState(srv, ws, m.game, m.id);

    case 'game.sync':
      srv.online.snapshot(m.game, ws.data.player ? ws.data.player.id : null); // valida a partida
      return sendState(srv, ws, m.game, m.id);

    case 'game.move': {
      const p = requirePlayer(ws);
      // Controle de duplicidade: "seq" é o número de lances já aplicados. Um reenvio (mesmo seq)
      // ou um lance fora de ordem é recusado sem alterar o tabuleiro; o cliente recebe o estado atual.
      const current = srv.online.snapshot(m.game, p.id).moves.length;
      if (m.seq !== current) {
        send(ws, 'error', { code: P.ERR.STALE_SEQ, message: `Lance já registrado ou fora de ordem (seq ${m.seq}, atual ${current}).`, game: m.game }, m.id);
        return sendState(srv, ws, m.game, m.id);
      }
      srv._wsMessage(ws, { type: 'move', game: m.game, move: { from: m.from, to: m.to, promotion: m.promo } });
      return sendState(srv, ws, m.game, m.id);
    }

    case 'game.resign':
      srv._wsMessage(ws, { type: 'resign', game: m.game });
      return sendState(srv, ws, m.game, m.id);

    case 'game.draw.offer':
      srv._wsMessage(ws, { type: 'draw_offer', game: m.game });
      return sendState(srv, ws, m.game, m.id);

    case 'game.draw.accept':
    case 'game.draw.decline':
      srv._wsMessage(ws, { type: 'draw_response', game: m.game, accept: m.t === 'game.draw.accept' });
      return sendState(srv, ws, m.game, m.id);

    default:
      throw new OnlineError('unknown', 'Mensagem desconhecida.');
  }
}

/** Ponto de entrada: recebe o texto bruto de um cliente v1. */
/** Referência (id) de uma mensagem mesmo quando ela é inválida, para o cliente associar o erro. */
function refOf(text) {
  if (typeof text !== 'string' || text.length > 64 * 1024) return undefined;
  try { const m = JSON.parse(text); return m && typeof m.id === 'string' && m.id.length <= 32 ? m.id : undefined; } catch (_) { return undefined; }
}

/**
 * Limite de frequência por conexão: até RATE_MAX mensagens por janela de 1 s. Acima disso a mensagem
 * é recusada; acima de RATE_CLOSE, a conexão é encerrada (protege o servidor de um cliente descontrolado).
 */
const RATE_MAX = 50, RATE_CLOSE = 200, IP_RATE_CLOSE = 400;
function overRate(ws, srv) {
  const now = Date.now();
  const r = ws.data.rate && now - ws.data.rate.t0 < 1000 ? ws.data.rate : (ws.data.rate = { t0: now, n: 0 });
  r.n++;
  // Limite agregado por endereço: abrir várias conexões não multiplica o limite por conexão.
  if (srv && ws.data_ip) {
    if (!srv.ipMsgs) srv.ipMsgs = new Map();
    let a = srv.ipMsgs.get(ws.data_ip);
    if (!a || now - a.t0 >= 1000) { a = { t0: now, n: 0 }; srv.ipMsgs.set(ws.data_ip, a); if (srv.ipMsgs.size > 5000) srv.ipMsgs.clear(); }
    a.n++;
    if (a.n > IP_RATE_CLOSE) return 'close';
  }
  return r.n > RATE_MAX ? (r.n > RATE_CLOSE ? 'close' : 'limit') : null;
}

function handle(srv, ws, text) {
  const over = overRate(ws, srv);
  if (over === 'close') { ws.close(1008, 'muitas mensagens'); return; }
  if (over === 'limit') { send(ws, 'error', { code: P.ERR.RATE_LIMIT, message: 'Muitas mensagens. Aguarde um instante.' }, refOf(text)); return; }
  const r = P.parseClientMessage(text);
  if (!r.ok) return send(ws, 'error', { code: r.code, message: r.message }, refOf(text));
  ws.data.proto = 1;
  const m = r.msg;
  try {
    dispatch(srv, ws, m);
  } catch (e) {
    const known = e instanceof OnlineError || e instanceof TournamentError;
    if (!known) srv.log('erro', 'ws v1: ' + (e.stack || e.message));
    send(ws, 'error', { code: known ? e.code : P.ERR.INTERNAL, message: known ? e.message : 'Erro interno.', game: m.game }, m.id);
  }
}

module.exports = { handle, publicPlayer, overRate, RATE_MAX, RATE_CLOSE };
