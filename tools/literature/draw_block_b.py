# /// script
# requires-python = ">=3.11"
# dependencies = ["requests"]
# ///
"""Block B of the pilot: query, prefilter, random draw. Rule: pilot-block-b.md.

  uv run tools/literature/draw_block_b.py query     ask the sources (answers are cached)
  uv run tools/literature/draw_block_b.py draw      prefilter, draw, write pilot-block-b.csv
  uv run tools/literature/draw_block_b.py queue     add the draw to the download queue
"""

from __future__ import annotations

import csv
import html
import json
import random
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

from hosts import LEAVE_ALONE, LEAVE_ALONE_FULL, ROOT, STORE, Failed, Refused, get, host_key

SCOUT = ROOT / "DevLog" / "research" / "source-scouting"
CACHE = STORE / ".queries"
SEED = 20261226
QUOTA = {"package mechanics": 10, "thermal": 8, "electrical": 8, "material data": 8}
CYCLE = ["HAL", "arXiv", "MDPI", "OSTI", "HAL", "arXiv", "NIST", "MDPI", "NTRS", "Zenodo"]
MDPI = ["1996-1944", "2072-666X", "2073-4360", "1424-8220", "1996-1073"]

PHRASES = {
    "package mechanics": [
        "warpage", "wafer bow", "underfill", "solder joint", "solder joints", "through-silicon via",
        "through-silicon vias", "molding compound", "flip chip", "flip-chip", "wafer bonding", "die attach", "chip package",
    ],
    "thermal": [
        "thermal interface material", "thermal interface materials", "heat sink", "heat spreader", "thermal contact resistance",
        "transient thermal", "junction temperature", "microchannel", "jet impingement", "electronics cooling", "power module",
    ],
    "electrical": [
        "coplanar waveguide", "microstrip line", "stripline", "transmission lines on silicon", "spiral inductor",
        "planar inductor", "inductors", "bond wire", "interconnects", "kinetic inductance", "conductor loss",
    ],
    "material data": [
        "thermal conductivity", "thermal expansion", "elastic constants", "Young's modulus", "refractive index",
        "permittivity", "piezoelectric constants", "electro-optic coefficients", "resistivity", "creep", "viscoelastic",
    ],
}
MATERIAL = re.compile(
    r"silicon|\bSi\b|\bSiC\b|SiO2|silica|\bSiN|Si3N4|nitride|\bAlN\b|\bTiN\b|lithium niobate|lithium tantalate|LiNbO3|LiTaO3"
    r"|germanium|\bGe\b|copper|\bCu\b|alumin(i)?um|platinum|tungsten|titanium|nichrome|\bNiCr\b|solder|\bSAC|Sn-?\d?Ag"
    r"|epoxy|underfill|mou?lding compound|polyimide|benzocyclobutene|\bglass\b|sapphire|alumina|\bInP\b|GaAs|\bGaN\b", re.IGNORECASE)
MATERIAL_WORDS = ("silicon OR nitride OR carbide OR niobate OR tantalate OR germanium OR copper OR tungsten OR platinum OR titanium"
                  " OR solder OR epoxy OR underfill OR polyimide OR glass OR sapphire OR silica")
MEASURED = re.compile(r"measur|experiment|test vehicle|test chip|specimen|thermocouple|round robin|interferomet|moir|tested|test data", re.IGNORECASE)
STRUCTURE = re.compile(
    r"\d\s?(nm|um|µm|μm|mm|cm|micron|inch)\b|thickness|width|diameter|dimension|geometr|layer|stack|specimen|test vehicle|test chip|substrate|package", re.IGNORECASE)
EXCLUDE = re.compile(
    r"\breview\b|survey|overview|neural|machine learning|deep learning|first[- ]principles|ab initio|molecular dynamics|nanofluid"
    r"|boiling|two-phase|condensation|food|nanocomposite|supercritical|solar|battery|power grid|wind turbine|concrete|turbine|biolog"
    r"|fuel cell|solid oxide|erratum|corrigendum|editorial|optical interconnect"
    # drop lists published by the scouts (S1 to S5)
    r"|entropy generation|\bMHD\b|film cooling|online junction|data cent|thin-film transistor|injection mou?lding|sheet mou?lding"
    r"|cell adhesion|clinical|synthesis|circuit topolog|doped ZnO|sensor based", re.IGNORECASE)
