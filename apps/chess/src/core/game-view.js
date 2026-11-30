'use strict';
/**
 * Estado local de uma partida: aplica snapshots do servidor, ignora os antigos e estima o relógio
 * entre atualizações. O servidor continua sendo a autoridade: o estimado é só para exibição.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaGameView = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  class GameView {
    constructor() { this.snap = null; this.receivedAt = 0; }

    /** Aceita um snapshot se não for mais antigo que o atual (evita voltar no tempo). */
    apply(snapshot, localNow = Date.now()) {
      if (!snapshot || typeof snapshot !== 'object') return false;
      if (this.snap && snapshot.moves.length < this.snap.moves.length) return false;
      if (this.snap && snapshot.moves.length === this.snap.moves.length && snapshot.serverTime < this.snap.serverTime) return false;
      this.snap = snapshot;
      this.receivedAt = localNow;
      return true;
    }

    get seq() { return this.snap ? this.snap.moves.length : 0; }
    get legal() { return this.snap && this.snap.legal ? this.snap.legal : []; }
    get finished() { return !!(this.snap && (this.snap.state === 'finished' || this.snap.result)); }
    get myTurn() { return !!(this.snap && this.snap.you && this.snap.you === this.snap.turn && !this.finished && this.snap.state === 'playing' && !this.snap.paused); }

    /** Relógios estimados: só o relógio de quem está jogando desce, a partir do último snapshot. */
    clocks(localNow = Date.now()) {
      if (!this.snap) return null;
      const out = { w: this.snap.whiteMs, b: this.snap.blackMs };
      if (this.snap.state === 'playing' && !this.finished && !this.snap.paused) {
        const elapsed = Math.max(0, localNow - this.receivedAt);
        out[this.snap.turn] = Math.max(0, out[this.snap.turn] - elapsed);
      }
      return out;
    }

    history() { return this.snap ? this.snap.moves.slice() : []; }
  }

  return { GameView };
});
