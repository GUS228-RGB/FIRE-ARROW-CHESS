'use strict';
/**
 * Túnel de acesso por outras redes (internet), sem conta e sem serviço pago.
 * Usa um programa externo que o computador do organizador já tenha:
 *   1) cloudflared  — "Quick Tunnel" gratuito da Cloudflare  (https://xxxx.trycloudflare.com)
 *   2) ssh          — cliente OpenSSH (já vem no Windows 10/11, Linux e macOS) + localhost.run
 * O túnel entrega HTTPS/WSS; o servidor continua rodando no computador do organizador.
 */
const { spawn, spawnSync } = require('node:child_process');
const net = require('node:net');
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

/** Provedor "app": túnel SSH feito pelo lado nativo do app Android (arquivos em OPEN_CHESS_TUNNEL_DIR). */
function startAppTunnel({ port, timeoutMs = 45000, log = () => {}, provider = 'ssh' }) {
  const cf = provider === 'cf';
  const label = cf ? 'Cloudflare (embutido)' : 'SSH embutido (localhost.run)';
  const fs = require('node:fs'), path = require('node:path');
  const dir = process.env.OPEN_CHESS_TUNNEL_DIR;
  const req = path.join(dir, 'tunnel-req.json'), res = path.join(dir, 'tunnel-url.json');
  const id = String(Date.now()) + Math.random().toString(36).slice(2, 6);
  try { fs.unlinkSync(res); } catch (_) { /* não existia */ }
  fs.writeFileSync(req, JSON.stringify({ id, port, provider: cf ? 'cf' : undefined }));
  const read = () => { try { const o = JSON.parse(fs.readFileSync(res, 'utf8')); return o.id === id ? o : null; } catch (_) { return null; } };
  const stop = () => { try { fs.unlinkSync(req); } catch (_) { /* ok */ } };
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const poll = setInterval(() => {
      const o = read();
      if (o && o.url) {
        clearInterval(poll); let downCb = null;
        const watch = setInterval(() => { const d = read(); if (d && d.down) { clearInterval(watch); if (downCb) downCb(1); } }, 2000); watch.unref?.();
        log(`${cf ? 'cloudflare' : 'ssh'} (app): ${o.url}`);
        resolve({ url: o.url.replace(/\/+$/, '') + '/', provider: cf ? 'cloudflared' : 'app', label, stop: () => { clearInterval(watch); downCb = null; stop(); }, onDown: (cb) => { downCb = cb; } });
      } else if ((o && (o.error || o.down)) || Date.now() - t0 > timeoutMs) { clearInterval(poll); stop(); reject(new Error(`${label}: ${(o && o.error) || (o && o.down ? 'o túnel caiu antes de ficar pronto' : 'sem resposta')}`)); }
    }, 300);
  });
}

/**
 * Provedor "lt": cliente do protocolo localtunnel escrito em Node puro (sem programa externo, sem conta).
 * É o único que funciona dentro do app Android. O servidor é configurável (OPEN_CHESS_LT_SERVER).
 * Limite conhecido: o loca.lt pode mostrar aos visitantes uma página de aviso pedindo o "tunnel password" (IP público do organizador).
 */
function startLocalTunnel({ port, timeoutMs = 45000, log = () => {} }) {
  const api = new URL(process.env.OPEN_CHESS_LT_SERVER || 'https://localtunnel.me');
  const mod = api.protocol === 'http:' ? http : https;
  return new Promise((resolve, reject) => {
    const req = mod.get(new URL('/?new', api), { timeout: timeoutMs }, (res) => {
      let body = ''; res.on('data', (d) => { body += d; if (body.length > 20000) req.destroy(); });
      res.on('end', () => {
        let info; try { info = JSON.parse(body); } catch (_) { return reject(new Error(`Túnel (localtunnel): resposta inválida do servidor (HTTP ${res.statusCode}).`)); }
        if (!info || !info.url || !info.port) return reject(new Error('Túnel (localtunnel): o servidor não devolveu um endereço.'));
        const remoteHost = api.hostname;
        const max = Math.min(Number(info.max_conn_count) || 4, 10);
        let stopped = false, downCb = null; const socks = new Set(); let fails = 0;
        const open = () => {
          if (stopped) return;
          const remote = net.connect(info.port, remoteHost); const local = net.connect(port, '127.0.0.1');
          socks.add(remote); socks.add(local);
          let started = false;
          remote.once('data', () => { started = true; });
          remote.pipe(local).pipe(remote);
          const done = () => { remote.destroy(); local.destroy(); socks.delete(remote); socks.delete(local); if (stopped) return;
            if (!started) { if (++fails > 8) { stopped = true; if (downCb) downCb(1); return; } setTimeout(open, 1000 * Math.min(fails, 5)); } else { fails = 0; open(); } };
          remote.on('error', done); local.on('error', done); remote.on('close', done); local.on('close', () => remote.destroy());
        };
        for (let i = 0; i < max; i++) open();
        log(`localtunnel: ${info.url}`);
        resolve({ url: info.url.replace(/\/+$/, '') + '/', provider: 'lt', label: 'localtunnel (embutido)',
          stop: () => { stopped = true; downCb = null; for (const x of socks) x.destroy(); },
          onDown: (cb) => { downCb = cb; } });
      });
    });
    req.on('timeout', () => { req.destroy(new Error('sem resposta')); });
    req.on('error', (e) => reject(new Error(`Túnel (localtunnel): ${e.message} (verifique a conexão com a internet).`)));
  });
}

