#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# checks-passed.sh <pr> [<commit>]: exit 0 only if the head of the pull request (the given commit) has at least one check
# and every check ended with success. Cancelled, skipped, timed out, unfinished or absent: exit 1, with the names.
# `gh pr checks` cannot decide this: it exits 0 when a job was cancelled. Reads only, changes nothing.
set -u
j=$(gh pr view "$1" --json headRefOid,statusCheckRollup) || { echo "stop: the checks of PR $1 cannot be read"; exit 1; }
printf '%s' "$j" | node -e '
	const j = JSON.parse(require("fs").readFileSync(0, "utf8")), head = process.argv[1], all = j.statusCheckRollup ?? [];
	const stop = (t) => { console.log(`stop: ${t}`); process.exit(1); };
	if (head && j.headRefOid !== head) stop(`the head of the pull request is ${j.headRefOid}, not ${head}`);
	if (!all.length) stop("no check reported");
	// a check run has a conclusion ("" until it ends), a commit status a state
	const bad = all.map((c) => [c.name ?? c.context ?? "unnamed", c.conclusion || c.state || c.status || "no result"]).filter(([, r]) => r !== "SUCCESS");
	if (bad.length) stop(bad.map(([n, r]) => `${n} ${r.toLowerCase()}`).join(", "));
	console.log(`all ${all.length} checks passed: ${all.map((c) => c.name ?? c.context).join(", ")}`);
' "${2:-}"
