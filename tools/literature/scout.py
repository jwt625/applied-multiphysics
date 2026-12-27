# /// script
# requires-python = ">=3.11"
# dependencies = ["requests", "pyyaml"]
# ///
"""Find the next papers: harvest metadata, score it, read it, and only then download.

  uv run tools/literature/scout.py harvest [source ...]   ask the free APIs (answers cached, resumable)
  uv run tools/literature/scout.py refs                   authors and reference lists of our usable papers (Crossref)
  uv run tools/literature/scout.py people                 write scout-people.csv from those authors
  uv run tools/literature/scout.py score                  score all, write scout-scored.csv
  uv run tools/literature/scout.py test                   run the filter on papers already graded
  uv run tools/literature/scout.py show TOPIC [N [SKIP]]  print titles and abstracts above the cut, unread first
  uv run tools/literature/scout.py dropped N              print a random sample of what the filter dropped
  uv run tools/literature/scout.py look ID [ID]           fetch the open copy of unsure papers, list lines with dimensions
  uv run tools/literature/scout.py queue [N]              put papers marked keep into next-queue.csv (N rows in all, default 60);
                                                          then: fetch.py --queue next-queue.csv
  uv run tools/literature/scout.py listing                write next-set.csv from the verdicts, the queue and the manifest

Settings: scout.toml. People and labs: scout-people.csv. Verdicts of the reader:
DevLog/research/source-scouting/scout-verdicts.csv (key, verdict keep|reject|unsure, priority, read, reason, physics, runnable).
Nothing is downloaded before a verdict. Abstracts stay under references/multiphysics/.queries (not tracked).
"""

from __future__ import annotations

import csv
import hashlib
import json
import random
import re
import subprocess
import sys
import tomllib
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

import yaml
from draw_block_b import cached, hal_link, norm, row, surname
from hosts import (
    LEAVE_ALONE,
    LEAVE_ALONE_FULL,
    ROOT,
    STORE,
    Failed,
    Refused,
    blocked,
    get,
    host_key,
)

HERE = Path(__file__).parent
CONF = tomllib.loads((HERE / "scout.toml").read_text())
TOPICS = CONF["topics"]
SCOUT = ROOT / "DevLog" / "research" / "source-scouting"
POOL = ROOT / "DevLog" / "research" / "paper-pool"
PEOPLE = HERE / "scout-people.csv"
VERDICTS = SCOUT / "scout-verdicts.csv"
SCORED = STORE / ".queries" / "scout-scored.jsonl"
MANUAL = SCOUT / "scout-manual.csv"
QUEUE = SCOUT / "next-queue.csv"


def cache_name(name: str, text: str) -> str:
    """Changes with the query, so an edited query is asked again."""
    return f"scout-{name}-{hashlib.sha1(text.encode()).hexdigest()[:8]}"


# ---- sources ----

def arxiv(topic, q):
    x = cached(cache_name(f"arxiv-{topic}", q), "https://export.arxiv.org/api/query",
               {"search_query": q, "start": 0, "max_results": 200, "sortBy": "relevance", "sortOrder": "descending"})
    ns = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom"}
    for e in ET.fromstring(x).findall("a:entry", ns):
        aid = re.sub(r"v\d+$", "", e.find("a:id", ns).text.split("/abs/")[-1])
        doi, venue, cls = e.find("x:doi", ns), e.find("x:journal_ref", ns), e.find("x:primary_category", ns)
        who = [a.find("a:name", ns).text for a in e.findall("a:author", ns)]
        r = row("arXiv", topic, e.find("a:title", ns).text, e.find("a:summary", ns).text, doi.text if doi is not None else f"10.48550/arxiv.{aid}",
                f"https://arxiv.org/pdf/{aid}", who, e.find("a:published", ns).text, ident=aid)
        yield r | {"authors": who, "labs": [t.text or "" for t in e.findall("a:author/x:affiliation", ns)],
                   "venue": venue.text if venue is not None else "", "arxiv_class": cls.get("term") if cls is not None else ""}


