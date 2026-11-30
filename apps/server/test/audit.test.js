'use strict';
/** Regressões da auditoria 0.3.1: integração real (CLI, relay, empacotamento) e tentativas de contornar proteções. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setup, freePort } = require('./helpers');
const { connect } = require('./support/wsclient');
const D = require('../../../packages/shared/discovery');
const { discover } = require('../../../packages/shared/discovery-node');

const BIN = path.resolve(__dirname, '..', 'bin', 'maria-server.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const xff = (ip) => ({ 'x-forwarded-for': ip });

function udpAsk(port, host = '127.0.0.1', ms = 800) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket('udp4');
    const t = setTimeout(() => { sock.close(); resolve(null); }, ms);
    sock.on('message', (buf) => { clearTimeout(t); sock.close(); resolve(buf.toString('utf8')); });
    sock.bind(0, () => sock.send(Buffer.from(D.buildRequest()), port, host));
  });
}
async function waitHttp(port, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const r = await fetch(`http://127.0.0.1:${port}/api/tournament`); if (r.ok) return true; } catch (_) { /* ainda subindo */ } await sleep(100); }
  return false;
}
function cliHost({ port, dport, local }) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maria-audit-'));
  const args = ['--no-warnings', BIN, 'host', '--yes', '--name', 'Auditoria', '--modality', 'presencial', '--system', 'suico',
    '--rounds', '3', '--max', '8', '--time', '300', '--inc', '2', '--port', String(port)];
  if (local) args.push('--local');
  const child = spawn(process.execPath, args, { env: { ...process.env, OPEN_CHESS_HOME: home, OPEN_CHESS_DISCOVERY_PORT: String(dport) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; const keep = (d) => { if (out.length < 4000) out += d; };
  child.stdout.on('data', keep); child.stderr.on('data', keep);   // saída do servidor, para diagnosticar falhas
  const stop = async () => { if (child.exitCode === null) { child.kill('SIGINT'); await new Promise((r) => child.once('exit', r)); } fs.rmSync(home, { recursive: true, force: true }); };
  return { child, stop, output: () => out };
}

// ------------------------------------------------------------------ descoberta (integração real)
test('integração: servidor iniciado pelo CLI (como no launcher) responde à descoberta UDP', async () => {
  const port = 39700 + Math.floor(Math.random() * 100), dport = freePort();
  const h = cliHost({ port, dport, local: false });
  try {
    assert.equal(await waitHttp(port, 15000), true, 'servidor subiu');
    const reply = await udpAsk(dport);
    assert.ok(reply, 'o servidor do CLI respondeu à descoberta');
    const a = D.parseAnnounce(Buffer.from(reply));
    assert.equal(a.name, 'Auditoria');
    assert.equal(a.httpPort, port);
  } finally { await h.stop(); }
});

test('integração: no modo local (--local) a descoberta fica desligada', async () => {
  const port = 39800 + Math.floor(Math.random() * 100), dport = freePort();
  const h = cliHost({ port, dport, local: true });
  try {
    // 60 s: em PCs lentos (com os testes rodando em paralelo) o servidor demora para subir
    assert.ok(await waitHttp(port, 60000), 'o servidor não respondeu em 60 s. Saída do CLI:\n' + h.output());
    assert.equal(await udpAsk(dport, '127.0.0.1', 600), null, 'sem resposta no modo local');
  } finally { await h.stop(); }
});

test('descoberta: broadcast de loopback (127.255.255.255) encontra o servidor', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport } }); // escuta em 0.0.0.0, como o servidor real
  try {
    const found = await discover({ port: dport, targets: ['127.255.255.255'], timeoutMs: 600 });
    assert.equal(found.length, 1, 'broadcast recebido: ' + JSON.stringify(found));
    assert.equal(found[0].httpPort, s.port);
  } finally { await s.stop(); }
});

test('descoberta: respondedor fecha junto com o servidor (porta liberada)', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport } });
  assert.ok(await udpAsk(dport), 'responde enquanto o servidor roda');
  await s.stop();
  assert.equal(await udpAsk(dport, '127.0.0.1', 500), null, 'sem resposta depois de parar');
});

