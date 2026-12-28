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

curl --fail --silent --show-error --max-time 15 "$origin/api/health" | python3 -c 'import json,sys; data=json.load(sys.stdin); assert data["status"]=="ok" and data["service"]=="fahhem-api" and data["cacheBackend"]=="local"'
echo 'PASS: same-origin API proxy and backend health'

status="$(curl --silent --show-error --max-time 15 -o "$tmp/unauthorized.json" -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' "$origin/api/explain")"
test "$status" = 401
python3 -c 'import json,sys; assert json.load(open(sys.argv[1]))["error"]' "$tmp/unauthorized.json"
echo 'PASS: production authentication rejects unsigned requests (no provider call)'

# The backend should run as a non-root user and have a writable persistent local cache.
docker compose exec -T backend node -e 'if(process.getuid()===0)process.exit(1);require("fs").writeFileSync("/app/cache/.ci-volume-check","fahhem",{mode:0o600})'
docker compose exec -T frontend sh -c 'test "$(id -u)" != 0'
docker compose down
docker compose up -d --wait --wait-timeout 90
docker compose exec -T backend node -e 'const fs=require("fs"),p="/app/cache/.ci-volume-check";if(fs.readFileSync(p,"utf8")!=="fahhem")process.exit(1);fs.unlinkSync(p)'
echo 'PASS: non-root containers and writable cache survives container recreation'

curl --fail --silent --show-error --max-time 15 "$origin/api/health" > /dev/null
echo 'PASS: stack remains healthy after recreation'