def hal(topic, q):
    d = json.loads(cached(cache_name(f"hal-{topic}", q), "https://api.archives-ouvertes.fr/search/", {
        "q": q, "fq": "submitType_s:file AND language_s:en", "rows": 200, "wt": "json",
        "fl": "halId_s,title_s,abstract_s,doiId_s,fileMain_s,authFullName_s,producedDateY_i,licence_s,docType_s,labStructName_s,journalTitle_s"}))
    for r in d["response"]["docs"]:
        out = row("HAL", topic, (r.get("title_s") or [""])[0], " ".join(r.get("abstract_s") or []), r.get("doiId_s"), hal_link(r.get("fileMain_s")),
                  r.get("authFullName_s"), r.get("producedDateY_i"), r.get("licence_s"), ident=r["halId_s"])
        yield out | {"authors": r.get("authFullName_s") or [], "labs": r.get("labStructName_s") or [], "thesis": r.get("docType_s") in {"THESE", "HDR"},
                     "venue": r.get("journalTitle_s") or ""}


def osti(topic, q):
    d = json.loads(cached(cache_name(f"osti-{topic}", q), "https://www.osti.gov/api/v1/records",
                          {"title": f'"{q}"', "has_fulltext": "true", "language": "English", "rows": 100}, "application/json"))
    for r in d:
        link = next((k["href"] for k in r.get("links", []) if k.get("rel") == "fulltext"), "")
        out = row("OSTI", topic, r.get("title"), r.get("description"), re.sub(r"^https?://(dx\.)?doi.org/", "", r.get("doi") or ""), link,
                  r.get("authors"), r.get("publication_date"), ident=str(r.get("osti_id")))
        yield out | {"authors": r.get("authors") or [], "labs": r.get("research_orgs") or [], "thesis": "thesis" in (r.get("product_type") or "").lower(),
                     "venue": r.get("journal_name") or ""}


def ntrs(topic, q):
    d = json.loads(cached(cache_name(f"ntrs-{topic}", q), "https://ntrs.nasa.gov/api/citations/search", {"q": q, "page.size": 60, "page.from": 0}))
    for r in d["results"]:
        pdf = next((f["links"].get("pdf") or f["links"].get("original") for f in r.get("downloads", []) if "pdf" in f.get("mimetype", "")), "")
        meta = [(a.get("meta") or {}) for a in r.get("authorAffiliations", [])]
        who = [(m.get("author") or {}).get("name", "") for m in meta]
        pubs = r.get("publications") or [{}]
        out = row("NTRS", topic, r.get("title"), r.get("abstract"), pubs[0].get("doi"), "https://ntrs.nasa.gov" + pdf if pdf else "", who,
                  pubs[0].get("publicationDate") or r.get("distributionDate"), (r.get("copyright") or {}).get("determinationType"), ident=str(r["id"]))
        yield out | {"authors": who, "labs": [(m.get("organization") or {}).get("name", "") for m in meta], "thesis": r.get("stiType") == "THESIS_DISSERTATION"}


def crossref_row(source, topic, r):
    who = [f"{a.get('given', '')} {a.get('family', '')}".strip() for a in r.get("author", [])]
    labs = [x.get("name", "") for a in r.get("author", []) for x in a.get("affiliation", [])]
    year = ((r.get("issued") or {}).get("date-parts") or [[None]])[0][0]
    lic = next((x["URL"] for x in r.get("license", []) if "creativecommons" in x.get("URL", "")), "")
    out = row(source, topic, (r.get("title") or [""])[0], r.get("abstract"), r["DOI"],
              "https://doi.org/" + r["DOI"] if r["DOI"].startswith("10.6028/") or lic else "", who, year, lic, ident=r["DOI"])
    return out | {"authors": who, "labs": labs, "venue": (r.get("container-title") or [""])[0]}


def nist(topic, q):
    d = json.loads(cached(cache_name(f"nist-{topic}", q), "https://api.crossref.org/works", {
        "filter": "prefix:10.6028", "query.title": q, "rows": 40, "select": "DOI,title,author,issued,abstract,container-title,license"}))
    for r in d["message"]["items"]:
        yield crossref_row("NIST", topic, r)


