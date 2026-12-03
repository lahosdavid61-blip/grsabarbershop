#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if curl -fsS --max-time 3 http://127.0.0.1:3000/sr >/dev/null 2>&1; then
  exit 0
fi
log=/tmp/grsa-preview.log
nohup npm run start -- --hostname 127.0.0.1 --port 3000 >"$log" 2>&1 </dev/null &
server=$!
for ((attempt = 0; attempt < 60; attempt++)); do
  if curl -fsS --max-time 2 http://127.0.0.1:3000/sr >/dev/null 2>&1; then
    echo "Grša preview is ready on http://localhost:3000"
    exit 0
  fi
  kill -0 "$server" 2>/dev/null || break
  sleep 1
done
cat "$log" >&2
exit 1
