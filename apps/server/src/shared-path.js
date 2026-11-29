'use strict';
/**
 * Localiza o pacote compartilhado (protocolo e descoberta). Dois layouts são suportados:
 *  - empacotado (APK, zip do servidor): pasta "shared" ao lado de "src";
 *  - monorepo: packages/shared na raiz do projeto.
 */
const fs = require('node:fs');
const path = require('node:path');

const packaged = path.resolve(__dirname, '..', 'shared');
const monorepo = path.resolve(__dirname, '..', '..', '..', 'packages', 'shared');

module.exports = fs.existsSync(path.join(packaged, 'protocol.js')) ? packaged : monorepo;
