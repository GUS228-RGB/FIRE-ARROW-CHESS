'use strict';
/** Launchers reais (processos separados). Linux deste ambiente; Windows não é executado aqui. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const net = require('node:net');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1');
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; }

test('launcher Linux: sobe o cliente e encerra o processo do shell ao receber SIGTERM', async () => {
  const port = 39600 + Math.floor(Math.random() * 300);
  const script = path.resolve(__dirname, '..', 'iniciar-linux.sh');
  const child = spawn('sh', [script], { env: { ...process.env, PORT: String(port), DISPLAY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  try {
    assert.equal(await waitFor(() => portOpen(port), 8000), true, 'shell respondeu: ' + out);
    const r = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(r.status, 200);
    child.kill('SIGTERM');
    const exited = await waitFor(async () => child.exitCode !== null || child.signalCode !== null, 5000);
    assert.equal(exited, true, 'launcher saiu');
    assert.equal(await waitFor(async () => !(await portOpen(port)), 5000), true, 'processo Node encerrado junto');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }
});

test('launcher Linux: sem Node compatível, informa e não sobe nada', async () => {
  const script = path.resolve(__dirname, '..', 'iniciar-linux.sh');
  const child = spawn('/bin/sh', [script], { env: { PATH: '/nonexistent', HOME: process.env.HOME }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((resolve) => child.once('exit', resolve));
  assert.notEqual(code, 0);
  assert.match(out, /Node/);
});
