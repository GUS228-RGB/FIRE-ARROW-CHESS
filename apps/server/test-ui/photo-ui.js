'use strict';
// Teste de interface da foto de perfil em Chromium real: entrar no torneio, enviar foto, ver o avatar.
// Uso: node test-ui/photo-ui.js   (precisa do playwright global: npm i -g playwright)
const { chromium } = require('playwright');
const { setup } = require('../test/helpers');

(async () => {
  const s = await setup({ players: [], start: false });
  let fails = 0;
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA ') + m); if (!c) fails++; };
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 420, height: 800 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  try {
    await pg.goto(s.url);
    await pg.getByRole('button', { name: 'PARTICIPAR' }).click();
    await pg.getByLabel('Nome de exibição').fill('Ana');
    await pg.getByRole('button', { name: 'Entrar no torneio' }).click();
    await pg.getByRole('button', { name: 'Adicionar foto' }).waitFor({ timeout: 8000 });
    ok(await pg.locator('.banner .avatar.ph').count() === 1, 'sem foto: mostra a inicial do nome');
    // imagem de teste 600x400 gerada no próprio navegador (PNG), para provar o redimensionamento
    const png = await pg.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 400;
      const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 600, 400); g.addColorStop(0, '#e33'); g.addColorStop(1, '#33e');
      x.fillStyle = g; x.fillRect(0, 0, 600, 400); x.fillStyle = '#fff'; x.fillRect(250, 150, 100, 100);
      return c.toDataURL('image/png').split(',')[1];
    });
    await pg.setInputFiles('input[type=file]', { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await pg.locator('.banner img.avatar').waitFor({ timeout: 8000 });
    ok(true, 'avatar com a foto aparece depois do envio');
    const info = await pg.evaluate(async () => { const im = document.querySelector('.banner img.avatar'); await im.decode(); return { w: im.naturalWidth, h: im.naturalHeight, src: im.getAttribute('src') }; });
    ok(info.w === 256 && info.h === 256, `a foto foi reduzida e cortada em quadrado 256x256 (veio ${info.w}x${info.h})`);
    const r = await fetch(s.url + info.src);
    const buf = Buffer.from(await r.arrayBuffer());
    ok(r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && buf.length < 60000 && buf[0] === 0xff && buf[1] === 0xd8, `servidor entrega JPEG de ${buf.length} bytes`);
    ok(await pg.getByRole('button', { name: 'Trocar foto' }).count() === 1 && await pg.getByRole('button', { name: 'Remover foto' }).count() === 1, 'botões Trocar e Remover aparecem');
    await pg.screenshot({ path: '/tmp/bt/foto.png' });
    await pg.getByRole('button', { name: 'Remover foto' }).click();
    await pg.getByRole('button', { name: 'Adicionar foto' }).waitFor({ timeout: 8000 });
    ok(await pg.locator('.banner img.avatar').count() === 0, 'foto removida volta para a inicial');
    // arquivo que não é imagem
    await pg.setInputFiles('input[type=file]', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') });
    await pg.waitForTimeout(500);
    ok(await pg.locator('.banner img.avatar').count() === 0, 'arquivo que não é imagem é recusado');
    ok(errs.length === 0, 'sem erros de JavaScript: ' + errs.join(' | '));
  } catch (e) { console.log('FALHA exceção:', e.message); fails++; }
  await br.close(); await s.stop(); process.exit(fails ? 1 : 0);
})();
