"""Polite HTTP shared by every script in this folder.

One lock file per host under references/multiphysics/.hosts/ holds the time of the
last request, the earliest next one, and whether the host refused us today. The lock
is held during a request, so two scripts never call one host at the same time.
"""

from __future__ import annotations

import contextlib
import fcntl
import json
import random
import re
import shutil
import time
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests

ROOT = Path(__file__).resolve().parents[2]
STORE = ROOT / "references" / "multiphysics"
HOSTS = STORE / ".hosts"
AGENT = "literature-fetch/1.0"
MIN_FREE = 10 * 1024**3
MAX_BYTES = 150 * 1024**2

DEFAULT_WAIT = 30.0
WAIT = {"osti.gov": 60.0, "engrxiv.org": 60.0, "crossref.org": 2.0, "doi.org": 5.0, "openalex.org": 1.5}
# Refused automated access before (MERGED.md section 5): never contacted.
LEAVE_ALONE = {
    "iop.org", "edpsciences.org", "chemrxiv.org", "matweb.com", "materialsproject.org",
    "oecd-nea.org", "escholarship.org", "semanticscholar.org", "wiley.com", "aip.org",
    "degruyter.com", "degruyterbrill.com", "acs.org", "ieee.org", "southampton.ac.uk",
    "soton.ac.uk", "core.ac.uk", "purdue.edu", "caltech.edu", "nature.com",
    "acta-acustica.org",
}
LEAVE_ALONE_FULL = {"pmc.ncbi.nlm.nih.gov", "www.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov"}
CHALLENGE = re.compile(
    r"just a moment|cf-chl|captcha|access denied|are you a robot|verify you are human"
    r"|unusual traffic|bot detection|abnormal network traffic|awswaf|incapsula|radware",
    re.IGNORECASE,
)
LOGIN = re.compile(r"type=[\"']password[\"']|shibboleth|single sign-on", re.IGNORECASE)


RESOLVED: dict[str, str] = {}


class Refused(Exception):
    """The host refused: it is closed for the rest of the UTC day."""


class Failed(Exception):
    """This link did not work; the host itself is fine."""


class DiskLow(Exception):
    pass


def now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def host_key(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    parts = host.split(".")
    n = 3 if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in {"ac", "co", "edu", "gov", "com", "org"} else 2
    return ".".join(parts[-n:])


def _path(key: str) -> Path:
    HOSTS.mkdir(parents=True, exist_ok=True)
    return HOSTS / f"{key}.json"


def state(key: str) -> dict:
    try:
        return json.loads(_path(key).read_text() or "{}")
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def blocked(key: str) -> bool:
    return state(key).get("refused_on") == now()[:10]


def ready_in(key: str) -> float:
    return state(key).get("next_ok", 0.0) - time.time()


@contextlib.contextmanager
def slot(key: str, url: str):
    """Hold the host, wait for its turn, and write the time of the request."""
    if key in LEAVE_ALONE or (urlparse(url).hostname or "") in LEAVE_ALONE_FULL:
        raise Failed(f"{key} is on the leave-alone list")
    with open(_path(key), "a+") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        data = json.loads(f.read() or "{}")

        def save() -> None:
            f.seek(0)
            f.truncate()
            f.write(json.dumps(data))
            f.flush()

        if data.get("refused_on") == now()[:10]:
            raise Refused(f"{key} refused earlier today: {data.get('why')}")
        time.sleep(max(0.0, data.get("next_ok", 0.0) - time.time()))
        wait = WAIT.get(key, DEFAULT_WAIT)
        data["requests"] = data.get("requests", 0) + 1
        data["last"] = now()
        data["next_ok"] = time.time() + wait  # kept if the process dies mid-request
        save()
        try:
            yield
        except Refused as e:
            data["refused_on"], data["why"] = now()[:10], str(e)[:200]
            raise
        finally:
            data["last"] = now()
            data["next_ok"] = time.time() + wait * random.uniform(1.0, 1.5)
            save()


def get(url: str, dest: Path | None = None, params: dict | None = None, accept: str = "*/*") -> tuple[bytes, str]:
    """GET with one slot per redirect hop. Returns (body or first 64 kB, final URL)."""
    if shutil.disk_usage(ROOT).free < MIN_FREE:
        raise DiskLow("less than 10 GiB free")
    session = requests.Session()
    for _ in range(8):
        key = host_key(url)
        with slot(key, url):
            try:
                r = session.get(url, params=params, stream=True, allow_redirects=False, timeout=(20, 120),
                                headers={"User-Agent": AGENT, "Accept": accept})
                params = None
                if r.status_code in (301, 302, 303, 307, 308):
                    url = urljoin(r.url, r.headers["Location"])
                    continue
                kind = r.headers.get("Content-Type", "")
                if r.status_code in (401, 403, 429):
                    raise Refused(f"HTTP {r.status_code}")
                if "html" in kind and (r.status_code != 200 or dest is not None):
                    page = r.raw.read(400_000, decode_content=True).decode("utf-8", "replace")
                    if CHALLENGE.search(page) or r.status_code == 202:
                        raise Refused(f"challenge page, HTTP {r.status_code}")
                    if dest is not None and LOGIN.search(page):
                        raise Refused("login page instead of a file")
                    raise Failed(f"HTTP {r.status_code}, web page instead of a file")
                if r.status_code != 200:
                    raise Failed(f"HTTP {r.status_code}")
                if int(r.headers.get("Content-Length") or 0) > MAX_BYTES:
                    raise Failed("larger than 150 MB")
                size, head = 0, b""
                out = open(dest, "wb") if dest else None
                try:
                    for chunk in r.iter_content(65536):
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise Failed("larger than 150 MB")
                        if out:
                            out.write(chunk)
                            head = head or chunk
                        else:
                            head += chunk
                finally:
                    if out:
                        out.close()
                return head, r.url
            except requests.RequestException as e:
                raise Failed(f"{type(e).__name__}") from e
    raise Failed("too many redirects")


def final_link(link: str) -> str:
    """The address a doi.org link points to, asked from the DOI registry, so that the paper
    waits in the queue of its real host. Answers are kept in .hosts/resolved.json."""
    if host_key(link) != "doi.org":
        return link
    path = HOSTS / "resolved.json"
    if not RESOLVED and path.exists():
        RESOLVED.update(json.loads(path.read_text()))
    if link not in RESOLVED:
        doi = link.split("doi.org/", 1)[1]
        body, _ = get(f"https://doi.org/api/handles/{doi}", params={"type": "URL"})
        RESOLVED[link] = next(v["data"]["value"] for v in json.loads(body)["values"] if v["type"] == "URL")
        path.write_text(json.dumps(RESOLVED, indent=1))
    return RESOLVED[link]
