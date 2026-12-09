#!/usr/bin/env python3
"""Fetch two years of daily OHLC + volume for one crude oil price series.

Writes data/oil.json, which index.html reads. Standard library only, so it
runs on a plain GitHub Actions runner with no installs.

Non-expiry ("cash"/rolling) oil CFDs have no free public price feed: brokers
price them from the nearest futures contracts. The closest free series is
Yahoo Finance's continuous front-month future, which rolls to the next
contract automatically, so that is what is used here. Its prices can jump by
a little on roll days, where a broker's CFD may be smoothed or adjusted.

Change SYMBOL / NAME below to switch to Brent ("BZ=F", "Brent Crude").

Usage: python3 scripts/fetch_oil_data.py
"""

import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

SYMBOL = "CL=F"
NAME = "WTI Crude Oil"
RANGE = "2y"

URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range={range}&interval=1d"
OUT = Path(__file__).resolve().parent.parent / "data" / "oil.json"


def main():
    req = urllib.request.Request(
        URL.format(symbol=urllib.request.quote(SYMBOL), range=RANGE),
        headers={"User-Agent": "Mozilla/5.0 (oil-vr data fetcher)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = json.load(resp)
        result = payload["chart"]["result"][0]
        quote = result["indicators"]["quote"][0]
        stamps = result["timestamp"]
    except Exception as exc:
        sys.exit(f"error: could not fetch {SYMBOL}: {exc}; leaving data/oil.json untouched")

    out = {k: [] for k in ("dates", "open", "high", "low", "close", "volume")}
    for i, ts in enumerate(stamps):
        o, h, l, c = (quote[k][i] for k in ("open", "high", "low", "close"))
        if None in (o, h, l, c):  # holidays / missing bars
            continue
        out["dates"].append(datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d"))
        out["open"].append(round(o, 2))
        out["high"].append(round(h, 2))
        out["low"].append(round(l, 2))
        out["close"].append(round(c, 2))
        out["volume"].append(quote["volume"][i] or 0)

    if len(out["close"]) < 20:
        sys.exit(f"error: only {len(out['close'])} bars for {SYMBOL}; leaving data/oil.json untouched")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "symbol": SYMBOL,
        "name": NAME,
        "note": "continuous front-month future (closest free proxy for a non-expiry oil CFD)",
        "currency": result["meta"].get("currency", "USD"),
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "source": "Yahoo Finance",
        **out,
    }, separators=(",", ":")) + "\n")
    print(f"wrote {OUT}: {len(out['close'])} days, last close {out['close'][-1]}")


if __name__ == "__main__":
    main()
