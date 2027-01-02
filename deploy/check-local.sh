#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Runs the Worker with its static assets on this machine (Cloudflare's own runtime) and checks every kind of request.
# Wrangler builds the site first (wrangler.toml). Usage: sh deploy/check-local.sh [port]
cd "$(dirname "$0")" || exit 1
port=${1:-48321}; u=http://127.0.0.1:$port; b=; log=$(mktemp)
export WRANGLER_SEND_METRICS=false CI=1
pid=; stop() { [ -z "$pid" ] || { pkill -P $pid 2>/dev/null; kill $pid 2>/dev/null; wait $pid 2>/dev/null; }; pid=; }
trap 'stop; rm -f "$log"' EXIT
start() { # host name that the Worker sees
	pnpm dlx wrangler@4.152.0 dev --local --host "$1" --port "$port" --ip 127.0.0.1 > "$log" 2>&1 & pid=$!
	i=0; until curl -s -o /dev/null "$u/"; do i=$((i+1)); [ $i -lt 90 ] || { tail -20 "$log"; echo "FAIL: did not start"; exit 1; }; sleep 1; done
}
start multiphys.app
bad=0
is() { # name, path, expected status, pattern the headers must hold, [request header]
	h=$(curl -s -o /dev/null -D - ${5:+-H "$5"} "$u$2" | tr -d '\r')
	s=$(printf '%s\n' "$h" | awk 'NR==1{print $2}')
	if printf "%s" "$s" | grep -qE "^$3\$" && printf '%s\n' "$h" | grep -qiE "$4"; then echo "ok   $1"; else bad=1; echo "FAIL $1: $s"; printf '%s\n' "$h" | cut -c1-160; fi
}
js=$(curl -s "$u$b/" | grep -o "$b/_app/immutable/entry/start\.[^\"]*\.js" | head -1)
mp4=$(ls ../apps/web/static/previews/banner/*.mp4 | head -1); mp4=$b/previews/banner/${mp4##*/}
is 'landing' "$b/" 200 '^cache-control: public, max-age=0, must-revalidate, no-transform'
is 'landing is isolated' "$b/" 200 '^cross-origin-embedder-policy: require-corp$'
is 'page without .html' "$b/about" 200 '^content-type: text/html'
is 'Play page' "$b/play/kirsch-plate" 200 '^cross-origin-opener-policy: same-origin$'
is 'code is kept' "$js" 200 '^cache-control: public, max-age=31536000, immutable$'
is 'code policy' "$js" 200 "^content-security-policy: .*wasm-unsafe-eval"
is 'service worker is not kept' "$b/service-worker.js" 200 '^cache-control: no-cache$'
is 'card picture is kept a week' "$b/previews/bow-tie-antenna-result.webp?v=1" 200 '^cache-control: public, max-age=604800$'
is 'video by range' "$mp4" 206 '^content-range: bytes 0-99/' 'Range: bytes=0-99'
is 'video policy' "$mp4" 206 '^cross-origin-resource-policy: same-origin$' 'Range: bytes=0-99'
is 'missing page' "$b/nope" 404 '.'
is 'missing code' "$b/_app/immutable/nope.js" 404 '.'
stop
start outside5sigma.com
o=/applied-multiphysics
is 'former address' "$o" 302 '^location: https://multiphys.app/$'
is 'former address, query kept' "$o/workbench?sim=x" 302 '^location: https://multiphys.app/workbench\?sim=x$'
is 'former service worker is replaced' "$o/service-worker.js" 200 '^content-type: text/javascript'
is 'former address gives the version' "$o/_app/version.json" 200 '^content-type: application/json'
[ $bad = 0 ] && echo 'all good'; exit $bad