const PROVIDERS = {
  cloudflared: {
    bin: 'cloudflared',
    label: 'Cloudflare Quick Tunnel',
    args: (port) => ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`],
    re: /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/i,
    hint: 'Instale o cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/',
  },
  ssh: {
    bin: 'ssh',
    label: 'SSH + localhost.run',
    args: (port) => ['-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-o', 'BatchMode=yes', '-R', `80:127.0.0.1:${port}`, 'nokey@localhost.run'],
    re: /https:\/\/[a-z0-9-]+\.(?:lhr\.life|localhost\.run)/i,
    hint: 'Instale o cliente OpenSSH (já vem no Windows 10/11; no Linux: sudo apt install openssh-client).',
  },
};

/** Extrai a URL pública de um trecho de saída do programa de túnel. */
function parseTunnelUrl(provider, text) {
  const p = PROVIDERS[provider];
  if (!p) return null;
  const m = p.re.exec(String(text));
  return m ? m[0].toLowerCase() : null;
}

const IS_WIN = process.platform === 'win32';
const dataHome = () => process.env.OPEN_CHESS_HOME || path.join(os.homedir(), 'open-chess');

/** Procura o cloudflared: variável OPEN_CHESS_CLOUDFLARED, PATH, pasta do pacote e <dados>/bin. */
function resolveCloudflared() {
  const exe = IS_WIN ? 'cloudflared.exe' : 'cloudflared';
  const cands = [process.env.OPEN_CHESS_CLOUDFLARED, path.resolve(__dirname, '..', '..', '..', '..', exe), path.join(dataHome(), 'bin', exe)].filter(Boolean);
  if (hasBinary('cloudflared')) return 'cloudflared';
  for (const c of cands) { try { if (fs.statSync(c).isFile() && hasBinary(c)) return c; } catch (_) { /* próximo */ } }
  return null;
}

/** Baixa o cloudflared oficial (GitHub da Cloudflare) para <dados>/bin. Resolve com o caminho. */
function downloadCloudflared(log = () => {}) {
  const arch = { x64: 'amd64', arm64: 'arm64', ia32: '386', arm: 'arm' }[process.arch];
  const os_ = { linux: 'linux', win32: 'windows', darwin: 'darwin' }[process.platform];
  if (!arch || !os_ || os_ === 'darwin') return Promise.reject(new Error('Download automático indisponível neste sistema; instale o cloudflared manualmente.'));
  const file = `cloudflared-${os_}-${arch}${IS_WIN ? '.exe' : ''}`;
  const dest = path.join(dataHome(), 'bin', IS_WIN ? 'cloudflared.exe' : 'cloudflared');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const get = (url, hops) => new Promise((resolve, reject) => {
    if (hops > 6) return reject(new Error('redirecionamentos demais'));
    https.get(url, { timeout: 30000, headers: { 'user-agent': 'maria-open-server' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(new URL(res.headers.location, url).toString(), hops + 1)); }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const tmp = dest + '.part';
      const out = fs.createWriteStream(tmp);
      res.pipe(out);
      out.on('finish', () => { try { fs.renameSync(tmp, dest); fs.chmodSync(dest, 0o755); resolve(dest); } catch (e) { reject(e); } });
      out.on('error', reject); res.on('error', reject);
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('sem resposta')); });
  });
  log('Baixando o cloudflared (uma vez só)…');
  return get(`https://github.com/cloudflare/cloudflared/releases/latest/download/${file}`, 0).then((d) => {
    if (!hasBinary(d)) throw new Error('o arquivo baixado não executa neste sistema');
    return d;
  });
}

function hasBinary(bin) {
  const r = spawnSync(bin, [bin === 'ssh' ? '-V' : '--version'], { stdio: 'ignore', timeout: 5000 });
  return !(r.error && r.error.code === 'ENOENT');
}

/**
 * Inicia o túnel. Resolve { url, provider, label, stop(), onDown(cb) } ou rejeita com mensagem clara.
 * @param {{port:number, provider?:'auto'|'cloudflared'|'ssh', timeoutMs?:number, log?:(s:string)=>void}} o
 */
