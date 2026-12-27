"""Runs a resumable stage row by row, one Node process per row; stops a row above 1.8 GB or 10 minutes.
From the repo root: uv run --no-project python DevLog/research/paper-pool/runs/guo1990/guard.py <stage> [seconds]"""
import json
import pathlib
import subprocess
import sys
import time

H = pathlib.Path(__file__).parent
stage = sys.argv[1]
budget = float(sys.argv[2]) if len(sys.argv) > 2 else 1e9
DISC = ["32 x 6 x 2", "48 x 4 x 2", "48 x 6 x 2", "48 x 10 x 2", "72 x 6 x 3"]
LABELS = ["rod 3 x 6 x 6", "rod 6 x 6 x 12", "rod 10 x 10 x 20", "rod full height 6 x 6 x 24"] + ["disc " + m for m in DISC]
log = H / ("guard-" + stage + ".json")
stopped = json.loads(log.read_text()) if log.exists() else []
start = time.time()
while time.time() - start < budget:
    t0, peak, why = time.time(), 0, None
    skip = [s["row"] for s in stopped]
    p = subprocess.Popen(["nice", "-n", "10", "node", "--max-old-space-size=1536", str(H / "run.ts"), stage, *skip],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    while p.poll() is None:
        r = subprocess.run(["ps", "-o", "rss=", "-p", str(p.pid)], capture_output=True, text=True).stdout.strip()
        peak = max(peak, int(r or 0) // 1024)
        why = "memory" if peak > 1716 else "time" if time.time() - t0 > 590 else None
        if why:
            p.terminate()
            break
        time.sleep(0.5)
    out = p.stdout.read()
    print(out.strip().splitlines()[:1], "sampled peak MiB", peak, why or "", flush=True)
    if why:
        done = {r["case"] for r in json.loads((H / ("results-" + stage + ".json")).read_text())["rows"]}
        row = next(x for x in LABELS if x not in done and x not in skip)
        stopped.append({"row": row, "stopped_by": why, "peak_MiB": peak})
        log.write_text(json.dumps(stopped, indent=1) + "\n")
    elif "complete" in out:
        print("complete")
        break
    elif p.returncode:
        raise SystemExit("run failed")
