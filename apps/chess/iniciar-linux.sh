#!/bin/sh
# MARIA OPEN CHESS — inicialização no Linux (sem Termux). Requer Node.js 22.5 ou superior.
# Ao receber Ctrl+C, SIGTERM ou SIGHUP, o processo Node do shell também é encerrado (sem processo órfão).
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js não encontrado. Instale em https://nodejs.org/ (versão 22.5 ou superior)."; exit 1
fi
if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)'; then
  echo "É preciso Node.js 22.5 ou superior (versão atual: $(node -v))."; exit 1
fi
PORT="${PORT:-8800}"
PID=""
cleanup() {
  if [ -n "$PID" ]; then kill "$PID" 2>/dev/null; wait "$PID" 2>/dev/null; fi
  exit 0
}
trap cleanup INT TERM HUP
PORT="$PORT" node --no-warnings src/shell.js &
PID=$!
sleep 1
URL="http://127.0.0.1:$PORT/"
(xdg-open "$URL" >/dev/null 2>&1) || echo "Abra $URL no navegador."
echo "MARIA OPEN CHESS em $URL — pressione Ctrl+C para encerrar."
wait "$PID"