EXCLUDE_BY_TOPIC = {
    "electrical": re.compile(r"converter|inverter|amplifier|overhead|fault|macromodel|NBTI|random telegraph|memory|antenna", re.IGNORECASE),
    "material data": re.compile(r"transistor", re.IGNORECASE),
}
# Report servers word their titles differently: these phrases, used in their queries, count as topic phrases there.
REPORT_PHRASES = {
    "package mechanics": ["residual stress", "residual stresses", "solder joint", "solder joints"],
    "thermal": ["thermal resistance", "thermal contact", "thermal contact conductance", "thermal interface"],
    "electrical": ["inductance", "inductor", "transmission line", "transmission lines", "microstrip"],
    "material data": [],
}


def cached(name: str, url: str, params: dict | None = None, accept: str = "*/*") -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / re.sub(r"[^A-Za-z0-9.-]+", "_", name)
    if not path.exists():
        if sys.argv[1:] == ["draw"]:
            raise Failed(f"no answer cached for {name}: left out of the draw")
        body, _ = get(url, params=params, accept=accept)
        path.write_bytes(body)
        print("fetched", name, len(body), flush=True)
    return path.read_bytes()


def row(source, topic, title, abstract, doi, link, authors, year, licence="", language="en", kind="pdf", ident="") -> dict:
    clean = lambda s: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()
    return dict(source=source, topic=topic, title=clean(title), abstract=clean(abstract), doi=(doi or "").lower(), link=link or "",
                first_author=clean(re.split(r"\[|\(ORCID", authors[0])[0]) if authors else "", year=str(year or "")[:4], licence=licence or "",
                language=language, kind=kind, ident=ident)


def hal_link(link: str | None) -> str:
    """Portal addresses (hal-xyz.ccsd.cnrs.fr/...) redirect to hal.science: name the final host at once."""
    m = re.search(r"/([a-z]+-\d+(?:v\d+)?)/document$", link or "")
    return f"https://hal.science/{m[1]}/document" if m and host_key(link) != "hal.science" else link or ""


def hal(topic, phrases):
    title = " OR ".join(f'"{p}"' for p in phrases)
    q = f"title_t:({title}) AND abstract_t:(measured OR experimental OR measurements)"
    if topic == "material data":
        q += f" AND title_t:({MATERIAL_WORDS})"
    d = json.loads(cached(f"hal-{topic}", "https://api.archives-ouvertes.fr/search/", {
        "q": q, "fq": "submitType_s:file AND language_s:en", "rows": 300, "wt": "json", "sort": "docid asc",
        "fl": "halId_s,title_s,abstract_s,doiId_s,fileMain_s,authFullName_s,producedDateY_i,licence_s,language_s"}))
    print("HAL", topic, "hits", d["response"]["numFound"])
    for r in d["response"]["docs"]:
        yield row("HAL", topic, (r.get("title_s") or [""])[0], " ".join(r.get("abstract_s") or []), r.get("doiId_s"),
                  hal_link(r.get("fileMain_s")),
                  r.get("authFullName_s"), r.get("producedDateY_i"), r.get("licence_s"), ident=r["halId_s"])


def arxiv(topic, phrases):
    title = " OR ".join(f'ti:"{p}"' for p in phrases)
    q = f"({title}) AND (abs:measured OR abs:experimental OR abs:measurements)"
    if topic == "material data":
        q += " AND (" + " OR ".join(f"ti:{w}" for w in MATERIAL_WORDS.split(" OR ")) + ")"
    x = cached(f"arxiv-{topic}", "https://export.arxiv.org/api/query", {
        "search_query": q, "start": 0, "max_results": 300, "sortBy": "submittedDate", "sortOrder": "descending"})
    ns = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom"}
    for e in ET.fromstring(x).findall("a:entry", ns):
        aid = re.sub(r"v\d+$", "", e.find("a:id", ns).text.split("/abs/")[-1])
        doi = e.find("x:doi", ns)
        yield row("arXiv", topic, e.find("a:title", ns).text, e.find("a:summary", ns).text, doi.text if doi is not None else f"10.48550/arxiv.{aid}",
                  f"https://arxiv.org/pdf/{aid}", [a.find("a:name", ns).text for a in e.findall("a:author", ns)], e.find("a:published", ns).text, ident=aid)


