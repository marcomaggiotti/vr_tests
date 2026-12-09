# vr_tests: VR scenes for phone headsets

Built with [A-Frame](https://aframe.io) for Cardboard-style phone masks on Android. `index.html` is a
menu with two scenes:

- **Oil Ride** (`oil.html`): ride along the crude oil price chart.
- **Ballet Theatre** (`ballet.html`): stand on stage in an opera house while dancers perform around you.

## Ballet Theatre

You stand at the centre of the stage, facing the audience: tiers of balconies, a chandelier, a red
house curtain and a painted moonlit-lake backdrop behind you. Eight dancers (a principal couple and
six corps de ballet) perform a 32-bar waltz all around you, about 70 seconds, on repeat:

| Section | What happens |
|---|---|
| Entrée | Corps waltz (balancé) in a ring around you; principals do port de bras |
| Adagio | Arabesques in canon; the male principal does pirouettes |
| Allegro | Principals circle you in grand jetés; corps travel in chaînés turns |
| Coda | Everyone pirouettes |
| Révérence | The company bows to you |

Two follow spots track the principals. The music is an original waltz synthesized in the browser
(Web Audio). It starts when you tap **Put in headset**, because phones only allow sound after a tap.
Look down for MUSIC, pause and restart.

The dancers are original stylized figures made in code, not likenesses of real performers.

# Oil Ride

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
