'use strict';
/**
 * Shell local do MARIA OPEN CHESS (desktop). Serve a interface e faz a busca UDP na rede local
 * para a interface. No Android, a WebView carrega os mesmos arquivos e o aplicativo nativo oferece
 * a mesma busca; o cliente não muda.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { discover } = require('../../../packages/shared/discovery-node');
const D = require('../../../packages/shared/discovery');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8' };

/** Mapeia URLs para arquivos, impedindo sair das pastas permitidas. */
function resolveFile(urlPath) {
  const map = [
    ['/lib/core/', path.join(ROOT, 'src', 'core')],
    ['/lib/net/', path.join(ROOT, 'src', 'net')],
    ['/shared/', path.join(ROOT, '..', '..', 'packages', 'shared')],
  ];
  for (const [prefix, dir] of map) {
    if (urlPath.startsWith(prefix)) {
      const f = path.normalize(path.join(dir, urlPath.slice(prefix.length)));
      return f.startsWith(dir + path.sep) ? f : null;
    }
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.slice(1);
  const f = path.normalize(path.join(ROOT, 'web', rel));
  return f.startsWith(path.join(ROOT, 'web') + path.sep) ? f : null;
}

function startShell({ port = 8800, host = '127.0.0.1', discoveryPort = D.DISCOVERY_PORT, discoveryTimeoutMs = 1200 } = {}) {
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/discover') {
      try {
        const servers = await discover({ port: discoveryPort, targets: ['255.255.255.255'], timeoutMs: discoveryTimeoutMs });
        res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
        return res.end(JSON.stringify({ servers }));
      } catch (e) {
        res.writeHead(500, { 'content-type': MIME['.json'] });
        return res.end(JSON.stringify({ error: 'Não foi possível procurar servidores.' }));
      }
    }
    const file = resolveFile(u.pathname);
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('não encontrado'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({ port: server.address().port, close: () => new Promise((r) => server.close(() => r())) }));
  });
}

module.exports = { startShell, resolveFile };

if (require.main === module) {
  startShell({ port: Number(process.env.PORT) || 8800 }).then((s) => console.log(`MARIA OPEN CHESS: http://127.0.0.1:${s.port}/`));
}
