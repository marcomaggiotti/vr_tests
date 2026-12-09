# vr_tests: Oil Markets VR

A WebXR / phone-headset scene that shows crude oil prices and major oil company stocks in VR.
It is built with [A-Frame](https://aframe.io) and made for Cardboard-style phone masks on Android.

## What you see

- **In front of you:** one chart per ticker in two rows: WTI and Brent crude futures, ExxonMobil, Chevron,
  Shell, BP, TotalEnergies and ConocoPhillips. Each chart shows the last price, % change, high, low and volatility.
- **Look down:** time-range buttons (1M, 3M, 6M, 1Y).
- **Turn around:** 3D bars comparing the % change of every ticker over the selected range.
- **Select by looking:** stare at a chart or button for about 1.2 s (the ring shrinks), or tap the screen
  or your mask's button. Selecting a chart brings it closer; select it again to put it back.

## Use it on an Android phone

1. Open the site (see *Hosting*) in Chrome.
2. Tap **Put in headset (Cardboard mode)**. The page goes fullscreen and landscape, in split-screen stereo.
3. Put the phone in the mask. To leave, take it out and use the back gesture.

**WebXR VR** shows only when the browser supports immersive VR. Cardboard mode works in any phone browser.

## Data

`data/oil.json` holds one year of daily closes. `scripts/fetch_oil_data.py` writes it from Yahoo Finance
using only the Python standard library. The **Update oil data** GitHub Action runs that script and commits
the result. It runs when the script or workflow changes, on demand (Actions tab → Run workflow), and on
weekdays after the US close. Scheduled runs only happen on the default branch.

Until real data exists, the page shows random **demo data**, clearly labelled in the scene.

## Hosting (GitHub Pages)

WebXR and the motion sensors need HTTPS. GitHub Pages provides it:
Settings → Pages → *Deploy from a branch* → choose the branch, folder `/ (root)`.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Drag with the mouse to look around.