def doaj(topic, q):
    d = json.loads(cached(cache_name(f"doaj-{topic}", q), "https://doaj.org/api/search/articles/" + quote(q, safe=""), {"page": 1, "pageSize": 100}))
    for r in d["results"]:
        b = r["bibjson"]
        ids = {i["type"].lower(): i.get("id") for i in b.get("identifier", [])}
        j = b.get("journal", {})
        link = next((x.get("url") for x in b.get("link", []) if x.get("type") == "fulltext"), "") or ""
        first = (b.get("start_page") or "").lstrip("0")
        if "mdpi" in (j.get("publisher") or "").lower() and first and j.get("issns"):
            link = f"https://www.mdpi.com/{j['issns'][-1]}/{j.get('volume')}/{j.get('number')}/{first}/pdf"
        lic = next((x.get("type") for x in j.get("license") or b.get("license") or []), "")
        who = [a.get("name", "") for a in b.get("author", [])]
        out = row("DOAJ", topic, b.get("title"), b.get("abstract"), ids.get("doi"), link, who, b.get("year"), lic, ident=ids.get("doi") or r["id"])
        yield out | {"authors": who, "labs": [a.get("affiliation") or "" for a in b.get("author", [])], "venue": j.get("title") or ""}


SOURCES = {f.__name__: f for f in (arxiv, hal, osti, ntrs, nist, doaj)}


def collect(names=(), quiet=False) -> list[dict]:
    def run(name):
        got = []
        for topic, t in TOPICS.items():
            for q in t.get(name, []):
                if quiet and not is_cached(f"{name}-{topic}", q):
                    print("not harvested yet:", name, topic, q[:50])
                    continue
                try:
                    part = list(SOURCES[name](topic, q))
                except (Refused, Failed, ValueError, ET.ParseError) as e:
                    print(name, topic, q[:40], type(e).__name__, e, flush=True)
                    if isinstance(e, Refused):
                        return got
                    continue
                if not quiet:
                    print(name, topic, len(part), flush=True)
                got += part
        return got

    with ThreadPoolExecutor(len(SOURCES)) as pool:
        return [r for part in pool.map(run, names or SOURCES) for r in part]


# ---- papers we already graded ----

