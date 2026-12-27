# /// script
# requires-python = ">=3.11"
# dependencies = ["requests"]
# ///
"""Resumable, slow downloader for the literature pilot.

  uv run tools/literature/fetch.py --list            what is done, waiting, failed
  uv run tools/literature/fetch.py --only ID [ID]    fetch these papers, then stop
  uv run tools/literature/fetch.py                   work through the queue
  uv run tools/literature/fetch.py --queue next-queue.csv ...   another queue of the same folder

The queue is DevLog/research/source-scouting/pilot-queue.csv, re-read before every
request. Block B rows are active in rank order up to the quota of their topic, so the
next row of the random order replaces one that has no usable open copy.
A paper is listed in manifest.jsonl only once its files and text are complete.
"""

from __future__ import annotations

import argparse
import csv
import fcntl
import hashlib
import json
import re
import subprocess
import sys
import threading
import time
import unicodedata
import zipfile
from concurrent.futures import FIRST_COMPLETED, Future, ThreadPoolExecutor, wait
from pathlib import Path
from urllib.parse import unquote, urlparse

from hosts import HOSTS, MAX_BYTES, ROOT, STORE, DiskLow, Failed, Refused, blocked, final_link, get, host_key, now, ready_in

QUEUE = ROOT / "DevLog" / "research" / "source-scouting" / "pilot-queue.csv"
MANIFEST = STORE / "manifest.jsonl"
FAILURES = STORE / "failures.jsonl"
PARTIAL = STORE / ".partial"
QUARANTINE = STORE / ".quarantine"
QUOTA = {"package mechanics": 10, "thermal": 8, "electrical": 8, "material data": 8}
DATA_TYPES = {".csv", ".txt", ".tsv", ".dat", ".xlsx", ".xls", ".md", ".pdf", ".json"}
WORKERS = 3  # connections at most; a deposit with many files keeps one busy
write_lock = threading.Lock()


def log(text: str) -> None:
    print(f"{now()} {text}", flush=True)


def lines(path: Path) -> list[dict]:
    return [json.loads(x) for x in path.read_text().splitlines() if x] if path.exists() else []


def append(path: Path, row: dict) -> None:
    with write_lock, open(path, "a") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def queue(path: Path) -> list[dict]:
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def active(rows: list[dict], done: set[str], failed: set[str]) -> list[dict]:
    """Rows still to fetch. A failed row is not tried again (delete its line in failures.jsonl to retry)."""
    out, used = [], dict.fromkeys(QUOTA, 0)
    for r in sorted(rows, key=lambda r: (r["block"], int(r["rank"] or 0))):
        pid = r["paper_id"]
        if pid in failed:
            continue
        if r["block"] == "B":
            if used[r["topic"]] >= QUOTA[r["topic"]]:
                continue
            used[r["topic"]] += 1
        if pid not in done:
            out.append(r)
    return out


def squeeze(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).lower()
    return re.sub(r"[^a-z0-9]", "", text)


def title_found(title: str, text: str) -> bool:
    body = squeeze(text)
    if squeeze(title) in body:
        return True
    words = {squeeze(w) for w in re.split(r"[\s\-/]+", title)}
    words = {w for w in words if len(w) >= 4}
    return bool(words) and sum(w in body for w in words) >= 0.8 * len(words)


def extract(pdf: Path) -> tuple[int, str, list[str]]:
    info = subprocess.run(["pdfinfo", pdf], capture_output=True, text=True, errors="replace")
    m = re.search(r"^Pages:\s+(\d+)", info.stdout, re.MULTILINE)
    if not m:
        raise Failed("pdfinfo cannot read the file")
    raw = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, errors="replace").stdout
    pages = raw.split("\f")[: int(m[1])]
    text = "\n".join(f"=== page {i} ===\n{p}" for i, p in enumerate(pages, 1))
    return int(m[1]), text, pages


def fetch(row: dict) -> None:
    pid, folder = row["paper_id"], STORE / row["paper_id"]
    base = {k: row[k] or "N/A" for k in ("paper_id", "seed", "topic", "block", "doi", "title", "note")}
    PARTIAL.mkdir(parents=True, exist_ok=True)
    final = row["final"]
    try:
        if row["kind"] == "data":
            record = fetch_data(row, folder)
        else:
            pdf = folder / "paper.pdf"
            tmp = PARTIAL / f"{pid}.pdf"
            if not pdf.exists():
                _, final = get(row["final"], tmp, accept="application/pdf,*/*;q=0.8")
            source = pdf if pdf.exists() else tmp
            with open(source, "rb") as f:
                if b"%PDF-" not in f.read(1024):
                    raise Failed("not a PDF")
            pages, text, by_page = extract(source)
            has_text = len(squeeze("".join(by_page[:5]))) > 200
            checked = "automatic" if title_found(row["expect_title"] or row["title"], "".join(by_page[:4])) else ""
            checked = checked or row["title_checked_by_eye"]
            if not checked:
                target = QUARANTINE / pid
                target.mkdir(parents=True, exist_ok=True)
                source.rename(target / "paper.pdf")
                raise Failed("title not found on the first pages" if has_text else "no text layer: look at the pages")
            folder.mkdir(exist_ok=True)
            if source is tmp:
                tmp.rename(pdf)
            (folder / "text.txt").write_text(text)
            record = {"pages": pages, "bytes": pdf.stat().st_size,
                      "sha256": hashlib.sha256(pdf.read_bytes()).hexdigest(),
                      "text_layer": has_text, "title_checked": checked, "files": ["paper.pdf", "text.txt"]}
    except (Failed, Refused) as e:
        status = "refused" if isinstance(e, Refused) else "failed"
        append(FAILURES, base | {"link": row["link"], "host": host_key(final), "utc": now(), "status": status, "why": str(e)})
        log(f"{status:8} {pid}: {e}")
        return
    append(MANIFEST, base | {"link": row["link"], "host": host_key(final), "licence": row["licence"] or "N/A",
                             "utc": now(), "status": "ok"} | record)
    log(f"ok       {pid}: {record['pages']} pages, {record['bytes'] / 1e6:.1f} MB")