test('descoberta: segundo servidor na mesma máquina não cai quando a porta UDP está ocupada', async () => {
  const dport = freePort();
  const a = await setup({ discovery: { port: dport } });
  const b = await setup({ discovery: { port: dport } }); // mesma porta UDP: deve só avisar
  try {
    assert.equal(b.srv.discovery, null);
    const r = await fetch(`${b.url}/api/tournament`);
    assert.equal(r.status, 200, 'segundo servidor continua funcionando por IP');
  } finally { await b.stop(); await a.stop(); }
});

// ------------------------------------------------------------------ relay e limites por IP
test('relay: muitos jogadores de IPs diferentes atrás do mesmo túnel não esgotam o limite por IP', async () => {
  const s = await setup({ start: false });
  const open = [];
  try {
    for (let i = 1; i <= 25; i++) open.push(await connect({ port: s.port, headers: xff(`203.0.113.${i}`) }));
    assert.equal(open.length, 25, '25 jogadores de IPs distintos conectados pelo mesmo caminho local');
    assert.equal(s.srv.connByIp.size, 25);
  } finally { for (const c of open) c.close(); await s.stop(); }
});

test('relay: o mesmo IP externo continua limitado a 20 conexões, mesmo vindo pelo túnel', async () => {
  const s = await setup({ start: false });
  const open = [];
  try {
    for (let i = 0; i < 20; i++) open.push(await connect({ port: s.port, headers: xff('198.51.100.7') }));
    await assert.rejects(connect({ port: s.port, headers: xff('198.51.100.7') }), /recusado/);
    const other = await connect({ port: s.port, headers: xff('198.51.100.8') }); // outro IP não é afetado
    other.close();
  } finally { for (const c of open) c.close(); await s.stop(); }
});

test('relay: o relay informa o IP do jogador ao servidor (X-Forwarded-For)', async () => {
  const { createRelay } = require('../relay/server');
  const { startRelay } = require('../src/cli/relay');
  const relay = createRelay();
  const rport = await relay.listen(freePort(), '127.0.0.1');
  const s = await setup({ start: false });
  let link = null;
  try {
    link = await startRelay({ port: s.port, relayUrl: `http://127.0.0.1:${rport}`, timeoutMs: 8000 });
    const code = new URL(link.url).pathname.split('/')[2];
    const c1 = await connect({ port: rport, headers: { cookie: `oc_room=${code}`, ...xff('203.0.113.50') } });
    const c2 = await connect({ port: rport, headers: { cookie: `oc_room=${code}` } }); // sem XFF: o relay acrescenta o endereço
    await sleep(150);
    const keys = [...s.srv.connByIp.keys()];
    assert.ok(keys.includes('203.0.113.50'), 'IP enviado pelo cliente/proxy preservado: ' + keys);
    assert.equal(keys.length, 2, 'o segundo jogador também foi identificado pelo relay: ' + keys);
    c1.close(); c2.close();
  } finally { if (link) link.stop(); await s.stop(); await relay.close(); }
});

// ------------------------------------------------------------------ tentativas de contornar proteções
test('abuso: abrir várias conexões não multiplica o limite de mensagens (limite agregado por IP)', async () => {
  const s = await setup({ start: false });
  const cs = [];
  try {
    for (let i = 0; i < 10; i++) cs.push(await connect({ port: s.port, headers: xff('192.0.2.9') }));
    for (const c of cs) for (let i = 0; i < 45; i++) c.send({ v: 1, t: 'ping', n: i }); // 45 < 50 por conexão, 450 no total
    await sleep(500);
    assert.ok(cs.some((c) => c.closed), 'o servidor encerrou ao menos uma conexão do endereço abusivo');
  } finally { for (const c of cs) c.close(); await s.stop(); }
});

test('abuso: força bruta de token é limitada por endereço', async () => {
  const s = await setup({ start: false });
  try {
    const c = await connect({ port: s.port, headers: xff('192.0.2.20') });
    for (let i = 0; i < 40; i++) c.send({ v: 1, t: 'hello', token: 'a'.repeat(43) + i, id: 'b' + i });
    const limited = await c.next((m) => m.t === 'error' && m.code === 'rate_limit', 3000);
    assert.equal(limited.code, 'rate_limit');
    c.close();
  } finally { await s.stop(); }
});

