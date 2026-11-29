#!/bin/sh
# MARIA OPEN SERVER — hospedagem no Linux (sem Termux). Requer Node.js 22.5 ou superior.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js não encontrado (22.5 ou superior)."; exit 1; }
exec node --no-warnings bin/maria-server.js host
