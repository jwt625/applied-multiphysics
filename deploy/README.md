# Deploy: outside5sigma.com/applied-multiphysics/

The static app (`apps/web`) is built with `BASE_PATH=/applied-multiphysics` and uploaded together with a small Cloudflare Worker on the blog zone. Every other path of outside5sigma.com stays on GitHub Pages. History and verification: `DevLog/DevLog-017-deploy-subroute.md`.

```
browser -> outside5sigma.com (Cloudflare zone, proxied)
             /applied-multiphysics/...  a file of the build -> static asset of the Worker: free, the script does not run
                                        banner video        -> script: bytes of a range (Safari needs them)
                                        no file             -> script: 404
             everything else                                -> GitHub Pages (unchanged)
```

Only runs of the script count against the 100,000 requests per day of the free plan. Until 2026-12-29 the Worker forwarded every file from a Pages project, so each file counted: about 250 per visit of the landing page.

| File | Purpose |
|---|---|
| `worker.js` | The script: ranges of videos, 404, other paths to the blog |
| `wrangler.toml` | Name, route, zone, folder of the static files |
| `worker.test.mjs` | Unit test: `node --test deploy/worker.test.mjs` |
| `check-local.sh` | Runs the Worker with its files in Cloudflare's runtime on this machine and checks each kind of request |
| `serve.mjs` | Small local server with the same rules (`_headers`, `_redirects`, clean URLs), for the browser checks |

Build output (`apps/web/build/`): `_headers` (every rule under `/applied-multiphysics`), `_redirects`, and the folder `applied-multiphysics/`. Limits of the free plan: 20,000 files per version, 25 MiB per file.

## 1. Worker with Git build

Cloudflare dashboard > Workers & Pages > `applied-multiphysics-route` > Settings > Build > Connect.

| Setting | Value |
|---|---|
| Repository | `applied-multiphysics` (GitHub) |
| Production branch | `release` (moved by `merge-pr.sh` when a merge raises the version; pushes to `main` build nothing) |
| Builds for other branches | off |
| Root directory | (empty: repository root) |
| Build command | `pnpm install --frozen-lockfile && BASE_PATH=/applied-multiphysics pnpm --filter ./apps/web build` |
| Deploy command | `npx wrangler@4.152.0 deploy --config deploy/wrangler.toml` |
| Build variables | `NODE_VERSION` = `24.24.0`, `PNPM_VERSION` = `10.12.4` |

Do not set `VITE_AMP_HOOKS` (test hooks). `wrangler.toml` is the source of the route; the zone's DNS record for `outside5sigma.com` must stay proxied (orange cloud).

## 2. Back to an earlier version

Dashboard > the Worker > Deployments > an earlier version > Rollback. This includes the version that forwarded to the Pages project `applied-multiphysics`, as long as that project exists.

## 3. Checks after a deploy

```
B=https://outside5sigma.com/applied-multiphysics
curl -sI $B/ | grep -iE '^(HTTP|cross-origin|content-security|cache-control)'     # 200, same-origin, require-corp, no-transform
curl -s -o /dev/null -w '%{http_code}\n' $B/nope                                  # 404
curl -s -o /dev/null -D - -H 'Range: bytes=0-99' $B/previews/banner/<a video>.mp4 | grep -iE '^(HTTP|content-range)'   # 206: this Worker, not the earlier one
curl -sI https://outside5sigma.com/ | grep -iE '^(HTTP|x-github-request-id)'      # blog untouched: 200 with x-github-request-id
```

In a browser at `https://outside5sigma.com/applied-multiphysics/`, DevTools console:

```
crossOriginIsolated                                                    // true
(await navigator.serviceWorker.ready).scope                            // "https://outside5sigma.com/applied-multiphysics/"
```

Then open `/applied-multiphysics/play/kirsch-plate`: the result plot and K_t appear (solve in the browser), Network shows no 404, Console shows no CSP violation. Reload once: still `crossOriginIsolated === true` (now served by the service worker).

## 4. Local verification

```
# from the repository root
(cd apps/web && BASE_PATH=/applied-multiphysics VITE_AMP_HOOKS=1 pnpm build)          # verification build (test hooks)
(cd apps/web && BASE_PATH=/applied-multiphysics node scripts/base-check.ts <outDir> 47417)   # deploy/serve.mjs + headless Chromium
node --test deploy/worker.test.mjs
sh deploy/check-local.sh                                                           # the Worker with its files in Cloudflare's runtime
node deploy/serve.mjs apps/web/build 47417                                         # manual look: http://127.0.0.1:47417/
```

A plain `pnpm build` (no `BASE_PATH`) gives the root build of DevLog-011 (files directly in `build/`); the screenshots and gates of `scripts/shots.ts` run on that one.

## 5. Caveats

- The service worker is scoped to `/applied-multiphysics/` and ignores requests outside it, so it does not touch the blog.
- A page that was open during a deploy may ask for code that is gone: it gets a 404 and offers to load the new version.
