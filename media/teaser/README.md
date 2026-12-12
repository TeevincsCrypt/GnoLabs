# Launch teaser

A 38-second "coming soon" teaser for GnoLabs: light scenes, kinetic captions,
product cards and an end card. Everything is generated from this folder; there
is no stock footage or licensed music.

| File | What it is |
|---|---|
| `teaser.html` | The animation. `render(t)` draws the frame at time `t` (seconds); `DURATION` is the length. Open it in a browser and call `render(12)` in the console to inspect a moment. |
| `render.cjs` | Renders the frames with Playwright. |
| `soundtrack.py` | Synthesizes the original soundtrack (numpy, scipy). |
| `Geist-*.woff2` | Geist fonts (SIL Open Font License), copied from the `geist` package. |
| `logo.png` | Copy of `public/brand/logo.png`. |

## Render

```bash
cd media/teaser
node render.cjs /tmp/teaser/frames 30                  # 1140 PNG frames, 1920x1080
python3 soundtrack.py /tmp/teaser/soundtrack.wav
ffmpeg -framerate 30 -i /tmp/teaser/frames/f%05d.png -i /tmp/teaser/soundtrack.wav \
  -c:v libx264 -pix_fmt yuv420p -crf 18 -preset slow -c:a aac -b:a 192k -shortest \
  -movflags +faststart gnolabs-teaser.mp4
```

Review single moments without rendering everything:
`node render.cjs /tmp/teaser/keys 30 2.5,13.6,27.9`.

The product cards are illustrations of the real interface. They show no
transaction hashes, balances or other chain data.
