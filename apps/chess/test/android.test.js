'use strict';
/**
 * Ponte Android: testes em Node (sem aparelho). Verificam o contrato da ponte, a validação da lista,
 * a descoberta UDP de ponta a ponta (com o servidor real) e a configuração de rede.
 * NÃO comprovam o código Kotlin compilado; isso exige um aparelho.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dgram = require('node:dgram');
const { setup, freePort } = require('./helpers');
const { findServers } = require('../src/net/discovery');
const D = require('../../../packages/shared/discovery');

const KOTLIN = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'br', 'com', 'mariaopenchess', 'chess', 'MariaDiscoveryBridge.kt');
const NET_CFG = path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml');

test('contrato: a ponte Kotlin usa a mesma porta e o mesmo pedido do pacote compartilhado', () => {
  const src = fs.readFileSync(KOTLIN, 'utf8');
  assert.match(src, new RegExp(`const val PORT = ${D.DISCOVERY_PORT}\\b`));
  const req = src.match(/const val REQUEST = "((?:[^"\\]|\\.)*)"/);
  assert.ok(req, 'constante REQUEST encontrada');
  assert.equal(req[1].replace(/\\"/g, '"'), D.buildRequest(), 'pedido idêntico ao JS');
  assert.match(src, /@JavascriptInterface/);
  assert.ok(src.includes('MariaNative'), 'nome da ponte exposto à WebView está no código da Activity');
});

test('ponte: lista nativa válida é aceita; entradas fora do formato são descartadas', async () => {
  const native = { discover: () => JSON.stringify([
    { address: '192.168.0.5', packet: JSON.stringify({ magic: 'MARIA-OPEN', v: 1, t: 'announce', name: 'Clube', modality: 'presencial', status: 'ativo', httpPort: 8787, wsPort: 8787 }) },
    { address: '10.0.0.9', packet: '{"magic":"OUTRO"}' },
    { address: 'nao-ip', packet: JSON.stringify({ magic: 'MARIA-OPEN', v: 1, t: 'announce', name: 'X', httpPort: 1, wsPort: 1 }) },
  ]) };
  const list = await findServers({ native });
  assert.equal(list.length, 1);
  assert.equal(list[0].address, '192.168.0.5');
  assert.equal(list[0].name, 'Clube');
});

test('ponte: resposta corrompida vira lista vazia, sem derrubar a interface', async () => {
  assert.deepEqual(await findServers({ native: { discover: () => '{não é json' } }), []);
  assert.deepEqual(await findServers({ native: { discover: () => '' } }), []);
});

test('ponte: falha nativa vira erro claro', async () => {
  await assert.rejects(findServers({ native: { discover: () => { throw new Error('sem Wi-Fi'); } } }), /sem Wi-Fi/);
});

test('sem ponte nativa: cai para o caminho do shell/Node', async () => {
  const calls = [];
  const list = await findServers({ native: null, nodeDiscover: async (o) => { calls.push(o); return [{ address: '127.0.0.1', name: 'Local', httpPort: 8787, wsPort: 8787, modality: 'presencial', status: 'ativo' }]; } });
  assert.equal(calls.length, 1);
  assert.equal(list[0].name, 'Local');
});

test('interoperabilidade: pedido UDP como o da ponte recebe o anúncio do servidor real', async () => {
  const dport = freePort();
  const s = await setup({ discovery: { port: dport, host: '127.0.0.1' } });
  try {
    // Simula a ponte Kotlin: socket efêmero, pedido com o texto exato da constante REQUEST, espera a resposta.
    const sock = dgram.createSocket('udp4');
    const reply = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('sem resposta do servidor')), 2000);
      sock.on('message', (buf) => { clearTimeout(t); resolve(buf.toString('utf8')); });
      sock.bind(0, () => sock.send(Buffer.from('{"magic":"MARIA-OPEN","v":1,"t":"discover"}'), dport, '127.0.0.1'));
    });
    sock.close();
    const list = await findServers({ native: { discover: () => JSON.stringify([{ address: '127.0.0.1', packet: reply }]) } });
    assert.equal(list.length, 1);
    assert.equal(list[0].name, 'Torneio Teste');
    assert.equal(list[0].httpPort, s.port);
    assert.equal(reply.includes(s.adminKey), false, 'anúncio sem chave do organizador');
  } finally { await s.stop(); }
});

test('rede Android: cleartext liberado para IP da LAN (ws://), com TLS do sistema para o resto', () => {
  const xml = fs.readFileSync(NET_CFG, 'utf8');
  assert.match(xml, /<base-config cleartextTrafficPermitted="true"/);
  assert.match(xml, /<certificates src="system"/);
});

test('nome da ponte: a Activity registra MariaNative e a página usa o mesmo nome', () => {
  const act = fs.readFileSync(path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'br', 'com', 'mariaopenchess', 'chess', 'ChessWebActivity.kt'), 'utf8');
  assert.match(act, /addJavascriptInterface\(MariaDiscoveryBridge\(this\), "MariaNative"\)/);
  assert.match(act, /127\.0\.0\.1/);
});

const ANDROID = path.resolve(__dirname, '..', 'android');
const KT_DIR = path.join(ANDROID, 'app', 'src', 'main', 'java', 'br', 'com', 'mariaopenchess', 'chess');

test('Gradle: minSdk 31 (Android 12), versão 0.3.1 e cópia dos assets a partir de arquivos existentes', () => {
  const gradle = fs.readFileSync(path.join(ANDROID, 'app', 'build.gradle.kts'), 'utf8');
  assert.match(gradle, /minSdk = 31/);
  assert.match(gradle, /versionName = "0\.3\.1"/);
  assert.match(gradle, /from\("\.\.\/\.\.\/web"\)/);
  assert.match(gradle, /from\("\.\.\/\.\.\/src\/core"\)/);
  assert.match(gradle, /from\("\.\.\/\.\.\/src\/net"\)/);
  assert.match(gradle, /from\("\.\.\/\.\.\/\.\.\/\.\.\/packages\/shared"\)/);
  const app = path.join(ANDROID, 'app');
  for (const rel of ['../../web', '../../src/core', '../../src/net', '../../../../packages/shared/protocol.js', '../../../../packages/shared/discovery.js']) {
    assert.ok(fs.existsSync(path.resolve(app, rel)), 'caminho do Gradle existe: ' + rel);
  }
});

test('manifesto: activity do Kotlin existe, permissões de rede declaradas e config de rede referenciada', () => {
  const man = fs.readFileSync(path.join(ANDROID, 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.match(man, /android:name="\.ChessWebActivity"/);
  assert.ok(fs.existsSync(path.join(KT_DIR, 'ChessWebActivity.kt')));
  for (const perm of ['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_WIFI_STATE', 'CHANGE_WIFI_MULTICAST_STATE']) {
    assert.match(man, new RegExp('android\\.permission\\.' + perm));
  }
  assert.match(man, /@xml\/network_security_config/);
  assert.ok(fs.existsSync(path.join(ANDROID, 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml')));
});

test('servidor local Android: porta e mapa de caminhos iguais aos do shell desktop', () => {
  const srv = fs.readFileSync(path.join(KT_DIR, 'LocalAssetServer.kt'), 'utf8');
  const shell = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'shell.js'), 'utf8');
  assert.match(srv, /DEFAULT_PORT = 8800/);
  assert.match(srv, /127\.0\.0\.1/);
  for (const prefix of ['/lib/core/', '/lib/net/', '/shared/']) {
    assert.ok(srv.includes(`"${prefix}"`), 'Kotlin: ' + prefix);
    assert.ok(shell.includes(`'${prefix}'`), 'shell: ' + prefix);
  }
  assert.match(srv, /"\.\."/); // recusa caminhos com ..
  assert.match(srv, /\\\\/);   // recusa barra invertida
});

test('activity: carrega a interface em http://127.0.0.1:8800 e registra a ponte MariaNative', () => {
  const act = fs.readFileSync(path.join(KT_DIR, 'ChessWebActivity.kt'), 'utf8');
  assert.match(act, /http:\/\/127\.0\.0\.1:\$\{LocalAssetServer\.DEFAULT_PORT\}\//);
  assert.match(act, /addJavascriptInterface\(MariaDiscoveryBridge\(this\), "MariaNative"\)/);
  assert.match(act, /MIXED_CONTENT_NEVER_ALLOW/);
  // Confere só o código: comentários e textos de documentação não contam.
  const code = act.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/Node|nodejs|Termux/i.test(code), false, 'código não depende de Node nem de Termux');
});

test('versões: servidor, cliente e pacote compartilhado em 0.3.1', () => {
  const versions = [
    require('../../server/package.json').version,
    require('../package.json').version,
    require('../../../packages/shared/package.json').version,
  ];
  assert.deepEqual(versions, ['0.3.1', '0.3.1', '0.3.1']);
});
