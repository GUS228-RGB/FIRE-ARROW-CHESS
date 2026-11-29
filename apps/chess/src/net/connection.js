'use strict';
/**
 * Conexão do MARIA OPEN CHESS com o MARIA OPEN SERVER, usando o protocolo compartilhado v1.
 * - identifica com nome e rating (ou retoma com o token guardado);
 * - reconecta sozinha com espera crescente e retoma a partida aberta;
 * - envia lances somente se forem legais na visão do servidor e não houver um lance pendente;
 * - o servidor é a autoridade: o cliente nunca aceita um estado mais antigo que o atual.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../../../../packages/shared/protocol'), require('../core/game-view').GameView, require('../core/storage'));
  } else {
    root.MariaConnection = factory(root.MariaProtocol, root.MariaGameView.GameView, root.MariaStorage);
  }
})(typeof self !== 'undefined' ? self : this, function (P, GameView, S) {
  const IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node);
  const REQUEST_TIMEOUT_MS = 5000;

  class ChessConnection {
    /**
     * @param {object} o
     * @param {string} o.url        ws:// ou wss:// do servidor (ex.: ws://192.168.0.10:8787/ws)
     * @param {object} o.store      MemoryStorage ou WebStorage
     * @param {object} [o.headers]  cabeçalhos extras (cookie do relay), só em Node
     * @param {object} [o.reconnect] {minMs, maxMs}
     * @param {Function} [o.WS]     classe WebSocket (padrão: a global)
     */
    constructor({ url, store, headers = null, reconnect = { minMs: 500, maxMs: 8000 }, WS = globalThis.WebSocket }) {
      this.url = url;
      this.serverKey = new URL(url.replace(/^ws/, 'http')).host;
      this.store = store;
      this.headers = headers;
      this.reconnect = reconnect;
      this.WS = WS;
      this.ws = null;
      this.status = 'idle';
      this.player = null;
      this.gameId = null;
      this.view = new GameView();
      this.pending = new Map();
      this.handlers = {};
      this.userClosed = false;
      this.attempt = 0;
      this.timer = null;
      this.movePending = false;
      this.counter = 0;
    }

    on(evt, fn) { (this.handlers[evt] ||= []).push(fn); return this; }
    emit(evt, data) { for (const fn of this.handlers[evt] || []) { try { fn(data); } catch (e) { /* ouvinte da interface não derruba a conexão */ } } }

    _setStatus(s) { this.status = s; this.emit('status', s); }

    /** Abre o socket. Resolve quando a conexão estiver aberta (a identificação vem depois). */
    connect() {
      this.userClosed = false;
      return new Promise((resolve, reject) => {
        this._setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
        let ws;
        try {
          ws = IS_NODE && this.headers ? new this.WS(this.url, { headers: this.headers }) : new this.WS(this.url);
        } catch (e) { reject(e); return; }
        this.ws = ws;
        let opened = false;
        ws.onopen = () => {
          opened = true;
          this.attempt = 0;
          this._setStatus('connected');
          this._identify();
          resolve();
        };
        ws.onmessage = (ev) => this._onMessage(ev.data);
        ws.onerror = () => { if (!opened) reject(new Error('não foi possível conectar')); };
        ws.onclose = () => {
          this.ws = null;
          this.identified = false;
          this.movePending = false;
          for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(new Error('offline')); }
          this.pending.clear();
          if (!opened) { if (!this.userClosed) this._scheduleReconnect(); reject(new Error('não foi possível conectar')); return; }
          if (!this.userClosed) this._scheduleReconnect();
          else this._setStatus('offline');
        };
      });
    }

    _scheduleReconnect() {
      this._setStatus('reconnecting');
      const delay = Math.min(this.reconnect.maxMs, this.reconnect.minMs * 2 ** Math.min(this.attempt, 10));
      this.attempt++;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.timer = null; if (!this.userClosed) this.connect().catch(() => { /* tenta de novo pelo onclose */ }); }, delay);
      if (this.timer && this.timer.unref && IS_NODE) this.timer.unref();
    }

    /** Após abrir: retoma a identidade guardada e a partida que estava aberta. */
    _identify() {
      const token = S.tokenOf(this.store, this.serverKey);
      if (!token) { this._setStatus('connected'); return; }
      this._send({ v: 1, t: 'hello', token, id: this._nextId() })
        .then(() => { if (this.gameId != null) return this.openGame(this.gameId); })
        .catch(() => { S.forgetToken(this.store, this.serverKey); this._setStatus('connected'); });
    }

    _nextId() { this.counter++; return 'c' + this.counter; }

    _send(msg) {
      if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error('offline'));
      const id = msg.id || this._nextId();
      msg.id = id;
      const text = JSON.stringify(msg);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('tempo esgotado')); }, REQUEST_TIMEOUT_MS);
        this.pending.set(id, { resolve, reject, timer });
        try { this.ws.send(text); } catch (e) { clearTimeout(timer); this.pending.delete(id); reject(e); }
      });
    }

    _onMessage(text) {
      let msg;
      try { msg = JSON.parse(text); } catch (_) { return; }
      if (!msg || msg.v !== P.PROTOCOL_VERSION || !P.S2C.includes(msg.t)) return; // mensagens legadas são ignoradas
      const waiter = msg.ref !== undefined ? this.pending.get(msg.ref) : null;
      if (waiter) {
        clearTimeout(waiter.timer);
        this.pending.delete(msg.ref);
        if (msg.t === 'error') waiter.reject(Object.assign(new Error(msg.message), { code: msg.code, game: msg.game }));
        else waiter.resolve(msg);
      }
      switch (msg.t) {
        case 'welcome':
          this.player = msg.player;
          this.identified = true;
          if (msg.token) S.saveToken(this.store, this.serverKey, msg.token);
          this._setStatus('identified');
          this.emit('identified', msg.player);
          break;
        case 'game.state':
          this.movePending = false;
          if (this.view.apply(msg.snapshot)) this.emit('state', this.view);
          break;
        case 'error':
          if (msg.game != null || msg.code === P.ERR.STALE_SEQ) this.movePending = false;
          if (!waiter) this.emit('error', msg);
          break;
        case 'tournament.state': this.emit('tournament', msg.tournament); break;
        case 'pairings': this.emit('pairings', msg); break;
        case 'player.state': this.emit('player', msg); break;
        default: break;
      }
    }

    /** Espera a identificação (welcome) por até ms; rejeita se não acontecer a tempo. */
    waitIdentified(ms = 2000) {
      if (this.identified) return Promise.resolve(this.player);
      return new Promise((resolve, reject) => {
        const done = (fn, v) => { clearTimeout(t); this.handlers.identified = (this.handlers.identified || []).filter((f) => f !== onId); fn(v); };
        const onId = (p) => done(resolve, p);
        const t = setTimeout(() => done(reject, new Error('não identificado a tempo')), ms);
        this.on('identified', onId);
      });
    }

    // ------------------------------------------------------------------ ações

    /** Entra no torneio com nome e rating (sem cadastro). Guarda o token para a próxima conexão. */
    register({ name, rating, access } = {}) {
      const cleanName = P.cleanName(name || '');
      if (!P.validName(cleanName)) return Promise.reject(new Error('Informe um nome válido (até 24 caracteres, sem < >).'));
      if (!Number.isInteger(rating) || rating < P.LIMITS.ratingMin || rating > P.LIMITS.ratingMax) return Promise.reject(new Error('Rating inválido (0 a 4000).'));
      const payload = { name: cleanName, rating };
      if (access) payload.access = String(access).trim();
      S.saveProfile && S.saveProfile(this.store, cleanName, rating);
      return this._send({ v: 1, t: 'hello', ...payload, id: this._nextId() });
    }

    tournament() { return this._send({ v: 1, t: 'tournament.get', id: this._nextId() }); }
    pairings() { return this._send({ v: 1, t: 'tournament.pairings', id: this._nextId() }); }
    me() { return this._send({ v: 1, t: 'player.me', id: this._nextId() }); }

    /** Abre uma partida do torneio: recebe o estado completo (lances, relógios, vez). */
    openGame(gameId) {
      this.gameId = gameId;
      this.movePending = false;
      return this._send({ v: 1, t: 'game.join', game: gameId, id: this._nextId() });
    }

    /**
     * Envia um lance. Só sai se for legal segundo a visão atual do servidor, for a vez do participante
     * e não houver outro lance pendente. "seq" é o número de lances já aplicados: um reenvio nunca duplica.
     */
    move(from, to, promotion = null) {
      if (!this.view.snap) return Promise.reject(new Error('Nenhuma partida aberta.'));
      if (this.movePending) return Promise.reject(new Error('Aguardando confirmação do lance anterior.'));
      if (!this.view.myTurn) return Promise.reject(new Error('Não é a sua vez.'));
      const promo = promotion ? String(promotion).toLowerCase() : null;
      // Lance de promoção exige a peça escolhida (igual à da lista legal); lance comum não aceita peça.
      const ok = this.view.legal.some((m) => m.from === from && m.to === to &&
        (m.promotion ? String(m.promotion).toLowerCase() === promo : !promo));
      if (!ok) return Promise.reject(new Error('Lance não permitido nesta posição.'));
      this.movePending = true;
      const msg = { v: 1, t: 'game.move', game: this.gameId, from, to, seq: this.view.seq, id: this._nextId() };
      if (promo) msg.promo = promo;
      return this._send(msg).catch((e) => { this.movePending = false; throw e; });
    }

    resign() { return this._send({ v: 1, t: 'game.resign', game: this.gameId, id: this._nextId() }); }
    offerDraw() { return this._send({ v: 1, t: 'game.draw.offer', game: this.gameId, id: this._nextId() }); }
    respondDraw(accept) { return this._send({ v: 1, t: accept ? 'game.draw.accept' : 'game.draw.decline', game: this.gameId, id: this._nextId() }); }

    close() {
      this.userClosed = true;
      clearTimeout(this.timer);
      this.timer = null;
      if (this.ws) this.ws.close();
      else this._setStatus('offline');
    }
  }

  return { ChessConnection };
});