function startTunnel({ port, provider = 'auto', timeoutMs = 45000, log = () => {}, relayUrl = require('./relay').configuredRelay() }) {
  const inApp = !!process.env.OPEN_CHESS_TUNNEL_DIR;
  // auto: Cloudflare é a prioridade (e, fora do app Android, a única opção); ssh/localhost.run só se pedido com --tunnel ssh
  // dentro do app Android: Cloudflare (embutido) e, se falhar, localtunnel. O SSH (localhost.run) só com --tunnel ssh:
  // os endereços gratuitos dele passaram a abrir uma página de conta. Fora do app, só o cloudflared do computador.
  const base = provider === 'auto' ? (inApp ? ['app-cf', 'lt'] : ['cloudflared'])
    : provider === 'cloudflared' && inApp ? ['app-cf']
    : [provider === 'ssh' && inApp ? 'app' : provider];
  // relay próprio (se configurado) tem prioridade no modo auto: sem site intermediário de terceiros
  const order = provider === 'auto' && relayUrl ? ['relay', ...base] : base;
  if (order.includes('relay') && !relayUrl) return Promise.reject(new Error('Relay não configurado. Use --relay URL, OPEN_CHESS_RELAY ou o campo na tela inicial.'));
  for (const name of order) if (!PROVIDERS[name] && name !== 'lt' && name !== 'app' && name !== 'app-cf' && name !== 'relay') return Promise.reject(new Error(`Provedor de túnel desconhecido: "${name}". Use: auto, cloudflared, ssh ou lt.`));
  if (order.includes('cloudflared') && !resolveCloudflared()) {
    return downloadCloudflared(log).then(() => startTunnel({ port, provider, timeoutMs, log, relayUrl }), (e) => {
      throw new Error(`Não foi possível usar o Cloudflare: ${e.message}.\n  • Instale manualmente: ${PROVIDERS.cloudflared.hint}\n  • Ou use --tunnel ssh (localhost.run, menos estável).`);
    });
  }
  const available = order.filter((n) => n === 'lt' || n === 'app' || n === 'app-cf' || n === 'relay' || (n === 'cloudflared' ? !!resolveCloudflared() : hasBinary(PROVIDERS[n].bin)));
  if (!available.length) {
    const hints = order.map((n) => `  • ${PROVIDERS[n].bin}: ${PROVIDERS[n].hint}`).join('\n');
    return Promise.reject(new Error(`Nenhum programa de túnel encontrado neste computador.\n${hints}`));
  }
  const attempt = (idx, errors) => new Promise((resolve, reject) => {
    const name = available[idx];
    if (name === 'lt' || name === 'app' || name === 'app-cf' || name === 'relay') {
      (name === 'relay' ? (o) => require('./relay').startRelay({ ...o, relayUrl }) : name === 'app-cf' ? (o) => startAppTunnel({ ...o, provider: 'cf' }) : name === 'app' ? startAppTunnel : startLocalTunnel)({ port, timeoutMs, log }).then(resolve, (e) => { log(`${name === 'app-cf' ? 'Cloudflare embutido' : name === 'app' ? 'SSH embutido' : name === 'relay' ? 'Relay' : 'loca.lt'} falhou: ${e.message}`); return (idx + 1 < available.length ? attempt(idx + 1, [...errors, e.message]).then(resolve, reject) : reject(new Error([...errors, e.message].join('\n')))); });
      return;
    }
    const prov = PROVIDERS[name];
    const child = spawn(name === 'cloudflared' ? (resolveCloudflared() || prov.bin) : prov.bin, prov.args(port), { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let buf = '', done = false, downCb = null;
    const fail = (msg) => {
      if (done) return; done = true; clearTimeout(timer);
      try { child.kill(); } catch (_) { /* já encerrou */ }
      if (idx + 1 < available.length) attempt(idx + 1, [...errors, `${prov.label}: ${msg}`]).then(resolve, reject);
      else reject(new Error([...errors, `${prov.label}: ${msg}`].join('\n')));
    };
    const onData = (d) => {
      const t = d.toString();
      buf = (buf + t).slice(-4000);
      log(t.trim().split('\n').pop());
      if (done) return;
      const url = parseTunnelUrl(name, buf);
      if (url) {
        done = true; clearTimeout(timer);
        resolve({
          url: url + '/', provider: name, label: prov.label,
          stop: () => { downCb = null; try { child.kill(); } catch (_) { /* ok */ } },
          onDown: (cb) => { downCb = cb; },
        });
      }
    };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    child.on('error', (e) => fail(`não foi possível executar (${e.code || e.message})`));
    child.on('exit', (code) => {
      if (!done) fail(`encerrou antes de abrir o túnel (código ${code}). ${buf.trim().split('\n').slice(-2).join(' ').slice(0, 200)}`);
      else if (downCb) downCb(code);
    });
    const timer = setTimeout(() => fail(`sem resposta em ${Math.round(timeoutMs / 1000)}s (verifique a conexão com a internet)`), timeoutMs);
  });
  return attempt(0, []);
}

module.exports = { resolveCloudflared, downloadCloudflared, startAppTunnel, startLocalTunnel, startTunnel, parseTunnelUrl, hasBinary, PROVIDERS };
