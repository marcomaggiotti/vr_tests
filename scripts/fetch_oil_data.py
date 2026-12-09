#!/usr/bin/env python3
"""Fetch one year of daily closing prices for crude oil and major oil companies.

Writes data/oil.json, which index.html reads. Uses only the standard library,
so it runs on a plain GitHub Actions runner with no installs.

Usage: python3 scripts/fetch_oil_data.py
"""

import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TICKERS = [
    # (symbol, display name, kind)
    ("CL=F", "WTI Crude", "commodity"),
    ("BZ=F", "Brent Crude", "commodity"),
    ("XOM", "ExxonMobil", "stock"),
    ("CVX", "Chevron", "stock"),
    ("SHEL", "Shell", "stock"),
    ("BP", "BP", "stock"),
    ("TTE", "TotalEnergies", "stock"),
    ("COP", "ConocoPhillips", "stock"),
]

URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=1y&interval=1d"
OUT = Path(__file__).resolve().parent.parent / "data" / "oil.json"


def fetch(symbol):
    req = urllib.request.Request(
        URL.format(symbol=urllib.request.quote(symbol)),
        headers={"User-Agent": "Mozilla/5.0 (oil-vr data fetcher)"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.load(resp)
    result = payload["chart"]["result"][0]
    stamps = result["timestamp"]
    closes = result["indicators"]["quote"][0]["close"]
    dates, values = [], []
    for ts, close in zip(stamps, closes):
        if close is None:  # holidays / missing bars
            continue
        dates.append(datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d"))
        values.append(round(close, 2))
    return result["meta"].get("currency", "USD"), dates, values


def main():
    series = []
    for symbol, name, kind in TICKERS:
        try:
            currency, dates, values = fetch(symbol)
        except Exception as exc:  # keep going; one bad ticker should not sink the rest
            print(f"warning: {symbol}: {exc}", file=sys.stderr)
            continue
        if len(values) < 2:
            print(f"warning: {symbol}: not enough data", file=sys.stderr)
            continue
        series.append({
            "symbol": symbol, "name": name, "kind": kind,
            "currency": currency, "dates": dates, "close": values,
        })
        print(f"{symbol:6} {len(values)} days, last {values[-1]} {currency}")
        time.sleep(0.5)

    if not series:
        sys.exit("error: no data fetched; leaving existing data/oil.json untouched")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "source": "Yahoo Finance",
        "series": series,
    }, separators=(",", ":")) + "\n")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
