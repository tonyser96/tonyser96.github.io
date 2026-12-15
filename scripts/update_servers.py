#!/usr/bin/env python3
"""Fetch Surfshark's server feed and write public/data/servers.json.

The feed is the unofficial JSON endpoint used by Surfshark's own apps. It lists
one entry per hostname, so a city such as Tokyo appears many times (one generic
entry plus a dozen static-IP entries). We merge entries into one location per
(city, country) so every map result is a unique place.

Usage: python3 scripts/update_servers.py   (standard library only)
"""
import json
import sys
import urllib.request
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path

FEED = "https://api.surfshark.com/v4/server/clusters/all"
OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "servers.json"


def fetch() -> list[dict]:
    req = urllib.request.Request(FEED, headers={"User-Agent": "surfshark-server-map/2.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def merge(entries: list[dict]) -> list[dict]:
    groups: "OrderedDict[tuple[str, str], list[dict]]" = OrderedDict()
    for e in entries:
        groups.setdefault((e["location"], e["countryCode"]), []).append(e)

    out = []
    for (city, cc), items in groups.items():
        primary = next((x for x in items if x["type"] == "generic"), items[0])
        out.append(
            {
                "city": city,
                "cc": cc,
                "country": primary["country"],
                "lat": round(primary["coordinates"]["latitude"], 4),
                "lon": round(primary["coordinates"]["longitude"], 4),
                "load": primary["load"],
                "types": sorted({x["type"] for x in items}),
                "host": primary["connectionName"],
                "virtual": "virtual" in (primary.get("tags") or []),
                "staticCount": sum(1 for x in items if x["type"] == "static"),
            }
        )
    out.sort(key=lambda s: (s["country"], s["city"]))
    return out


def comparable(servers: list[dict]) -> list[dict]:
    """The location data without `load`, which changes every few minutes and is fetched live by the page."""
    return [{k: v for k, v in s.items() if k != "load"} for s in servers]


def describe_changes(old: list[dict], new: list[dict]) -> str:
    key = lambda s: f"{s['city']}, {s['cc']}"
    before, after = {key(s): s for s in old}, {key(s): s for s in new}
    added, removed = sorted(after.keys() - before.keys()), sorted(before.keys() - after.keys())
    edited = sorted(k for k in before.keys() & after.keys() if comparable([before[k]]) != comparable([after[k]]))
    parts = []
    if added: parts.append("added " + ", ".join(added))
    if removed: parts.append("removed " + ", ".join(removed))
    if edited: parts.append("changed " + ", ".join(edited))
    return "; ".join(parts)


def main() -> int:
    entries = fetch()
    if len(entries) < 100:  # sanity check: refuse to overwrite good data with a broken feed
        print(f"Feed returned only {len(entries)} entries; leaving servers.json untouched", file=sys.stderr)
        return 1
    servers = merge(entries)
    if OUT.exists():
        old = json.loads(OUT.read_text(encoding="utf-8")).get("servers", [])
        if comparable(old) == comparable(servers):
            print(f"Checked {len(entries)} feed entries ({len(servers)} locations): no changes, servers.json left as is")
            return 0
        print("Changes: " + describe_changes(old, servers))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "servers": servers},
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(entries)} feed entries -> {len(servers)} unique locations")
    return 0


if __name__ == "__main__":
    sys.exit(main())