def mdpi(topic, phrases):
    title = " OR ".join(f'"{p}"' for p in phrases)
    issns = " OR ".join(f'"{i}"' for i in MDPI)
    q = f"bibjson.title:({title}) AND index.issn.exact:({issns}) AND bibjson.abstract:(measured OR experimental OR measurements)"
    if topic == "material data":
        q += f" AND bibjson.title:({MATERIAL_WORDS})"
    for page in (1, 2):
        d = json.loads(cached(f"doaj-{topic}-{page}", "https://doaj.org/api/search/articles/" + quote(q, safe=""), {"page": page, "pageSize": 100}))
        if page == 1:
            print("DOAJ", topic, "hits", d["total"])
        for r in d["results"]:
            b = r["bibjson"]
            ids = {i["type"].lower(): i.get("id") for i in b.get("identifier", [])}
            j = b.get("journal", {})
            issn = next((i for i in MDPI if i in (j.get("issns") or [])), None)
            first = (b.get("start_page") or "").lstrip("0")
            link = f"https://www.mdpi.com/{issn}/{j.get('volume')}/{j.get('number')}/{first}/pdf" if issn and first else ""
            yield row("MDPI", topic, b.get("title"), b.get("abstract"), ids.get("doi"), link,
                      [a.get("name", "") for a in b.get("author", [])], b.get("year"), "CC BY", ident=ids.get("doi") or "")
        if d["total"] <= 100:
            break


def osti(topic, phrases):
    pick = {"package mechanics": ["solder joint", "underfill", "flip chip", "residual stresses"],
            "thermal": ["thermal contact resistance", "heat sink", "thermal interface", "power module"],
            "electrical": ["coplanar waveguide", "inductor", "transmission line", "interconnects"],
            "material data": ["thermal conductivity", "thermal expansion", "solder", "epoxy"]}[topic]
    for p in pick:
        d = json.loads(cached(f"osti-{topic}-{p}", "https://www.osti.gov/api/v1/records", {
            "title": f'"{p}"', "has_fulltext": "true", "language": "English", "rows": 100}, "application/json"))
        for r in d:
            link = next((k["href"] for k in r.get("links", []) if k.get("rel") == "fulltext"), "")
            yield row("OSTI", topic, r.get("title"), r.get("description"), re.sub(r"^https?://doi.org/", "", r.get("doi") or ""), link,
                      r.get("authors"), r.get("publication_date"), ident=str(r.get("osti_id")))


def nist(topic, phrases):
    for p in {"package mechanics": ["solder joint stress", "wafer residual stress"], "thermal": ["thermal resistance measurement", "thermal contact"],
              "electrical": ["coplanar waveguide", "inductance standard", "transmission line"],
              "material data": ["thermal conductivity", "thermal expansion", "elastic constants", "refractive index"]}[topic]:
        d = json.loads(cached(f"nist-{topic}-{p}", "https://api.crossref.org/works", {
            "filter": "prefix:10.6028", "query.title": p, "rows": 100, "select": "DOI,title,author,issued,abstract"}))
        for r in d["message"]["items"]:
            who = [a.get("given", "") + " " + a.get("family", "") for a in r.get("author", [])]
            yield row("NIST", topic, (r.get("title") or [""])[0], r.get("abstract"), r["DOI"], "https://doi.org/" + r["DOI"], who,
                      (r.get("issued", {}).get("date-parts") or [[None]])[0][0], ident=r["DOI"])


def ntrs(topic, phrases):
    for p in {"package mechanics": ["solder joint stress measured", "residual stress bonded measured"],
              "thermal": ["thermal contact conductance measured", "heat sink experimental electronics", "transient thermal test cooling electronics"],
              "electrical": ["coplanar waveguide measured", "microstrip line measured", "inductor measured"],
              "material data": ["thermal conductivity measured silicon", "thermal expansion measured glass", "elastic constants measured", "refractive index measured"]}[topic]:
        d = json.loads(cached(f"ntrs-{topic}-{p}", "https://ntrs.nasa.gov/api/citations/search", {"q": p, "page.size": 100, "page.from": 0}))
        for r in d["results"]:
            pdf = next((f["links"].get("pdf") or f["links"].get("original") for f in r.get("downloads", []) if "pdf" in f.get("mimetype", "")), "")
            who = [((a.get("meta") or {}).get("author") or {}).get("name", "") for a in r.get("authorAffiliations", [])]
            pubs = r.get("publications") or [{}]
            yield row("NTRS", topic, r.get("title"), r.get("abstract"), pubs[0].get("doi"), "https://ntrs.nasa.gov" + pdf if pdf else "", who,
                      pubs[0].get("publicationDate") or r.get("distributionDate"), (r.get("copyright") or {}).get("determinationType"), ident=str(r["id"]))