def table(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def write(path: Path, rows: list[dict], cols: list[str]) -> None:
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def manifest() -> list[dict]:
    return [json.loads(x) for x in (STORE / "manifest.jsonl").read_text().splitlines() if x]


def records() -> list[dict]:
    """One row per paper in the pool: the best grade of its records."""
    best: dict[str, dict] = {}
    for y in sorted(POOL.glob("*/*.yaml")):
        try:
            d = yaml.safe_load(y.read_text())
        except yaml.YAMLError:
            continue
        if not isinstance(d, dict) or not isinstance(d.get("paper"), dict):
            continue
        g = str(d.get("grade"))
        g = g if g in {"A", "B", "C"} else "R" if g.startswith("reject") else ""
        if not g:
            continue
        doi = str(d["paper"].get("doi") or "").lower()
        doi = doi if re.fullmatch(r"10\.\d{4,9}/[^\s,<>]+", doi) else ""
        k = doi or y.stem.split("-")[0]
        if k not in best or "ABCR".index(g) < "ABCR".index(best[k]["grade"]):
            best[k] = {"doi": doi, "stem": y.stem, "lane": y.parent.name, "grade": g}
    return list(best.values())


def is_cached(name: str, q: str) -> bool:
    return (STORE / ".queries" / re.sub(r"[^A-Za-z0-9.-]+", "_", cache_name(name, q))).exists()


def works(dois: list[str], label: str) -> list[dict]:
    """Only `refs` asks Crossref, and only for DOIs not answered before; other commands use the answers there are."""
    known: dict[str, dict] = {}
    asked = STORE / ".queries" / f"scout-{label}-asked.txt"

    def read() -> None:
        for f in (STORE / ".queries").glob(f"scout-{label}-*"):
            if f != asked:
                known.update({w["DOI"].lower(): w for w in json.loads(f.read_text())["message"]["items"]})

    read()
    if sys.argv[1] == "refs":
        done = set(asked.read_text().split()) if asked.exists() else set()
        todo = [d for d in dois if d not in known and d not in done]
        for i in range(0, len(todo), 40):
            try:
                cached(cache_name(label, ",".join(todo[i:i + 40])), "https://api.crossref.org/works", {"filter": ",".join("doi:" + d for d in todo[i:i + 40]), "rows": 100})
                with open(asked, "a") as f:
                    f.write("\n".join(todo[i:i + 40]) + "\n")
            except (Failed, Refused) as e:
                print(label, i, e, flush=True)
        read()
    return [known[d] for d in dois if d in known]


def usable_works() -> list[dict]:
    return works(sorted({r["doi"] for r in records() if r["grade"] in "AB" and r["doi"] and "arxiv" not in r["doi"]}), "ours")


def references() -> dict[str, int]:
    """Cited DOI: how many usable papers cite it."""
    n = Counter()
    for w in usable_works():
        n.update({r["DOI"].lower() for r in w.get("reference", []) if re.fullmatch(r"10\.\d{4,9}/[^\s,<>]+", r.get("DOI") or "")})
    return n


def refs() -> None:
    n = references()
    print("usable papers with metadata", len(usable_works()), "distinct cited DOIs", len(n))
    print("metadata for", len(works(sorted(n), "cited")), "of them")


def snowball() -> list[dict]:
    n, out = references(), []
    for r in works(sorted(n), "cited"):
        x = crossref_row("cited", "", r)
        for t in TOPICS:
            if hits(TOPICS[t]["topic"], x["title"] + " " + x["abstract"]):
                out.append(x | {"topic": t})
    return out


def person(name: str) -> str:
    """'Moldover, M. R.' and 'Michael R. Moldover' both give 'moldover m'."""
    name = re.sub(r"\[.*?\]|\(.*?\)", "", name).strip()
    last, first = (name.split(",", 1) + [""])[:2] if "," in name else ((name.split() or [""])[-1], name)
    return f"{surname(last)} {re.sub(r'[^A-Za-z]', '', (first.strip() or ' ')[0]).lower()}".strip()


def people() -> None:
    """Authors of usable papers who are first or last author, or appear on two of them. Rows with 'by hand' are kept."""
    seen = defaultdict(lambda: {"names": Counter(), "papers": set(), "lead": 0})
    for w in usable_works():
        who = [f"{a.get('given', '')} {a.get('family', '')}".strip() for a in w.get("author", [])]
        for i, name in enumerate(who):
            p = seen[person(name)]
            p["names"][name] += 1
            p["papers"].add(w["DOI"].lower())
            p["lead"] += i in (0, len(who) - 1)
    rows = [{"kind": "person", "match": k, "name": v["names"].most_common(1)[0][0],
             "why": f"author of {len(v['papers'])} usable paper(s), first or last on {v['lead']}", "evidence": " ".join(sorted(v["papers"]))}
            for k, v in sorted(seen.items()) if v["lead"] or len(v["papers"]) > 1]
    old = [r for r in table(PEOPLE) if r["why"].startswith("by hand")]
    write(PEOPLE, old + rows, ["kind", "match", "name", "why", "evidence"])
    print("people", len(rows), "rows by hand", len(old))


# ---- filter ----

def hits(patterns, text) -> int:
    return sum(bool(re.search(p, text, re.IGNORECASE)) for p in patterns)


def score(r: dict, who: set[str], labs: list[str]) -> tuple[int, str]:
    """Missing dimensions in the abstract never drop a paper by themselves: they only leave points out."""
    c, p, t = CONF["common"], CONF["points"], TOPICS[r["topic"]]
    text = r["title"] + " " + r["abstract"]
    if not hits(t["topic"], text):
        return -99, "not on the topic"
    if t.get("also") and not hits(t["also"], text):
        return -99, "second subject word missing"
    cls = r.get("arxiv_class") or ""
    if cls and hits(c["arxiv_drop"], cls) and not hits(t.get("arxiv_allow", []), cls):
        return -99, f"arXiv class {cls}"
    if r.get("venue") and hits(c["venue_drop"], r["venue"]):
        return -99, "journal of another field"
    parts = {
        "measured": p["measured"] * min(1, hits(c["measured"], text)),
        "config": p["configuration"] * min(5, hits(c["configuration"], text)),
        "device": p["device"] * min(3, hits(t["device"], text)),
        "reference": p["reference_quality"] * min(3, hits(c["reference_quality"], text)),
        "compared": p["compared"] * hits(c["compared"], text),
        "thesis": p["thesis"] * bool(r.get("thesis")),
        "person": p["person"] * bool({person(a) for a in r.get("authors", []) if a} & who),
        "lab": p["lab"] * any(re.search(x, " ".join(r.get("labs") or []) + " " + r["source"], re.IGNORECASE) for x in labs),
        "negative": p["negative"] * (hits(c["negative"], text) + hits(t["negative"], text)),
    }
    if len(r["abstract"]) < 100:  # a title alone passes when a usable paper cites it, or a listed person or lab wrote it
        parts["title only"] = 4 if r.get("cited_by") or parts["person"] or parts["lab"] else 0
    return sum(parts.values()), " ".join(f"{k}{v:+d}" for k, v in parts.items() if v)


def cut(topic: str) -> int:
    return TOPICS[topic].get("cut", CONF["common"]["cut"])


def listed() -> tuple[set[str], list[str]]:
    rows = table(PEOPLE)
    return {r["match"] for r in rows if r["kind"] == "person"}, [r["match"] for r in rows if r["kind"] == "lab"]


def held() -> tuple[set[str], set[str]]:
    dois, titles, up = set(), set(), ROOT.parent
    for t in ["advanced-packaging-atlas/data/papers.csv", "eo-modulator-atlas/data/papers.csv", "photonics-atlas/data/registry/sources.csv"]:
        for r in table(up / t):
            dois.add((r.get("doi") or "").lower().strip())
            if r.get("arxiv_id"):
                dois.add("10.48550/arxiv." + re.sub(r"v\d+$", "", r["arxiv_id"].lower()))
            titles.add(norm(r.get("title") or ""))
    queued = {q["paper_id"] for q in table(QUEUE)}
    for d in manifest():
        if d["paper_id"] not in queued:  # papers of this route stay in the list
            dois.add(d["doi"].lower())
            titles.add(norm(d["title"]))
    dois |= {r["doi"] for r in records()}
    return dois - {"", "n/a"}, {t for t in titles if len(t) >= 20}


def ident(r: dict) -> str:
    return r["doi"] or f"{r['source'].lower()}:{r['ident']}"


def manual() -> list[dict]:
    """Papers found by hand (earlier seeds, web search). They pass the same reading."""
    out = []
    for m in table(MANUAL):
        r = row("by hand", m["topic"], m["title"], m["abstract"], m["doi"].replace("N/A", ""), m["link"], [m["first_author"]], m["year"], m["licence"], ident=m["link"] or m["title"][:40])
        out.append(r | {"authors": [m["first_author"]], "labs": []})
    return out


def score_all() -> None:
    who, labs = listed()
    dois, titles = held()
    count = references()
    raw = manual() + collect(quiet=True) + snowball()
    stage, best = Counter(harvested=len(raw)), {}
    for r in raw:
        r["cited_by"] = count.get(r["doi"], 0)
        if r["doi"] in dois or norm(r["title"]) in titles:
            stage["held already"] += 1
            continue
        r["score"], r["parts"] = score(r, who, labs)
        if r["source"] == "by hand":
            r["score"] = max(r["score"], cut(r["topic"]))  # chosen by a reader: always read
        k = norm(r["title"]) or ident(r)
        old = best.get(k)
        rank = (r["source"] == "by hand", r["score"], bool(r["link"]))
        if old is None:
            best[k] = r
        else:
            new, other = (r, old) if rank > (old["source"] == "by hand", old["score"], bool(old["link"])) else (old, r)
            if not new["link"] and other["link"]:
                new["link"], new["licence"] = other["link"], other["licence"]
            new["abstract"] = new["abstract"] or other["abstract"]
            best[k] = new
    rows = sorted(best.values(), key=lambda r: (r["topic"], -r["score"], ident(r)))
    stage["distinct"] = len(rows)
    for r in rows:
        r["key"] = ident(r)
        r["result"] = "off topic" if r["score"] == -99 else "below cut" if r["score"] < cut(r["topic"]) else "read"
        stage[r["result"]] += 1
    SCORED.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
    write(SCOUT / "scout-scored.csv", [r for r in rows if r["result"] != "off topic"], ["topic", "result", "score", "parts", "source", "key", "year", "title", "link", "licence", "cited_by"])
    print(dict(stage))
    print("sources", dict(Counter(r["source"] for r in raw)), "to read by source", dict(Counter(r["source"] for r in rows if r["result"] == "read")))
    for t in TOPICS:
        sub = [r for r in rows if r["topic"] == t]
        print(f"{t:20} distinct {len(sub):5} on topic {sum(r['score'] > -99 for r in sub):5} to read {sum(r['result'] == 'read' for r in sub):4}")


def scored() -> list[dict]:
    return [json.loads(x) for x in SCORED.read_text().splitlines()]


def show(topic: str, n: int = 25, skip: int = 0) -> None:
    done = {v["key"] for v in table(VERDICTS)}
    rows = [r for r in scored() if r["topic"] == topic and r["result"] == "read" and r["key"] not in done]
    print("unread", len(rows))
    for r in sorted(rows, key=lambda r: -r["score"])[skip:skip + n]:
        print(f"\n[{r['key']}] {r['score']} {r['source']} {r['year']} {r['first_author']} cited{r['cited_by']} {'open' if r['link'] else 'closed'}\n{r['title']}\n  {r['abstract'][:900] or 'NO ABSTRACT'}")


def dropped(n: int) -> None:
    pile = [r for r in scored() if r["result"] != "read"]
    for r in random.Random(20261226).sample(pile, n):
        print(f"\n[{r['key']}] {r['topic']} {r['result']} {r['score'] if r['score'] > -99 else ''} {r['parts']}\n{r['title']}\n  {r['abstract'][:700] or 'NO ABSTRACT'}")


# ---- test on graded papers ----

def front(path: Path) -> str:
    """Abstract region of a full text: from 'Abstract' to 'Introduction', at most 2600 characters; else the start."""
    text = re.sub(r"[ \t]+", " ", path.read_text(errors="replace"))[:30000]
    m = re.search(r"\babstract\b", text, re.IGNORECASE)
    start = m.start() if m and m.start() < 12000 else 0
    end = re.search(r"\n\s*(1\.?|I\.)?\s*introduction", text[start + 200:], re.IGNORECASE)
    return text[start:start + min(2600, end.start() + 200 if end else 2600)]


def test() -> None:
    all_people, labs = [r for r in table(PEOPLE) if r["kind"] == "person"], listed()[1]
    sets: dict[str, list] = defaultdict(list)
    use = {r["paper_id"]: r for r in table(STORE / "use.csv")}
    for d in manifest():
        u, path = use.get(d["paper_id"]), STORE / d["paper_id"] / "text.txt"
        if u and u["grade"] in {"A", "B", "C", "rejected"} and d["block"] in "AB" and path.exists():
            sets["hand-picked" if d["block"] == "A" else "random"].append((d["paper_id"], d["title"], path, u["grade"] in "AB", d["doi"], d["topic"]))
    atlas = {r["doi"].lower(): r["source_id"].split(":")[-1] for r in table(ROOT.parent / "photonics-atlas/data/registry/sources.csv") if r["doi"]}
    for r in records():
        path = next((q for a in ("photonics-atlas", "advanced-packaging-atlas", "eo-modulator-atlas") for n in (atlas.get(r["doi"]), r["doi"].split("/")[-1]) if n
                     for q in [ROOT.parent / a / "references" / n / "text.md"] if q.exists()), None)
        if path and r["lane"][0] in "KPXL":
            name = "lasers and detectors" if r["lane"] == "L1" else "photonics shortlist" if r["lane"][0] in "PX" else "packaging shortlist"
            sets[name].append((r["stem"], "", path, r["grade"] in "AB", r["doi"], name))
    for with_people in (True, False):
        print("\npeople list", "on, a paper never votes for its own authors" if with_people else "off")
        for name, items in sets.items():
            total, by_topic, wrong = Counter(), defaultdict(Counter), []
            for pid, title, path, good, doi, topic in items:
                text = front(path)
                head = text + path.read_text(errors="replace")[:1500]
                names = {p["match"].split()[0] for p in all_people if set(p["evidence"].split()) - {doi.lower()}} if with_people else set()
                known = any(len(x) > 4 and re.search(rf"\b{re.escape(x)}\b", head, re.IGNORECASE) for x in names)
                best = max((score({"topic": t, "title": title, "abstract": text, "source": ""}, set(), labs) + (t,) for t in TOPICS if t != "material_data"), key=lambda x: x[0])
                s = best[0] + CONF["points"]["person"] * known
                keep = s >= cut(best[2])
                for c in (total, by_topic[topic]):
                    c[good, keep] += 1
                if good != keep:
                    wrong.append(f"{'lost' if good else 'let through'} {pid} {s} {best[2]} {best[1]}")
            line = lambda c: f"usable kept {c[True, True]}/{c[True, True] + c[True, False]}, unusable dropped {c[False, False]}/{c[False, False] + c[False, True]}"
            print(f"{name:22} {line(total)}")
            if with_people:
                for t, c in sorted(by_topic.items()):
                    print(f"     {t:42} {line(c)}")
                for w in [w for w in wrong if w.startswith("lost") or name in {"random", "lasers and detectors"}]:
                    print("       ", w)


# ---- download of what was read ----

def paper_id(r: dict) -> str:
    skip = {"the", "and", "for", "with", "from", "using", "measurement", "measurements", "experimental", "study", "analysis", "effect", "effects", "characterization", "investigation"}
    words = [w for w in re.findall(r"[a-z0-9]+", r["title"].lower()) if len(w) > 2 and w not in skip]
    return f"{surname(r['first_author'] or 'unknown')}{(r['year'] or 'undated').replace('N/A', 'undated')}-{'-'.join(words[:2])}"


def chosen() -> list[dict]:
    rows = {r["key"]: r for r in scored()}
    return [rows[v["key"]] | {k: v[k] for k in ("verdict", "priority", "reason")} for v in table(VERDICTS) if v["key"] in rows]


def fetchable(link: str) -> bool:
    """A doi.org link is a file only at NIST; elsewhere it ends at a web page."""
    if "//doi.org/" in link and "/10.6028/" not in link:
        return False
    return bool(link) and host_key(link) not in LEAVE_ALONE and not any(h in link for h in LEAVE_ALONE_FULL)


def look(ids: list[str]) -> None:
    """The copy goes to .look/ and stays there; after a keep, `queue` moves it to the paper folder."""
    folder = STORE / ".look"
    folder.mkdir(exist_ok=True)
    rows = {r["key"]: r for r in scored()}
    for k in ids:
        r = rows[k]
        pdf = folder / (paper_id(r) + ".pdf")
        if not pdf.exists():
            if not fetchable(r["link"]) or blocked(host_key(r["link"])):
                print(k, "no copy that may be fetched")
                continue
            try:
                get(r["link"], pdf.with_suffix(".part"), accept="application/pdf,*/*;q=0.8")
                pdf.with_suffix(".part").rename(pdf)
            except (Failed, Refused) as e:
                print(k, type(e).__name__, e, flush=True)
                continue
        text = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, errors="replace").stdout
        lines = [x.strip() for x in text.splitlines() if x.strip()]
        dims = [x for x in lines if re.search(r"\d\s?(nm|um|µm|μm|mm|cm|in\.|inch)", x)]
        tables = [x for x in lines if re.match(r"(table|tab\.)\s", x, re.IGNORECASE)]
        print(f"\n[{k}] {r['title']}\n  characters {len(text)}, lines with a length {len(dims)}, tables {len(tables)}", flush=True)
        for x in lines[:14] + ["--"] + tables[:8] + ["--"] + dims[:22]:
            print("   ", x[:170])


