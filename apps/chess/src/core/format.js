'use strict';
/** Formatação pura para a interface do MARIA OPEN CHESS (sem dependências). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaFormat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PIECES = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const RESULTS = { '1-0': 'Brancas venceram', '0-1': 'Pretas venceram', '1/2-1/2': 'Empate', '*': 'Em andamento' };
  // Motivos de término exatamente como o servidor os envia (apps/server/src/chess/game.js).
  const REASONS = {
    checkmate: 'por xeque-mate', stalemate: 'por afogamento', repetition: 'por repetição tripla',
    'fifty-move': 'pela regra dos 50 lances', insufficient: 'por material insuficiente',
    resign: 'por desistência', timeout: 'por tempo', agreement: 'por acordo', abandon: 'por abandono',
  };


  /** 75000 ms -> "1:15"; abaixo de 10 s mostra décimos ("9.4"). */
  function clockText(ms) {
    const total = Math.max(0, Math.floor(ms));
    if (total < 10000) return (total / 1000).toFixed(1);
    const s = Math.floor(total / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function resultText(result, reason) {
    const r = RESULTS[result] || result || '';
    if (!result || result === '*') return r;
    const why = REASONS[reason] || (reason ? reason : '');
    return why ? `${r} ${why}` : r;
  }

  /** Lista de lances SAN em pares: [{n:1, white:'e4', black:'e5'}, ...] */
  function historyRows(moves) {
    const rows = [];
    for (let i = 0; i < (moves || []).length; i += 2) {
      rows.push({ n: i / 2 + 1, white: moves[i] || '', black: moves[i + 1] || '' });
    }
    return rows;
  }

  /** Grade 8x8 do tabuleiro a partir do mapa {"e4":"P"}; flipped inverte para as pretas. */
  function boardGrid(boardMap, flipped = false) {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      const row = [];
      for (let f = 0; f < 8; f++) {
        const file = flipped ? 7 - f : f;
        const rank = flipped ? r + 1 : 8 - r;
        const sq = String.fromCharCode(97 + file) + rank;
        const piece = (boardMap && boardMap[sq]) || null;
        row.push({ sq, piece, glyph: piece ? PIECES[piece] : '', light: (file + rank) % 2 === 1 });
      }
      rows.push(row);
    }
    return rows;
  }

  /** Destinos legais a partir de uma casa, usando a lista do servidor (snapshot.legal). */
  function targetsFrom(legal, from) {
    return (legal || []).filter((m) => m.from === from).map((m) => ({ to: m.to, promotion: m.promotion || null }));
  }

  const isPromotion = (legal, from, to) => (legal || []).some((m) => m.from === from && m.to === to && m.promotion);

  return { PIECES, clockText, resultText, historyRows, boardGrid, targetsFrom, isPromotion };
});