test('abuso: inundar o torneio com inscrições falsas é limitado por endereço', async () => {
  const s = await setup({ players: [], start: false, cfg: { max_players: 64 } });
  try {
    let refused = 0, accepted = 0;
    for (let i = 0; i < 26; i++) {
      const c = await connect({ port: s.port, headers: xff('192.0.2.77') });
      c.send({ v: 1, t: 'hello', name: 'Falso ' + i, rating: 1000, id: 'x' });
      const r = await c.next((m) => m.ref === 'x');
      if (r.t === 'welcome') accepted++; else if (r.code === 'rate_limit') refused++;
      c.close();
      await sleep(30); // o servidor percebe o fechamento antes da próxima conexão do mesmo endereço
    }
    assert.equal(accepted, 20, 'no máximo 20 inscrições por minuto do mesmo endereço');
    assert.equal(refused, 6);
    assert.equal(s.srv.svc.players().length, 20, 'só 20 participantes falsos entraram');
  } finally { await s.stop(); }
});

test('exposição: o estado público do torneio privado não traz código de acesso, hash do organizador nem tokens', async () => {
  const s = await setup({ cfg: { visibility: 'private' } });
  try {
    const c = await connect({ port: s.port });
    c.send({ v: 1, t: 'tournament.get', id: 't' });
    const info = JSON.stringify(await c.next((m) => m.ref === 't'));
    assert.equal(info.includes('admin_hash'), false);
    assert.equal(info.includes(s.adminKey), false);
    for (const tok of Object.values(s.tokens)) assert.equal(info.includes(tok), false);
    assert.equal(/access_code|accessCode|"code"/.test(info), false, 'sem campo de código de acesso');
    const http = JSON.stringify(await (await fetch(`${s.url}/api/tournament`)).json());
    assert.equal(http.includes('admin_hash'), false);
    c.close();
  } finally { await s.stop(); }
});

// ------------------------------------------------------------------ empacotamento (APK / zip isolado)
test('empacotamento: servidor fora do monorepo (layout do APK) encontra o protocolo e responde', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'maria-pack-'));
  const proj = path.join(root, 'nodejs-project'); // mesmo formato que o Gradle gera nos assets
  fs.cpSync(path.resolve(__dirname, '..', 'src'), path.join(proj, 'src'), { recursive: true });
  fs.cpSync(path.resolve(__dirname, '..', 'web'), path.join(proj, 'web'), { recursive: true });
  fs.copyFileSync(path.resolve(__dirname, '..', 'package.json'), path.join(proj, 'package.json'));
  fs.mkdirSync(path.join(proj, 'shared'));
  for (const f of ['protocol.js', 'discovery.js']) fs.copyFileSync(path.resolve(__dirname, '..', '..', '..', 'packages', 'shared', f), path.join(proj, 'shared', f));
  const script = `
    const sp = require(${JSON.stringify(path.join(proj, 'src', 'shared-path.js'))});
    const { startServer, createTournament } = require(${JSON.stringify(path.join(proj, 'src', 'headless.js'))});
    (async () => {
      const dir = createTournament(require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'p-')), { name: 'Empacotado', modality: 'presencial', system: 'suico', rounds: 3, max_players: 8, time_base_s: 300, time_inc_s: 2, tables: 2, visibility: 'public' });
      const s = await startServer({ dir, port: 0, host: '127.0.0.1', autoPort: true });
      const r = await fetch('http://127.0.0.1:' + s.port + '/api/tournament');
      console.log(JSON.stringify({ shared: sp, name: (await r.json()).name }));
      await s.stop();
    })().catch((e) => { console.error(e.stack); process.exit(1); });`;
  try {
    const out = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '-e', script], { encoding: 'utf8', timeout: 30000, cwd: root }).trim().split('\n').pop());
    assert.equal(out.shared, path.join(proj, 'shared'), 'usou a pasta shared empacotada, não o monorepo');
    assert.equal(out.name, 'Empacotado');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