def zenodo(topic, phrases):
    title = " OR ".join(f'"{p}"' for p in phrases)
    d = json.loads(cached(f"zenodo-{topic}", "https://zenodo.org/api/records", {
        "q": f"title:({title})", "type": "dataset", "size": 25, "sort": "bestmatch"}))
    for r in d["hits"]["hits"]:
        m = r["metadata"]
        ok = [f for f in r.get("files", []) if Path(f["key"]).suffix.lower() in {".csv", ".txt", ".tsv", ".dat", ".xlsx", ".xls", ".md", ".pdf"}]
        small = sum(f["size"] for f in ok) < 150e6 and len(ok) <= 40
        link = " ".join(f"{f['links']['self']}#{quote(f['key'])}" for f in ok) if ok and small else ""
        yield row("Zenodo", topic, m["title"], m.get("description"), r.get("doi"), link, [c["name"] for c in m.get("creators", [])],
                  m.get("publication_date"), (m.get("license") or {}).get("id"), m.get("language") or "en", "data", str(r["id"]))


SOURCES = [hal, arxiv, mdpi, osti, nist, ntrs, zenodo]


def norm(title: str) -> str:
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", title).lower())


def held() -> tuple[set[str], set[str]]:
    """DOIs and titles of the seeds, the paper pool and the sibling atlases (read only)."""
    dois, titles = set(), set()
    up = ROOT.parent
    tables = [SCOUT / "MERGED-seeds.csv", up / "advanced-packaging-atlas/data/papers.csv", up / "eo-modulator-atlas/data/papers.csv",
              up / "photonics-atlas/data/registry/sources.csv"]
    for t in tables:
        with open(t, newline="") as f:
            for r in csv.DictReader(f):
                dois.add((r.get("doi") or "").lower().strip())
                if r.get("arxiv_id"):
                    dois.add("10.48550/arxiv." + re.sub(r"v\d+$", "", r["arxiv_id"].lower()))
                titles.add(norm(r.get("title") or ""))
    for y in (ROOT / "DevLog/research/paper-pool").rglob("*.yaml"):
        text = y.read_text(errors="replace")
        dois |= {d.lower().rstrip(".,;)'\"") for d in re.findall(r"10\.\d{4,9}/[^\s\"',}\]]+", text)}
        titles |= {norm(c) for c in re.findall(r"[\"“']([^\"”']{30,250})[\"”']", text)}
    return dois - {"", "n/a"}, {t for t in titles if len(t) >= 20}


def judge(r: dict, dois: set[str], titles: set[str]) -> str:
    title, text = r["title"], r["title"] + " " + r["abstract"]
    extra = REPORT_PHRASES[r["topic"]] if r["source"] in {"OSTI", "NIST", "NTRS"} else []
    phrases = "|".join(r"[\s-]+".join(map(re.escape, re.split(r"[\s-]+", p))) for p in PHRASES[r["topic"]] + extra)
    if r["doi"] in dois or norm(title) in titles:
        return "held already"
    if not re.search(phrases, title, re.IGNORECASE):
        return "no topic phrase in the title"
    if r["topic"] == "material data" and not MATERIAL.search(title):
        return "no needed material in the title"
    if EXCLUDE.search(title) or (r["topic"] in EXCLUDE_BY_TOPIC and EXCLUDE_BY_TOPIC[r["topic"]].search(title)):
        return "excluded word in the title"
    if r["source"] != "NIST":
        if len(r["abstract"]) < 200:
            return "no abstract"
        if not MEASURED.search(text):
            return "no measurement named"
        if r["topic"] != "material data" and not STRUCTURE.search(r["abstract"]):
            return "no structure or dimension named"
    if r["language"].lower()[:2] != "en":
        return "not in English"
    if not r["link"]:
        return "no open file"
    if host_key(r["link"]) in LEAVE_ALONE or any(h in r["link"] for h in LEAVE_ALONE_FULL):
        return "host is on the leave-alone list"
    return ""


def collect() -> list[dict]:
    rows = []

    def run(source):
        got = []
        for topic, phrases in PHRASES.items():
            try:
                for r in source(topic, phrases):  # keep what came before a failure
                    got.append(r)
            except (Refused, Failed) as e:
                print(source.__name__, topic, type(e).__name__, e, flush=True)
        return got

    with ThreadPoolExecutor(len(SOURCES)) as pool:
        for part in pool.map(run, SOURCES):
            rows += part
    return rows


