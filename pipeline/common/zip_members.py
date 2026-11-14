"""Download a few files out of a large zip on a web server, without downloading the whole zip.

    uv run -m pipeline.common.zip_members <zip url> <out dir> <name prefix> [<name prefix> ...]

A zip keeps its table of contents at the end, and each file's position in it; this reads the
table with one small "range" request, then fetches only the files whose names start with one of
the prefixes (each with one more range request). Used for Poland's internal sea waters, a few
MB out of PRG's 730 MB "special borders" package (pipeline/pl/fetch_prg.sh).

Polite like every other request in the pipeline: honest User-Agent, one request at a time with
a pause between them. Stops if the server does not answer range requests (it would send the
whole file instead).
"""
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

USER_AGENT = "ElectionLens/0.1 (election results map, hobby project)"
PAUSE = 2  # seconds between requests


def get(url, start, end=None):
    """Bytes start..end of the file (the last -start bytes when start is negative). Through curl,
    which checks certificates against the system's store (Python's own store lacks the issuer
    of some government sites, e.g. opendata.geoportal.gov.pl); verification stays on."""
    rng = f"{start}" if start < 0 else f"{start}-" if end is None else f"{start}-{end}"
    r = subprocess.run(["curl", "-sS", "-f", "-A", USER_AGENT, "-r", rng, "-w", "%{http_code}", "-o", "-", url],
                       capture_output=True, check=True, timeout=300)
    data, status = r.stdout[:-3], r.stdout[-3:].decode()
    if status != "206":
        sys.exit(f"the server sent status {status}, not a part of the file: stopping")
    time.sleep(PAUSE)
    return data


def size_of(url):
    r = subprocess.run(["curl", "-sS", "-f", "-I", "-A", USER_AGENT, url], capture_output=True, text=True, check=True, timeout=60)
    time.sleep(PAUSE)
    return int(next(l.split(":")[1] for l in r.stdout.splitlines() if l.lower().startswith("content-length")))


def main(url, out, prefixes):
    tail = get(url, -65536)
    eocd = tail.rfind(b"PK\x05\x06")
    if eocd < 0:
        sys.exit("no zip table of contents in the last 64 KB")
    n, size, offset = struct.unpack("<HII", tail[eocd + 10:eocd + 20])
    # the table is inside the tail we already have when it is small enough; else fetch it
    total = size_of(url)
    start_in_tail = offset - (total - len(tail))
    table = tail[start_in_tail:start_in_tail + size] if start_in_tail >= 0 else get(url, offset, offset + size - 1)
    out.mkdir(parents=True, exist_ok=True)
    pos = 0
    for _ in range(n):
        (method, csize, usize, nlen, xlen, clen, local) = (
            struct.unpack("<H", table[pos + 10:pos + 12])[0], *struct.unpack("<II", table[pos + 20:pos + 28]),
            *struct.unpack("<HHH", table[pos + 28:pos + 34]), struct.unpack("<I", table[pos + 42:pos + 46])[0])
        name = table[pos + 46:pos + 46 + nlen].decode("utf-8", "replace")
        pos += 46 + nlen + xlen + clen
        base = name.rsplit("/", 1)[-1]
        if not any(base.startswith(p) for p in prefixes):
            continue
        # the file's own header (30 bytes plus its name and extra field), then the data
        head = get(url, local, local + 29)
        hn, hx = struct.unpack("<HH", head[26:30])
        body = get(url, local + 30 + hn + hx, local + 30 + hn + hx + csize - 1)
        data = zlib.decompress(body, -15) if method == 8 else body
        assert len(data) == usize, (name, len(data), usize)
        (out / base).write_bytes(data)
        print(f"{base}: {usize:,} bytes")


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]), sys.argv[3:])
