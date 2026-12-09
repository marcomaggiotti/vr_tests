# vr_tests: Oil Ride VR

Ride through the crude oil price chart in a phone headset. Built with [A-Frame](https://aframe.io) for
Cardboard-style phone masks on Android.

## What it is

Time runs forward and price is height. You travel **along the closing-price line**, so rallies lift you
and sell-offs drop you. Around you:

- **Left:** a 3D candlestick for each day (open, high, low, close).
- **Right, near the floor:** daily volume.
- **Gates** at each month start, with a price ruler on both posts and faint price-level rails along the walls.
- **Tags** over the biggest daily moves, and a "LATEST" banner at the end of the ride.

**Look down** for the dashboard: date, price, daily change, change since the start, and buttons.

| Button | Does |
|---|---|
| ⏮ | Restart the ride |
| ▶ / ❚❚ | Play / pause |
| 5d/s | Speed in trading days per second (2, 5, 10, 20) |
| 1Y | Range: 3M, 6M, 1Y, 2Y |
| VIEW / RIDE | Stand beside the whole chart and watch a white marker ride it, or go back to riding |

To press a button, stare at it for about 1.2 s (the ring shrinks), or tap the screen or your mask's button.

## Data: which oil price

Brokers' non-expiry ("cash" or rolling) oil CFDs have no free public price feed. They are priced from
the nearest futures contracts, so the closest free series is the **continuous front-month WTI future**
(`CL=F` on Yahoo Finance), which rolls to the next contract automatically. That is what this uses.
Its price can jump a little on roll days, where your broker's CFD may be smoothed.

To use Brent instead, set `SYMBOL = "BZ=F"` and `NAME = "Brent Crude Oil"` in
`scripts/fetch_oil_data.py`.

`data/oil.json` holds two years of daily open, high, low, close and volume. The **Update oil data**
GitHub Action writes it. It runs when the script or workflow changes, on demand (Actions tab → Run
workflow), and on weekdays after the US close. Scheduled runs only happen on the default branch.
Until the data exists, the page shows random **demo data**, labelled in red in the scene.

## Use it on an Android phone

1. Open the site in Chrome (see *Hosting*).
2. Tap **Put in headset (Cardboard mode)**. The page goes fullscreen and landscape, in split-screen stereo.
3. Put the phone in the mask, look down and stare at ▶.
4. To leave, take the phone out and use the back gesture.

**WebXR VR** shows only when the browser supports immersive VR. Cardboard mode works in any phone browser.

The ride moves you up and down. If it feels uncomfortable, lower the speed, or use VIEW.

## Hosting (GitHub Pages)

WebXR and the motion sensors need HTTPS. GitHub Pages provides it:
Settings → Pages → *Deploy from a branch* → choose the branch, folder `/ (root)`.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Drag with the mouse to look around.
