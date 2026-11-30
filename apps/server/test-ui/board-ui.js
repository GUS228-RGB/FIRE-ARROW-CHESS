'use strict';
// Teste de interface do tabuleiro (premove, setas, animação) em Chromium real.
// Uso: npm i -g playwright (uma vez) e   node test-ui/board-ui.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..', 'web');
const sprite = (/<svg[^>]*>.*?<\/svg>/s.exec(fs.readFileSync(path.join(W, 'index.html'), 'utf8')) || [''])[0];
const HARNESS = '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css"></head><body style="width:480px">\n<div id="sp"></div><div id="host"></div>\n<script type="module">\nimport { createBoard, fenToMap } from \'/js/board.js\';\nconst log = (window.__log = []);\nconst b = createBoard({ onMove: (m) => log.push(m), onNotice: (t) => log.push({ notice: t }) });\ndocument.getElementById(\'host\').append(b.el);\nwindow.b = b; window.fenToMap = fenToMap; window.ready = true;\n</script></body></html>\n'.replace('<div id="sp"></div>', sprite);
const srv = http.createServer((q, r) => {
  if (q.url === '/h') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(HARNESS); }
  const p = path.join(W, q.url.split('?')[0]);
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(d); });
}).listen(0, async () => {
  const port = srv.address().port; let fails = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA ') + m); if (!c) fails++; };
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 520, height: 700 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`http://127.0.0.1:${port}/h`); await pg.waitForFunction('window.ready');
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const legalW = [{ from: 'e2', to: 'e4' }, { from: 'e2', to: 'e3' }, { from: 'g1', to: 'f3' }];
  // vez do adversário (premove)
  await pg.evaluate((f) => window.b.update({ map: window.fenToMap(f), orientation: 'w', last: null, checkColor: null, legal: [], you: 'w', turn: 'b', playing: true }), START);
  await pg.click('[data-sq="e2"]'); await pg.click('[data-sq="e4"]');
  ok(await pg.locator('.sq.pre').count() === 2, 'premove marca origem e destino');
  ok((await pg.evaluate('window.__log.length')) === 0, 'premove não envia lance antes da hora');
  // chega a vez: executa
  await pg.evaluate((f) => window.b.update({ map: window.fenToMap(f), last: 'e7e5', legal: [{ from: 'e2', to: 'e4' }], turn: 'w' }), START);
  const log = await pg.evaluate('window.__log');
  ok(log.length === 1 && log[0].from === 'e2' && log[0].to === 'e4', 'premove é jogado quando chega a vez: ' + JSON.stringify(log));
  ok(await pg.locator('.sq.pre').count() === 0, 'marca do premove some depois de jogar');
  // premove impossível é descartado com aviso
  await pg.evaluate((f) => window.b.update({ map: window.fenToMap(f), last: 'e2e4', legal: [], turn: 'b' }), START);
  await pg.click('[data-sq="g1"]'); await pg.click('[data-sq="g5"]');
  await pg.evaluate((f) => window.b.update({ map: window.fenToMap(f), last: 'd7d5', legal: [{ from: 'e2', to: 'e4' }], turn: 'w' }), START);
  const log2 = await pg.evaluate('window.__log');
  ok(log2.length === 2 && log2[1].notice, 'premove ilegal é cancelado com aviso');
  // setas: botão direito
  await pg.evaluate(([f, l]) => window.b.update({ map: window.fenToMap(f), last: 'x', legal: l, turn: 'w' }), [START, legalW]);
  const box = async (sq) => (await pg.locator(`[data-sq="${sq}"]`).boundingBox());
  const c = async (sq) => { const b = await box(sq); return [b.x + b.width / 2, b.y + b.height / 2]; };
  let [x1, y1] = await c('g1'), [x2, y2] = await c('f3');
  await pg.mouse.move(x1, y1); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(x2, y2); await pg.mouse.up({ button: 'right' });
  ok(await pg.locator('.board svg.arrows line').count() === 1, 'botão direito arrastado desenha seta');
  [x1, y1] = await c('d2');
  await pg.mouse.move(x1, y1); await pg.mouse.down({ button: 'right' }); await pg.mouse.up({ button: 'right' });
  ok(await pg.locator('.sq.mark').count() === 1, 'botão direito numa casa marca a casa');
  ok((await pg.evaluate('window.__log.length')) === 2, 'setas não enviam lances');
  // clique esquerdo limpa
  await pg.click('[data-sq="a3"]');
  ok(await pg.locator('.board svg.arrows').count() === 0 && await pg.locator('.sq.mark').count() === 0, 'clique esquerdo limpa setas e marcas');
  // toque longo (celular)
  await pg.evaluate(() => {
    const el = document.querySelector('[data-sq="g1"]'), r = el.getBoundingClientRect();
    window.__t = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: window.__t.x, clientY: window.__t.y, button: 0 }));
  });
  await pg.waitForTimeout(600);
  const t2 = await c('f3');
  await pg.evaluate(([x, y]) => document.querySelector('[data-sq="f3"]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y })), t2);
  ok(await pg.locator('.board svg.arrows line').count() === 1, 'toque longo + arrastar desenha seta');
  await pg.evaluate(([x, y]) => document.querySelector('[data-sq="f3"]').click(), t2);
  ok(await pg.locator('.sq.sel').count() === 0, 'o clique logo após o toque longo é ignorado');
  // seta some quando há jogada nova
  await pg.evaluate((f) => window.b.update({ map: window.fenToMap(f), last: 'g1f3', legal: [], turn: 'b' }), START);
  ok(await pg.locator('.board svg.arrows').count() === 0, 'seta some depois de uma jogada');
  // animação: só a peça movida "cai"; selecionar não pisca as outras
  await pg.evaluate(([f, l]) => window.b.update({ map: window.fenToMap(f), last: 'e2e4', legal: l, turn: 'w' }), ['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', legalW]);
  ok(await pg.locator('.pc.drop').count() === 1, 'só 1 peça (a movida) anima ao chegar lance');
  await pg.waitForTimeout(450);
  await pg.click('[data-sq="g1"]');
  ok(await pg.locator('.pc.drop').count() === 0, 'tocar numa peça não faz as outras piscarem');
  ok(errs.length === 0, 'sem erros no console: ' + errs.join(' | '));
  await br.close(); srv.close(); process.exit(fails ? 1 : 0);
});
