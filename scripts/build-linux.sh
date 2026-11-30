#!/bin/sh
# Gera o pacote executável para Linux (x86_64 ou arm64): Node.js embutido + servidor + cliente.
# O resultado roda sem Node instalado: ./maria-server host   e   ./maria-chess
# Requer: Node.js 22.5+ neste computador (o binário dele é copiado para o pacote), tar e sh.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VER="$(node -p "require('$ROOT/apps/server/package.json').version")"
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)' \
  || { echo "Preciso do Node.js 22.5 ou superior para montar o pacote (atual: $(node -v))."; exit 1; }
ARCH="$(uname -m)"; case "$ARCH" in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; esac
NAME="maria-open-$VER-linux-$ARCH"
OUT="$ROOT/dist"; PKG="$OUT/$NAME"
rm -rf "$PKG"; mkdir -p "$PKG/apps" "$PKG/packages"

cp "$(command -v node)" "$PKG/node"
for app in server chess; do
  mkdir -p "$PKG/apps/$app"
  ( cd "$ROOT/apps/$app" && tar cf - --exclude=test --exclude=android --exclude=node_modules --exclude='*.cmd' --exclude='iniciar-*' . ) | ( cd "$PKG/apps/$app" && tar xf - )
done
( cd "$ROOT/packages/shared" && tar cf - --exclude=test . ) | ( mkdir -p "$PKG/packages/shared" && cd "$PKG/packages/shared" && tar xf - )

cat > "$PKG/maria-server" <<'S'
#!/bin/sh
# MARIA OPEN SERVER (Linux). Uso: ./maria-server host | status | stop | help
D="$(cd "$(dirname "$0")" && pwd)"
exec "$D/node" --no-warnings "$D/apps/server/bin/maria-server.js" "$@"
S
cat > "$PKG/maria-chess" <<'S'
#!/bin/sh
# MARIA OPEN CHESS (Linux): sobe o cliente e abre o navegador. Ctrl+C encerra.
D="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-8800}"; PID=""
cleanup() { [ -n "$PID" ] && { kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null; }; exit 0; }
trap cleanup INT TERM HUP
PORT="$PORT" "$D/node" --no-warnings "$D/apps/chess/src/shell.js" &
PID=$!
sleep 1
URL="http://127.0.0.1:$PORT/"
(xdg-open "$URL" >/dev/null 2>&1) || echo "Abra $URL no navegador."
echo "MARIA OPEN CHESS em $URL — Ctrl+C para encerrar."
wait "$PID"
S
chmod +x "$PKG/maria-server" "$PKG/maria-chess" "$PKG/node"
( cd "$OUT" && tar czf "$NAME.tar.gz" "$NAME" )
echo "Pronto: $OUT/$NAME.tar.gz"
echo "Instalar: tar xzf $NAME.tar.gz && cd $NAME && ./maria-server host"
