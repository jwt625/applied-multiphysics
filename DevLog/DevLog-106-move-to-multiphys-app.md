# DevLog-106: move the site to multiphys.app

Date: 2027-01-01. Owner's request: the site moves from outside5sigma.com/applied-multiphysics/ to https://multiphys.app/. The name "applied-multiphysics" and the repository name stay.

## Decisions
- One Worker for both addresses, one build, at the root. `wrangler.toml` builds the site itself, so the build command in the dashboard cannot give it the former base path.
- The former address redirects every page to the same one (302 first, 301 later: browsers keep a 301).
- Two files still answer there: `service-worker.js` (a browser refuses a redirected worker script; versions before 0.3.16 showed stored pages first and would never leave) and `_app/version.json` (open pages of 0.3.18 ask it; their content policy blocks another origin).
- Models, settings and keys stored in the browser belong to the origin and do not come along. Owner, 2027-01-01: fine, the site is not officially released.
- Pictures and films of the README stay on files.outside5sigma.com.

## TODO
- [x] Worker, its unit test, check in Cloudflare's runtime
- [x] Root build, base check
- [x] Returning visitor of 0.3.18 and of 0.3.15
- [x] Rebase on 0.3.18, version 0.3.19
- [x] Live check of both addresses and the blog
- [x] Homepage link of the repository
- [x] Project link of the blog (other repository)
- [x] www.multiphys.app leads to multiphys.app: Worker `multiphys-www`, `deploy/www/`
- [ ] 301 instead of 302 in `deploy/worker.js`, in the first release after 2027-01-08 (owner agreed, 2027-01-01)

## Progress
- 2027-01-01 21:11: unit test 16 of 16; base check 27 of 27 on the root build of 0.3.17; 16 requests right in Cloudflare's runtime.
- 2027-01-01 21:13: returning visitors, with real builds: 0.3.18 gets to the new address on the first visit, 0.3.15 on the second; old worker and files gone in both.
- 2027-01-01 21:22: on 0.3.18 as 0.3.19: types, 2230 quick tests and 27 browser checks passed.
- 2027-01-01 21:45: 0.3.19 live, but with the files below /applied-multiphysics: the build command in wrangler.toml ran from the repository root at Cloudflare, went one folder too far up, and pnpm ended there without an error. Repaired in 0.3.20: goes to the root by name and stops without an index.html; tried with Cloudflare's own two commands in order.
- 2027-01-01 21:58: 0.3.20 live. Both addresses, headers, 404, video ranges and the blog are right; two models solved on the live site; an old link with query and # arrives at the same page; page isolated after a reload from its service worker.
- 2027-01-01 22:14: www.multiphys.app answers 301 to the same page of multiphys.app; project link of the blog changed.
