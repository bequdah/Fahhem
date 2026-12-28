#!/usr/bin/env bash
# Run from repository root with the authenticated synthetic CI environment.
set -euo pipefail
origin="http://127.0.0.1:${FAHHEM_HTTP_PORT:-8080}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl --fail --silent --show-error --max-time 15 "$origin/" > "$tmp/index.html"
asset="$(python3 - "$tmp/index.html" <<'PY'
import re, sys
from pathlib import Path
html = Path(sys.argv[1]).read_text()
assert '<div id="root">' in html, 'React root missing'
match = re.search(r'src="(/assets/[^"]+\.js)"', html)
assert match, 'Built JS asset missing'
print(match.group(1))
PY
)"
curl --fail --silent --show-error --max-time 15 "$origin$asset" > "$tmp/bundle.js"
test -s "$tmp/bundle.js"
echo 'PASS: Nginx serves Vite production HTML and JS'

# PDF.js uses a separately bundled ES-module worker (.mjs). HTTP 200 alone
# is not enough: browsers enforce a JavaScript MIME type for module workers.
worker="$(docker compose exec -T frontend sh -c 'set -- /usr/share/nginx/html/assets/pdf.worker*.mjs; test "$#" -eq 1 && test -f "$1" && basename "$1"')"
curl --fail --silent --show-error --max-time 15 -D "$tmp/worker-headers.txt" -o "$tmp/pdf-worker.mjs" "$origin/assets/$worker"
test -s "$tmp/pdf-worker.mjs"
if ! grep -Eiq '^content-type:[[:space:]]*(application|text)/javascript([[:space:];]|$)' "$tmp/worker-headers.txt"; then
  echo 'FAIL: PDF.js worker is not served with a JavaScript Content-Type'
  cat "$tmp/worker-headers.txt"
  exit 1
fi
echo 'PASS: PDF.js module worker is served with JavaScript MIME type'

curl --fail --silent --show-error --max-time 15 "$origin/api/health" | python3 -c 'import json,sys; data=json.load(sys.stdin); assert data["status"]=="ok" and data["service"]=="fahhem-api" and data["cacheBackend"]=="local"'
echo 'PASS: same-origin API proxy and backend health'

status="$(curl --silent --show-error --max-time 15 -o "$tmp/unauthorized.json" -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$origin/api/explain")"
test "$status" = 401
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["error"]' "$tmp/unauthorized.json"
echo 'PASS: production authentication rejects unsigned requests (no provider call)'
for path in access explorer; do
  status="$(curl --silent --show-error --max-time 15 -o /dev/null -w '%{http_code}' "$origin/api/admin/$path")"
  test "$status" = 401
done
echo 'PASS: owner documentation endpoints reject unsigned requests'

# The backend should run as a non-root user and have a writable persistent local cache.
docker compose exec -T backend node -e 'if(process.getuid()===0)process.exit(1);require("fs").writeFileSync("/app/cache/.ci-volume-check","fahhem",{mode:0o600})'
docker compose exec -T frontend sh -c 'test "$(id -u)" != 0'
docker compose down
docker compose up -d --wait --wait-timeout 90
docker compose exec -T backend node -e 'const fs=require("fs"),p="/app/cache/.ci-volume-check";if(fs.readFileSync(p,"utf8")!=="fahhem")process.exit(1);fs.unlinkSync(p)'
echo 'PASS: non-root containers and writable cache survives container recreation'

curl --fail --silent --show-error --max-time 15 "$origin/api/health" > /dev/null
echo 'PASS: stack remains healthy after recreation'