def surname(name: str) -> str:
    last = name.split(",")[0] if "," in name else (name.split() or ["unknown"])[-1]
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", last).lower()) or "unknown"


def enqueue() -> None:
    """Add the drawn papers and their reserves (rank up to 30) to the download queue."""
    path = SCOUT / "pilot-queue.csv"
    with open(path, newline="") as f:
        queue = list(csv.DictReader(f))
    with open(SCOUT / "pilot-block-b.csv", newline="") as f:
        picks = [r for r in csv.DictReader(f) if r["rank"] and int(r["rank"]) <= 30]
    if any(q["block"] == "B" for q in queue):
        sys.exit("block B is queued already")
    used = {q["paper_id"] for q in queue}
    skip = {"the", "and", "for", "with", "from", "using", "measurement", "measurements", "experimental", "study", "analysis", "effect", "effects", "characterization", "investigation"}
    for r in picks:
        words = [w for w in re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", r["title"]).lower()) if len(w) > 2 and w not in skip]
        pid = f"{surname(r['first_author'])}{'' if r['year'] == 'N/A' else r['year']}-{'-'.join(words[:2])}"
        while pid in used:
            pid += "-b"
        used.add(pid)
        queue.append(dict.fromkeys(queue[0], "") | {
            "paper_id": pid, "seed": f"B-{r['source']}", "topic": r["topic"], "block": "B", "rank": r["rank"], "doi": r["doi"], "title": r["title"],
            "link": " ".join(u for u in r["link"].split() if r["kind"] == "pdf" or not u.lower().endswith((".pdf", ".json"))),
            "licence": r["licence"], "kind": r["kind"]})
    new = path.with_suffix(".csv.new")
    with open(new, "w", newline="") as f:
        w = csv.DictWriter(f, list(queue[0]))
        w.writeheader()
        w.writerows(queue)
    new.replace(path)
    print("queued", len(picks), "rows of block B, reserves included")


def main() -> None:
    if sys.argv[1:] == ["queue"]:
        return enqueue()
    rows = collect()
    if sys.argv[1:] != ["draw"]:
        return
    dois, titles = held()
    seen: set[str] = set()
    for r in rows:
        r["reason"] = judge(r, dois, titles)
        if not r["reason"]:
            key = norm(r["title"])
            if key in seen or (r["doi"] and r["doi"] in seen):
                r["reason"] = "duplicate candidate"
            seen |= {key} | ({r["doi"]} if r["doi"] else set())
    rng = random.Random(SEED)
    for topic in QUOTA:
        piles = {}
        for s in dict.fromkeys(CYCLE):
            pile = sorted((r for r in rows if r["topic"] == topic and r["source"] == s and not r["reason"]), key=lambda r: r["ident"])
            rng.shuffle(pile)
            piles[s] = pile
        rank, i = 0, 0
        while any(piles.values()):
            pile = piles[CYCLE[i % len(CYCLE)]]
            i += 1
            if pile:
                rank += 1
                r = pile.pop(0)
                r["rank"], r["result"] = rank, "drawn" if rank <= QUOTA[topic] else "reserve"
    cols = ["topic", "source", "rank", "result", "reason", "judged_on", "first_author", "year", "title", "doi", "ident", "link", "licence", "kind"]
    order = list(QUOTA)
    rows.sort(key=lambda r: (order.index(r["topic"]), r.get("rank", 10**6), r["source"], r["ident"]))
    with open(SCOUT / "pilot-block-b.csv", "w", newline="") as f:
        w = csv.DictWriter(f, cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({"rank": "", "result": "rejected", **r, "judged_on": "title" if r["source"] == "NIST" else "title and abstract",
                        "doi": r["doi"] or "N/A", "year": r["year"] or "N/A", "licence": r["licence"] or "N/A", "first_author": r["first_author"] or "N/A"})
    for topic in QUOTA:
        for s in dict.fromkeys(CYCLE):
            sub = [r for r in rows if r["topic"] == topic and r["source"] == s]
            print(topic, s, "hits", len(sub), "kept", sum("rank" in r for r in sub), "drawn", sum(r.get("result") == "drawn" for r in sub))


if __name__ == "__main__":
    main()
