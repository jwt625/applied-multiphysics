"""Compare published measured records with the frozen blind runs, and with new solves if given. Reads only.
Usage, from the repo root:
  uv run --no-project python .claude/skills/release-site/scripts/check-measured.py <clean tree> MEAS-046,MEAS-049 [<folder with <case>.json of cli.ts --json>]
Prints per case: graded values, verdicts, largest relative difference, and lines of RESULT.md about remembered values,
to be read beside the known issue. Exit 1 on a difference in reference, verdict, limit or number of values, or a missing run."""
import glob, json, os, re, sys

tree, cases, solves = sys.argv[1], sys.argv[2].split(","), sys.argv[3] if len(sys.argv) > 3 else None
RUNS = "DevLog/research/paper-pool/runs"
rel = lambda a, b: 0.0 if a == b else abs(a - b) / max(abs(a), abs(b))
bad = 0


def fault(*what):
    global bad
    bad += 1
    print("  FAULT", *what)


def frozen(doi):
    """The first attempt that was compared: later ones are not blind. Found by the DOI (or citation) in its RESULT.md."""
    for f in sorted(glob.glob(f"{RUNS}/*/attempt-*/RESULT.md")):
        d = os.path.dirname(f)
        if doi and doi.lower() in open(f).read().lower() and os.path.exists(f"{d}/comparison.json"):
            return d
    return None


def limit_ok(frozen_limit, shown):
    n = re.match(r"[\d.eE+-]+", shown or "")
    if not frozen_limit or not n:
        return True  # ranges and signs: compare by hand
    want = frozen_limit["rel"] * 100 if "rel" in frozen_limit else frozen_limit.get("abs")
    return want is None or rel(float(n[0]), want) < 1e-9


for case in cases:
    rec = json.load(open(f"{tree}/eval/measured/{case}.json"))
    graded = [t for t in rec["targets"] if t["gated"]]
    print(case, "graded", len(graded), "pass", sum(t["status"] == "pass" for t in graded), "miss", sum(t["status"] == "fail" for t in graded))
    run = frozen(rec["doi"] or rec["citation"])
    if not run:
        fault("no frozen run found by DOI: compare by hand")
    else:
        rows = [r for r in json.load(open(f"{run}/comparison.json"))["rows"] if r["gated"]]
        left, top = list(rows), 0.0
        for t in graded:
            hit = next((r for r in left if r["id"] == t["id"]), None) or next(
                (r for r in left if r["reference"] is not None and t["measured"] is not None and rel(r["reference"], t["measured"]) < 1e-9 and rel(r["simulated"], t["simulated"]) < 5e-3), None)
            if not hit:
                fault("not in the frozen run:", t["id"])
                continue
            left.remove(hit)
            top = max(top, rel(hit["simulated"], t["simulated"]))
            if hit["reference"] != t["measured"]: fault("reference", t["id"], hit["reference"], t["measured"])
            if hit["status"] != t["status"]: fault("verdict", t["id"], hit["status"], t["status"])
            if not limit_ok(hit["limit"], t["limit"]): fault("limit", t["id"], hit["limit"], t["limit"])
        for r in left: fault("frozen value missing in the record:", r["id"], r["status"])
        print(f"  frozen run {os.path.relpath(run, RUNS)}: largest difference {top:.1e}{'  (over 1e-3: must be explained)' if top > 1e-3 else ''}")
        for line in open(f"{run}/RESULT.md"):
            if re.search(r"remember|not (strictly|fully) blind|partly blind", line, re.I): print("  RUN SAYS:", line.strip()[:400])
        print("  PAGE SAYS:", rec["known_issue"])
    if solves:
        text = open(f"{solves}/{case}.json").read()
        new = {t["target"]: t for t in json.loads(text[text.index("{"):])["results"][0]["targets"]}
        top = 0.0
        for t in graded:
            if t["simulated"] is None: continue
            x = new.get(t["id"])
            if not x or not isinstance(x.get("value"), (int, float)): fault("not solved:", t["id"]); continue
            top = max(top, rel(x["value"], t["simulated"]))
            if x["status"] != t["status"]: fault("verdict of the new solve", t["id"], x["status"], t["status"])
        print(f"  solved again: largest difference {top:.1e}")
print("faults", bad)
sys.exit(1 if bad else 0)