def queue(limit: int = 60) -> None:
    """Fill next-queue.csv up to `limit` rows; the best priority first, the topics in turn."""
    old = table(QUEUE)
    have, used = {q["seed"] for q in old}, {q["paper_id"] for q in old} | {d["paper_id"] for d in manifest()}
    picks = [r for r in chosen() if r["verdict"] == "keep" and r["key"] not in have and fetchable(r["link"])]
    turn, order = Counter(), []
    for r in sorted(picks, key=lambda r: (r["priority"], -r["score"])):  # priority first, then the topics in turn
        turn[r["priority"], r["topic"]] += 1
        order.append((r["priority"], turn[r["priority"], r["topic"]], r["topic"], r))
    order = sorted(order, key=lambda x: x[:3])[:max(0, limit - len(old))]
    for i, (*_, r) in enumerate(order, len(old) + 1):
        pid = base = paper_id(r)
        while pid in used:
            pid += "-b"
        used.add(pid)
        ready = STORE / ".look" / f"{base}.pdf"
        if ready.exists() and not (STORE / pid / "paper.pdf").exists():
            (STORE / pid).mkdir(exist_ok=True)
            ready.rename(STORE / pid / "paper.pdf")
        old.append({"paper_id": pid, "seed": r["key"], "topic": r["topic"], "block": "N", "rank": i, "doi": r["doi"] or "N/A", "title": r["title"], "expect_title": "",
                    "link": r["link"], "licence": r["licence"], "kind": "pdf", "title_checked_by_eye": "", "note": r["reason"]})
    write(QUEUE, old, ["paper_id", "seed", "topic", "block", "rank", "doi", "title", "expect_title", "link", "licence", "kind", "title_checked_by_eye", "note"])
    print("queued", len(old), "new", len(order))


