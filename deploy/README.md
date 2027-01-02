# Deploy: multiphys.app

The static app (`apps/web`) is built at the root and uploaded together with a small Cloudflare Worker. The same Worker answers the former address outside5sigma.com/applied-multiphysics (until 0.3.18); every other path of outside5sigma.com stays on GitHub Pages. History: `DevLog/DevLog-106-move-to-multiphys-app.md`, before that `DevLog/DevLog-017-deploy-subroute.md`.

```
browser -> multiphys.app (custom domain of the Worker)
             a file of the build      -> static asset: free, the script does not run
             banner video             -> script: bytes of a range (Safari needs them)
             no file                  -> script: 404
browser -> outside5sigma.com/applied-multiphysics...
             service-worker.js        -> script: a worker that removes itself and the files it kept
             _app/version.json        -> script: the version of the site, so that open pages offer the new one
             any other path           -> script: 302 to the same path of multiphys.app
           the rest of the blog       -> GitHub Pages (unchanged)
```

The redirects are temporary (302) at first, because browsers keep a permanent one (301). Models, settings and keys that a browser stored at the former address do not come along.

Only runs of the script count against the 100,000 requests per day of the free plan.

| File | Purpose |
|---|---|
| `worker.js` | The script: ranges of videos, 404, other paths to the blog |
| `wrangler.toml` | Name, route, zone, folder of the static files |
| `worker.test.mjs` | Unit test: `node --test deploy/worker.test.mjs` |
| `check-local.sh` | Runs the Worker with its files in Cloudflare's runtime on this machine and checks each kind of request |
| `moved-check.mts` | A visitor of the former address after the move, in a browser |
| `www/` | A Worker of its own that leads www.multiphys.app to multiphys.app. By hand, only when it changes: `npx wrangler@4.152.0 deploy --config deploy/www/wrangler.toml` |
| `serve.mjs` | Small local server with the same rules (`_headers`, `_redirects`, clean URLs), for the browser checks |

Build output (`apps/web/build/`): the files of the site and `_headers`. Limits of the free plan: 20,000 files per version, 25 MiB per file.

## 1. Worker with Git build

Cloudflare dashboard > Workers & Pages > `applied-multiphysics-route` > Settings > Build > Connect.

| Setting | Value |
|---|---|
| Repository | `applied-multiphysics` (GitHub) |
| Production branch | `release` (moved by `merge-pr.sh` when a merge raises the version; pushes to `main` build nothing) |
| Builds for other branches | off |
| Root directory | (empty: repository root) |
| Build command | `pnpm install --frozen-lockfile` (the deploy command builds the site, see `[build]` in `wrangler.toml`) |
| Deploy command | `npx wrangler@4.152.0 deploy --config deploy/wrangler.toml` |
| Build variables | `NODE_VERSION` = `24.24.0`, `PNPM_VERSION` = `10.12.4` |

Do not set `VITE_AMP_HOOKS` (test hooks). `wrangler.toml` is the source of both addresses; Cloudflare makes the DNS record and certificate of `multiphys.app`. The DNS record of `outside5sigma.com` must stay proxied (orange cloud).

## 2. Back to an earlier version

Dashboard > the Worker > Deployments > an earlier version > Rollback. This includes the version that forwarded to the Pages project `applied-multiphysics`, as long as that project exists.

## 3. Checks after a deploy

```
B=https://multiphys.app; O=https://outside5sigma.com/applied-multiphysics
curl -sI $B/ | grep -iE '^(HTTP|cross-origin|content-security|cache-control)'     # 200, same-origin, require-corp, no-transform
curl -s -o /dev/null -w '%{http_code}\n' $B/nope                                  # 404
curl -s -o /dev/null -D - -H 'Range: bytes=0-99' $B/previews/banner/<a video>.mp4 | grep -iE '^(HTTP|content-range)'   # 206
curl -sI "$O/workbench?sim=kirsch-plate" | grep -iE '^(HTTP|location)'            # 302 to the same page of multiphys.app
curl -s $O/service-worker.js | grep unregister                                    # the worker that removes itself
curl -s $O/_app/version.json                                                      # as $B/_app/version.json
curl -sI https://outside5sigma.com/ | grep -iE '^(HTTP|x-github-request-id)'      # blog untouched: 200 with x-github-request-id
```

In a browser at `https://multiphys.app/play/kirsch-plate`: the result plot and K_t appear, no 404, no CSP violation, `crossOriginIsolated === true`, also after a reload.

## 4. Local verification

```
# from the repository root
(cd apps/web && VITE_AMP_HOOKS=1 pnpm build)                         # verification build (test hooks)
(cd apps/web && node scripts/base-check.ts <outDir> 47417)           # deploy/serve.mjs + headless Chromium
node --test deploy/worker.test.mjs
sh deploy/check-local.sh                                             # builds the site, then the Worker with its files in Cloudflare's runtime
node deploy/moved-check.mts <build of 0.3.18> apps/web/build 47433   # a returning visitor of the former address
node deploy/serve.mjs apps/web/build 47417                           # manual look: http://127.0.0.1:47417/
```

`BASE_PATH=/name` still gives a build for a path below a domain.

## 5. Caveats

- A rollback to a version before the move serves the site at the former address only.
- A page that was open during a deploy may ask for code that is gone: it gets a 404 and offers to load the new version.
