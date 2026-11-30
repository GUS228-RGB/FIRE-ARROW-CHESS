'use strict';
// Protocolo de arquivos do túnel dentro do app Android (o lado nativo é simulado aqui).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTunnel } = require('../src/cli/tunnel');

function fakeNative(dir, answers) {
  // answers: { cf: {url}|{error}, app: {url}|{error} } — o que o "app" responde para cada provedor
  const req = path.join(dir, 'tunnel-req.json'), res = path.join(dir, 'tunnel-url.json');
  const seen = [];
  const t = setInterval(() => {
    let r; try { r = JSON.parse(fs.readFileSync(req, 'utf8')); } catch (_) { return; }
    if (seen.includes(r.id)) return;
    seen.push(r.id);
    const kind = r.provider === 'cf' ? 'cf' : 'app';
    const a = answers[kind];
    fs.writeFileSync(res, JSON.stringify({ id: r.id, ...a }));
  }, 20);
  return { seen, stop: () => clearInterval(t) };
}

test('app: Cloudflare é tentado primeiro e vence quando responde com o endereço', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-'));
  process.env.OPEN_CHESS_TUNNEL_DIR = dir;
  const fake = fakeNative(dir, { cf: { url: 'https://abc-def-12.trycloudflare.com' } });
  try {
    const r = await startTunnel({ port: 8787, provider: 'auto', timeoutMs: 5000 });
    assert.equal(r.provider, 'cloudflared');
    assert.equal(r.url, 'https://abc-def-12.trycloudflare.com/');
    r.stop();
  } finally { fake.stop(); delete process.env.OPEN_CHESS_TUNNEL_DIR; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app: se o Cloudflare falhar no auto, o erro dele aparece junto do da alternativa (localtunnel)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-'));
  process.env.OPEN_CHESS_TUNNEL_DIR = dir;
  // localtunnel apontado para uma porta fechada: o teste não depende da internet (no PC com internet o serviço real responderia)
  process.env.OPEN_CHESS_LT_SERVER = 'http://127.0.0.1:9';
  const fake = fakeNative(dir, { cf: { error: 'sem binário' }, app: { url: 'https://nao-deve-usar.lhr.life' } });
  try {
    await assert.rejects(startTunnel({ port: 8787, provider: 'auto', timeoutMs: 2500 }), (e) =>
      /Cloudflare \(embutido\): sem binário/.test(e.message) && /localtunnel/.test(e.message));
  } finally { fake.stop(); delete process.env.OPEN_CHESS_TUNNEL_DIR; delete process.env.OPEN_CHESS_LT_SERVER; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app: --tunnel ssh continua disponível e usa o SSH embutido', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-'));
  process.env.OPEN_CHESS_TUNNEL_DIR = dir;
  const fake = fakeNative(dir, { cf: { error: 'x' }, app: { url: 'https://xyz987.lhr.life' } });
  try {
    const r = await startTunnel({ port: 8787, provider: 'ssh', timeoutMs: 5000 });
    assert.equal(r.provider, 'app');
    assert.equal(r.url, 'https://xyz987.lhr.life/');
    r.stop();
  } finally { fake.stop(); delete process.env.OPEN_CHESS_TUNNEL_DIR; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app: se o cloudflared cair antes de dar o endereço, vira erro (não espera o tempo todo)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-'));
  process.env.OPEN_CHESS_TUNNEL_DIR = dir;
  const fake = fakeNative(dir, { cf: { down: true } });
  const t0 = Date.now();
  try {
    await assert.rejects(startTunnel({ port: 8787, provider: 'cloudflared', timeoutMs: 20000 }), /Cloudflare \(embutido\): o túnel caiu antes de ficar pronto/);
    assert.ok(Date.now() - t0 < 5000, 'falhou rápido');
  } finally { fake.stop(); delete process.env.OPEN_CHESS_TUNNEL_DIR; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app: --tunnel cloudflared usa só o Cloudflare embutido', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-'));
  process.env.OPEN_CHESS_TUNNEL_DIR = dir;
  const fake = fakeNative(dir, { cf: { error: 'nada' }, app: { url: 'https://nao-usar.lhr.life' } });
  try {
    // sem fallback: a falha do Cloudflare é o erro final, e o SSH não é tentado
    await assert.rejects(startTunnel({ port: 8787, provider: 'cloudflared', timeoutMs: 3000 }), /^Error: Cloudflare \(embutido\): nada$/);
  } finally { fake.stop(); delete process.env.OPEN_CHESS_TUNNEL_DIR; fs.rmSync(dir, { recursive: true, force: true }); }
});