def fetch_data(row: dict, folder: Path) -> dict:
    """A data deposit: measured tables and readme files only, never model files."""
    target = folder / "data"
    target.mkdir(parents=True, exist_ok=True)
    files, digest = [], hashlib.sha256()
    for item in row["link"].split():
        url, _, name = item.partition("#")
        name = Path(unquote(name or urlparse(url).path)).name
        if Path(name).suffix.lower() not in DATA_TYPES | {".zip"}:
            raise Failed(f"file type not allowed: {name}")
        if not (target / name).exists():
            tmp = PARTIAL / f"{row['paper_id']}-{name}"
            get(url, tmp)
            if name.endswith(".zip"):
                files += unpack(tmp, target)
                tmp.unlink()
                continue
            tmp.rename(target / name)
        files.append(f"data/{name}")
    if not files:
        raise Failed("no measured table or readme in the deposit")
    for f in sorted(files):
        digest.update((folder / f).read_bytes())
    return {"pages": None, "bytes": sum((folder / f).stat().st_size for f in files), "sha256": digest.hexdigest(),
            "text_layer": None, "title_checked": "landing page", "files": files}


def unpack(archive: Path, target: Path) -> list[str]:
    """Keep only the allowed file types; the archive itself is not kept."""
    if not zipfile.is_zipfile(archive):
        raise Failed("not a zip archive")
    kept, total = [], 0
    with zipfile.ZipFile(archive) as z:
        for m in z.infolist():
            name = re.sub(r"[^\w.() -]+", "_", m.filename)
            if m.is_dir() or "__MACOSX" in name or Path(name).suffix.lower() not in DATA_TYPES:
                continue
            total += m.file_size
            if total > MAX_BYTES:
                raise Failed("tables larger than 150 MB")
            (target / name).write_bytes(z.read(m))
            kept.append(f"data/{name}")
    return kept


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--list", action="store_true")
    p.add_argument("--only", nargs="+", metavar="ID", default=[])
    p.add_argument("--queue", default=QUEUE.name, metavar="FILE")
    a = p.parse_args()
    source = QUEUE.with_name(Path(a.queue).name)

    def todo() -> list[dict]:
        done, failed = ({r["paper_id"] for r in lines(f)} for f in (MANIFEST, FAILURES))
        rows = active(queue(source), done, failed)
        return [r for r in rows if r["paper_id"] in a.only] if a.only else rows

    if a.list:
        for r in todo():
            print("waiting ", r["paper_id"], host_key(r["link"]))
        for r in lines(FAILURES):
            print(f"{r['status']:8}", r["paper_id"], r["host"], r["why"])
        print(f"done {len(lines(MANIFEST))}, waiting {len(todo())}, failed or refused {len(lines(FAILURES))}")
        return

    HOSTS.mkdir(parents=True, exist_ok=True)
    guard = open(HOSTS / "fetch.lock", "w")
    try:
        fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("another fetch.py is running")

    served: dict[str, float] = {}
    running: dict[Future, tuple[str, str]] = {}
    with ThreadPoolExecutor(WORKERS) as pool:
        while True:
            for f in [f for f in running if f.done()]:
                del running[f]
                if isinstance(f.exception(), DiskLow):
                    sys.exit(f"stopped: {f.exception()}")
                f.result()
            busy = {h for h, _ in running.values()}
            ids = {i for _, i in running.values()}
            rows = [r for r in todo() if r["paper_id"] not in ids]
            if not rows and not running:
                break
            by_host: dict[str, dict] = {}
            for r in rows:
                try:
                    r["final"] = final_link(r["link"])
                except (Failed, Refused):
                    r["final"] = r["link"]  # the redirect then waits for its own host
                by_host.setdefault(host_key(r["final"]), r)
            for h in by_host:
                served.setdefault(h, time.time())
            # Another script may keep taking a host's turn: after 90 s, go and wait in its line.
            ready = [h for h in by_host if h not in busy and (blocked(h) or ready_in(h) <= 0 or time.time() - served[h] > 90)]
            for h in sorted(ready, key=lambda h: served.get(h, 0.0))[: WORKERS - len(running)]:
                served[h] = time.time()
                running[pool.submit(fetch, by_host[h])] = (h, by_host[h]["paper_id"])
            if running:
                wait(running, timeout=2, return_when=FIRST_COMPLETED)
            else:
                time.sleep(2)
    log("queue finished")


if __name__ == "__main__":
    main()
