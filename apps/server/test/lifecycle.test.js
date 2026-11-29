'use strict';
/** Inicialização e encerramento reais do servidor (processo separado), no Linux deste ambiente. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const BIN = path.resolve(__dirname, '..', 'bin', 'maria-server.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}
async function waitFor(fn, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); }
  return false;
}

test('ciclo de vida: servidor sobe com torneio, responde e encerra com SIGINT salvando os dados', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maria-lc-'));
  const port = 39000 + Math.floor(Math.random() * 500);
  let out = '';
  const child = spawn(process.execPath, ['--no-warnings', BIN, 'host', '--yes', '--name', 'Teste LC',
    '--modality', 'presencial', '--system', 'suico', '--rounds', '3', '--max', '8', '--time', '300', '--inc', '2',
    '--port', String(port), '--local'], { env: { ...process.env, OPEN_CHESS_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const up = await waitFor(() => portOpen(port), 15000);
    assert.equal(up, true, 'servidor abriu a porta: ' + out.slice(-300));
    const r = await fetch(`http://127.0.0.1:${port}/api/tournament`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).name, 'Teste LC');
    const exitCode = await new Promise((resolve) => {
      child.once('exit', (code, signal) => resolve({ code, signal }));
      child.kill('SIGINT');
    });
    assert.ok(exitCode.code === 0 || exitCode.signal === 'SIGINT', 'encerrou: ' + JSON.stringify(exitCode));
    const closed = await waitFor(async () => !(await portOpen(port)), 5000);
    assert.equal(closed, true, 'porta liberada após encerrar');
    const dbs = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f === 'torneio.db') dbs.push(p); } })(home);
    assert.equal(dbs.length, 1, 'banco do torneio foi criado');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('ciclo de vida: porta ocupada gera erro claro e não derruba o aparelho', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'maria-lc2-'));
  const blocker = net.createServer();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  const port = blocker.address().port;
  let out = '';
  const child = spawn(process.execPath, ['--no-warnings', BIN, 'host', '--yes', '--name', 'Ocupada',
    '--modality', 'presencial', '--system', 'suico', '--rounds', '3', '--max', '8', '--time', '300', '--inc', '2',
    '--port', String(port), '--local'], { env: { ...process.env, OPEN_CHESS_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    const code = await new Promise((resolve) => child.once('exit', resolve));
    assert.notEqual(code, 0, 'sai com erro');
    assert.match(out, /porta|Porta|EADDRINUSE|em uso/i);
  } finally {
    blocker.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
});