def listing() -> None:
    """next-set.csv: every paper marked keep, with what was read and whether it is cached."""
    ids = {q["seed"]: q["paper_id"] for q in table(QUEUE)}
    done = {d["paper_id"] for d in manifest()}
    failed = {f["paper_id"]: f"{f['status']} at {f['host']}" for f in map(json.loads, (STORE / "failures.jsonl").read_text().splitlines())}
    verdicts = {v["key"]: v for v in table(VERDICTS)}
    out = []
    for r in chosen():
        if r["verdict"] != "keep":
            continue
        v, pid = verdicts[r["key"]], ids.get(r["key"], "")
        state = "cached" if pid in done else failed.get(pid) or ("open, not fetched" if fetchable(r["link"]) else "no copy that may be fetched")
        if state == "open, not fetched" and (STORE / ".look" / f"{paper_id(r)}.pdf").exists():
            state = "read, file kept in .look"
        out.append({"priority": r["priority"], "topic": r["topic"], "doi": r["doi"] or "N/A", "title": r["title"], "first_author": r["first_author"], "year": r["year"] or "N/A",
                    "physics": v["physics"], "runnable": v["runnable"], "evidence": r["reason"], "evidence_from": v["read"], "found_by": r["source"], "cited_by_our_papers": r["cited_by"],
                    "open_url": r["link"] or "N/A", "licence": r["licence"] or "N/A", "status": state, "paper_id": pid or "N/A"})
    out.sort(key=lambda x: (x["priority"], x["topic"], x["title"]))
    write(SCOUT / "next-set.csv", out, list(out[0]))
    print("candidates", len(out), dict(Counter(x["status"] for x in out)))
    for t in TOPICS:
        c = Counter(x["priority"] for x in out if x["topic"] == t)
        print(f"{t:20} {c['1']:3} {c['2']:3} {c['3']:3}  cached {sum(x['topic'] == t and x['status'] == 'cached' for x in out)}")


def main() -> None:
    cmd, *rest = sys.argv[1:] or ["help"]
    if cmd == "harvest":
        print("rows", len(collect(rest)))
    elif cmd == "show":
        show(rest[0], *map(int, rest[1:]))
    elif cmd == "dropped":
        dropped(int(rest[0]))
    elif cmd == "look":
        look(rest)
    elif cmd == "queue":
        queue(*map(int, rest))
    elif cmd in {"refs", "people", "test", "score", "listing"}:
        {"refs": refs, "people": people, "test": test, "score": score_all, "listing": listing}[cmd]()
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
