/* MARIA OPEN CHESS — interface. Toda informação vinda da rede entra como texto (sem innerHTML). */
(function () {
  'use strict';
  const F = MariaFormat, S = MariaStorage, A = MariaAddress, R = MariaRelay, DC = MariaDiscoveryClient;
  const store = new S.WebStorage(window.localStorage);
  const app = document.getElementById('app');
  const connEl = document.getElementById('conn');
  let conn = null, serverLabel = '', tickTimer = null, selected = null, targets = [];

  function h(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of [].concat(kids)) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(String(k)));
    return n;
  }
  const show = (...nodes) => { app.replaceChildren(...nodes); };
  const flash = (msg, bad = true) => { const p = document.getElementById('msg'); if (p) { p.textContent = msg; p.className = bad ? 'msg bad' : 'msg ok'; } };

  const LABEL = { idle: 'desconectado', connecting: 'conectando…', connected: 'conectado', identified: 'identificado', reconnecting: 'reconectando…', offline: 'desconectado' };
  function setStatus(st) { connEl.textContent = (LABEL[st] || st) + (serverLabel ? ' · ' + serverLabel : ''); connEl.dataset.state = st; }

  // ------------------------------------------------------------ entrada
  async function findServers() {
    flash('Procurando servidores na rede…', false);
    try {
      const list = await DC.findServers({ shellBase: '' });
      const box = document.getElementById('found');
      box.replaceChildren(...(list.length ? list : []).map((s) => h('button', { class: 'server', onclick: () => joinServer(s.address, s.httpPort) }, [h('strong', {}, s.name || 'Torneio'), ' ', h('span', { class: 'muted' }, `${s.address}:${s.httpPort}`)])));
      flash(list.length ? 'Escolha um servidor.' : 'Nenhum servidor encontrado. Use o IP manual ou o link do relay.', !list.length);
    } catch (e) { flash(e.message); }
  }

  function readProfile() {
    const name = document.getElementById('name').value;
    const rating = Number(document.getElementById('rating').value);
    return { name, rating, access: (document.getElementById('access') || {}).value || '' };
  }

  async function connectWith(factory) {
    if (conn) conn.close();
    let target;
    try { target = await factory(); } catch (e) { return flash(e.message); }
    conn = new MariaConnection.ChessConnection({ url: target.wsUrl, store, headers: target.headers || null, reconnect: { minMs: 800, maxMs: 8000 } });
    serverLabel = target.label;
    conn.on('status', setStatus);
    conn.on('state', () => renderGame());
    conn.on('error', (e) => flash(e.message));
    const hadToken = !!S.tokenOf(store, conn.serverKey);
    try { await conn.connect(); } catch (e) { conn.close(); conn = null; return flash(e.message); }
    if (hadToken && !conn.identified) {
      // Retoma a identidade guardada; se o servidor recusar, descarta o token e pede nome e rating de novo.
      try { await conn.waitIdentified(2500); } catch (_) { S.forgetToken(store, conn.serverKey); }
    }
    if (!conn.identified) {
      const info = readProfile();
      try { await conn.register({ name: info.name, rating: info.rating, access: info.access }); }
      catch (e) { conn.close(); conn = null; return flash(e.message); }
    }
    showTournament();
  }

  function joinServer(address, port) {
    return connectWith(async () => {
      const a = A.parseServerAddress(`${address}:${port}`);
      return { wsUrl: a.wsUrl, headers: null, label: `${a.host}:${a.port}` };
    });
  }

  function joinManual() {
    return connectWith(async () => {
      const a = A.parseServerAddress(document.getElementById('ip').value);
      return { wsUrl: a.wsUrl, headers: null, label: `${a.host}:${a.port}` };
    });
  }

  function joinRelay() {
    return connectWith(async () => {
      const link = document.getElementById('relay').value;
      const r = await R.openRelaySession(link, fetch, false);
      return { wsUrl: r.wsUrl, headers: null, label: 'relay' };
    });
  }

  let current = 'entrada';
  function showEntry() {
    current = 'entrada';
    clearInterval(tickTimer); tickTimer = null;
    const prof = S.profileOf(store) || {};
    const field = (id, label, attrs) => h('label', {}, [label, h('input', { id, ...attrs })]);
    show(
      h('section', { class: 'card' }, [
        h('h2', {}, 'Entrar em um torneio'),
        h('p', { class: 'muted' }, 'Informe seu nome e rating. Não há cadastro nem senha.'),
        field('name', 'Nome', { value: prof.name || '', maxlength: 24, autocomplete: 'off' }),
        field('rating', 'Rating', { type: 'number', min: 0, max: 4000, value: prof.rating ?? 1200 }),
        field('access', 'Código de acesso (se o torneio for privado)', { autocomplete: 'off' }),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Servidores na rede local'),
        h('button', { class: 'primary', onclick: findServers }, 'Procurar na rede'),
        h('div', { id: 'found', class: 'list' }),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Conexão manual por IP'),
        field('ip', 'Endereço do servidor', { placeholder: '192.168.0.10:8787', autocomplete: 'off' }),
        h('button', { onclick: joinManual }, 'Conectar por IP'),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Pela internet (relay)'),
        field('relay', 'Link do torneio', { placeholder: 'https://relay.exemplo/j/CODIGO/', autocomplete: 'off' }),
        h('button', { onclick: joinRelay }, 'Conectar pelo relay'),
      ]),
      h('p', { id: 'msg', class: 'msg' })
    );
  }

  // ------------------------------------------------------------ torneio
  function showTournament() { current = 'torneio'; clearInterval(tickTimer); tickTimer = null; renderTournament(); }
  async function renderTournament() {
    let t = null, pr = null, me = null;
    try { [t, pr] = await Promise.all([conn.tournament(), conn.pairings()]); }
    catch (e) { return flash(e.message); }
    try { me = await conn.me(); } catch (_) { me = null; }
    const mine = me ? (me.games || []) : [];
    show(
      h('section', { class: 'card' }, [
        h('h2', {}, t.tournament.name),
        h('p', { class: 'muted' }, `${t.tournament.modality} · ${t.tournament.system} · ${t.tournament.status || ''}`),
        me
          ? h('p', {}, `Você: ${me.player.name} (${me.player.rating})${me.standing ? ` · ${me.standing.points} pts · ${me.standing.position}º` : ''}`)
          : h('p', { class: 'muted' }, 'Você está como espectador. Entre com nome e rating para participar.'),
        h('button', { onclick: () => leaveTournamentView() }, 'Atualizar'),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Minhas partidas'),
        ...(mine.length ? mine.map((g) => gameRow(g)) : [h('p', { class: 'muted' }, me ? 'Nenhuma partida sua ainda.' : '—')]),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Confrontos'),
        ...((pr.rounds || []).map((r) => h('div', { class: 'round' }, [
          h('strong', {}, `Rodada ${r.number} · ${r.status}`),
          ...pr.games.filter((g) => g.round === r.number).map((g) => h('div', { class: 'pair' }, [
            `${g.white ? g.white.name : 'folga'} × ${g.black ? g.black.name : 'folga'}`,
            ' ', h('span', { class: 'muted' }, g.state === 'finished' ? F.resultText(g.result) : g.state),
          ])),
        ]))),
      ]),
      h('button', { class: 'ghost', onclick: () => { conn.close(); conn = null; showEntry(); } }, 'Sair do servidor'),
      h('p', { id: 'msg', class: 'msg' })
    );
  }
  function gameRow(g) {
    const opp = g.white && g.black ? (me_name() === g.white.name ? g.black : g.white) : null;
    return h('div', { class: 'pair' }, [
      h('span', {}, `Rodada ${g.round}: vs ${opp ? opp.name : '—'} `),
      h('span', { class: 'muted' }, g.state),
      h('button', { onclick: () => openGame(g.id) }, 'Abrir'),
    ]);
  }
  function me_name() { return conn && conn.player ? conn.player.name : ''; }

  async function openGame(id) {
    try { await conn.openGame(id); } catch (e) { return flash(e.message); }
    current = 'partida';
    selected = null; targets = [];
    renderGame();
    clearInterval(tickTimer);
    tickTimer = setInterval(updateClocks, 250);
  }

  // ------------------------------------------------------------ partida
  function renderGame() {
    if (current !== 'partida' || !conn || !conn.view.snap) return;
    const v = conn.view, s = v.snap;
    const flipped = s.you === 'b';
    const grid = F.boardGrid(s.board, flipped);
    const boardEl = h('div', { class: 'board' + (flipped ? ' flip' : '') }, grid.flatMap((row) => row.map((c) => {
      const isTarget = targets.some((t) => t.to === c.sq);
      return h('button', {
        class: ['sq', c.light ? 'light' : 'dark', selected === c.sq ? 'sel' : '', isTarget ? 'target' : ''].join(' '),
        disabled: !s.you,
        onclick: () => onSquare(c.sq),
        title: c.sq,
      }, c.glyph || (isTarget ? '•' : ''));
    })));
    const rows = F.historyRows(v.history());
    const status = v.finished ? F.resultText(s.result, s.reason) : s.paused ? 'Pausada pelo anfitrião' : (v.myTurn ? 'Sua vez' : (s.you ? 'Vez do adversário' : 'Espectador'));
    show(
      h('section', { class: 'card game' }, [
        h('div', { class: 'players' }, [
          h('div', { class: 'pl' }, [h('strong', {}, s.black ? s.black.name : '—'), h('span', { id: 'clk-b', class: 'clock' }, '')]),
          h('div', { class: 'pl' }, [h('strong', {}, s.white ? s.white.name : '—'), h('span', { id: 'clk-w', class: 'clock' }, '')]),
        ]),
        boardEl,
        h('p', { id: 'status', class: 'status' }, status),
        h('p', { id: 'msg', class: 'msg' }),
        h('div', { class: 'actions' }, [
          h('button', { onclick: () => conn.resign().catch((e) => flash(e.message)), disabled: v.finished || !s.you }, 'Desistir'),
          h('button', { onclick: () => conn.offerDraw().catch((e) => flash(e.message)), disabled: v.finished || !s.you }, 'Propor empate'),
          h('button', { onclick: () => conn.respondDraw(true).catch((e) => flash(e.message)), disabled: !s.drawOffer || s.drawOffer === s.you }, 'Aceitar empate'),
          h('button', { onclick: () => showTournament(), class: 'ghost' }, 'Voltar'),
        ]),
      ]),
      h('section', { class: 'card' }, [
        h('h3', {}, 'Histórico'),
        h('div', { class: 'history' }, rows.map((r) => h('div', {}, `${r.n}. ${r.white}  ${r.black}`))),
      ])
    );
    updateClocks();
  }

  function updateClocks() {
    if (current !== 'partida' || !conn || !conn.view.snap) return;
    const c = conn.view.clocks();
    const w = document.getElementById('clk-w'), b = document.getElementById('clk-b');
    if (w) w.textContent = F.clockText(c.w);
    if (b) b.textContent = F.clockText(c.b);
  }

  /** Clique no tabuleiro: seleciona a peça e depois o destino (somente lances legais). */
  function onSquare(sq) {
    const v = conn.view;
    if (!v.myTurn) return;
    if (selected && targets.some((t) => t.to === sq)) {
      const tgt = targets.find((t) => t.to === sq);
      let promo = null;
      if (tgt.promotion || F.isPromotion(v.legal, selected, sq)) {
        const choice = (window.prompt('Promover para: q (dama), r (torre), b (bispo) ou n (cavalo)', 'q') || 'q').toLowerCase();
        promo = ['q', 'r', 'b', 'n'].includes(choice) ? choice : 'q';
      }
      const from = selected;
      selected = null; targets = [];
      conn.move(from, sq, promo).then(() => renderGame()).catch((e) => { flash(e.message); renderGame(); });
      return;
    }
    const piece = v.snap.board[sq];
    if (piece && ((piece === piece.toUpperCase()) === (v.snap.you === 'w'))) {
      selected = sq;
      targets = F.targetsFrom(v.legal, sq);
    } else { selected = null; targets = []; }
    renderGame();
  }

  // ------------------------------------------------------------ início
  showEntry();
  window.__maria = { get conn() { return conn; } };
})();
