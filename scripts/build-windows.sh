#!/bin/sh
# Gera o pacote para Windows 10/11 (x64): Node.js embutido + servidor + cliente, em um .zip.
# Roda no Linux (ou macOS). Precisa de internet para baixar o node.exe oficial (nodejs.org), além de curl, unzip e zip.
# O destino NÃO precisa ter Node. Dentro do zip: "Abrir MARIA OPEN SERVER.cmd" (tela gráfica), maria-server.cmd e maria-chess.cmd.
# O cloudflared.exe (túnel da Cloudflare) é baixado sozinho na primeira vez que o servidor abre o túnel.
# Variáveis: NODE_VERSION (padrão: a do Node daqui)  |  NODE_WIN_ZIP=/caminho/node-win-x64.zip (usa um zip já baixado)
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VER="$(node -p "require('$ROOT/apps/server/package.json').version")"
NV="${NODE_VERSION:-$(node -p 'process.versions.node')}"
for c in unzip zip tar; do command -v "$c" >/dev/null || { echo "Falta o comando: $c  (sudo apt install unzip zip)"; exit 1; }; done
[ -n "${NODE_WIN_ZIP:-}" ] || command -v curl >/dev/null || { echo "Falta o comando: curl  (sudo apt install curl)"; exit 1; }
NAME="maria-open-$VER-windows-x64"
OUT="$ROOT/dist"; PKG="$OUT/$NAME"; TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
rm -rf "$PKG"; mkdir -p "$PKG/apps" "$PKG/packages"

ZIP="${NODE_WIN_ZIP:-}"
if [ -z "$ZIP" ]; then
  ZIP="$TMP/node-win.zip"
  echo "• Baixando o Node.js $NV para Windows…"
  curl -fL --retry 3 -o "$ZIP" "https://nodejs.org/dist/v$NV/node-v$NV-win-x64.zip" \
    || { echo "ERRO: não consegui baixar o Node para Windows. Baixe node-v$NV-win-x64.zip em nodejs.org e rode:  NODE_WIN_ZIP=caminho/do/zip sh scripts/build-windows.sh"; exit 1; }
fi
unzip -q -j -o "$ZIP" '*/node.exe' -d "$PKG" || { echo "ERRO: não achei node.exe dentro de $ZIP"; exit 1; }

for app in server chess; do
  mkdir -p "$PKG/apps/$app"
  ( cd "$ROOT/apps/$app" && tar cf - --exclude=test --exclude=test-ui --exclude=android --exclude=node_modules --exclude='*.sh' --exclude='iniciar-*' . ) | ( cd "$PKG/apps/$app" && tar xf - )
done
( cd "$ROOT/packages/shared" && tar cf - --exclude=test . ) | ( mkdir -p "$PKG/packages/shared" && cd "$PKG/packages/shared" && tar xf - )

# lançadores (fim de linha CRLF, como o Windows espera)
crlf() { sed 's/$/\r/'; }
crlf > "$PKG/maria-server.cmd" <<'S'
@echo off
rem MARIA OPEN SERVER. Uso: maria-server.cmd host ^| status ^| stop ^| help
"%~dp0node.exe" --no-warnings "%~dp0apps\server\bin\maria-server.js" %*
S
crlf > "$PKG/Abrir MARIA OPEN SERVER.cmd" <<'S'
@echo off
rem Duplo clique: abre a tela gráfica CRIAR TORNEIO no navegador.
"%~dp0node.exe" --no-warnings "%~dp0apps\server\bin\maria-server.js" app
pause
S
crlf > "$PKG/maria-chess.cmd" <<'S'
@echo off
rem MARIA OPEN CHESS (cliente): sobe o programa e abre o navegador. Feche a janela para encerrar.
set PORT=8800
start "" "http://127.0.0.1:%PORT%/"
"%~dp0node.exe" --no-warnings "%~dp0apps\chess\src\shell.js"
S
( cd "$OUT" && rm -f "$NAME.zip" && zip -qr "$NAME.zip" "$NAME" )
echo "Pronto: $OUT/$NAME.zip"
echo "No Windows: extraia o zip e dê dois cliques em \"Abrir MARIA OPEN SERVER.cmd\"."
