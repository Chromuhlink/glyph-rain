# glyph-rain

**[▶ Live demo](https://glyph-rain.netlify.app/)** · **[GitHub](https://github.com/Chromuhlink/glyph-rain)**

A standalone [PlayCanvas](https://playcanvas.com) example: gaussian-splat scenes driven by the
`GSplatGlyphRainShaderEffect` — the digital "glyph rain" shader effect — with a live control panel
for every effect parameter and smooth cross-fades between presets.

## Run

```bash
npm install
npm run dev      # dev server on http://localhost:5173
npm run build    # production build into dist/
npm run preview  # preview the build
```

## Camera

Orbit with a drag, right-drag to look around, scroll to zoom, and fly with **WASD / QE** (shift
fast, ctrl slow). The **Camera** section of the panel exposes field of view, orbit / zoom speed,
smoothing, a fly toggle, **Turntable** (a hands-free orbit around the framed view) and **Reset view**.

## Video & snapshots

The **Output** section records the canvas as video, or saves a PNG:

- **Frame rate** — 30, 60 or 120 fps (captured with `canvas.captureStream`).
- **Quality** — High (40 Mbps), Balanced (20 Mbps) or Small (8 Mbps).
- **Length** — until stopped, or auto-stop at 5 / 10 / 20 / 30 seconds.
- **Record video** (or press <kbd>R</kbd>) starts / stops. When "Hide panel while recording" is on, a
  floating REC badge stays visible so you can stop with a click or <kbd>R</kbd>.
- **Save PNG snapshot** grabs a frame at full canvas resolution.

The video is captured at the current window size and device pixel ratio, so use a larger window or a
fullscreen tab for a bigger file. Format is WebM (VP9) where supported, MP4 otherwise; audio is not
included. Output settings are remembered in `localStorage`.

## What's inside

```
index.html            app shell + control panel container
src/main.mjs          entry: restores saved settings, builds controls, boots the example
src/example.mjs       PlayCanvas app, asset loading, presets, per-frame fade/preset logic
src/controls.mjs      control panel UI (sliders, colors, playback)
src/controls.css      panel styling
src/output.mjs        Output section: video recording and PNG snapshots
src/recorder.mjs      canvas capture helpers (MediaRecorder, snapshot, download)
src/context.mjs       shared Observer data store
src/saved-settings.mjs  applies the preset snapshot on load
src/data.json         original exported example values (reference only)
presets/              captured settings snapshots
public/assets/splats/ gaussian splat assets (.sog)
```

## Default scene

The app opens with **Antithesis — Green Rain 01**, captured from the live browser on
November 16, 2026. The full snapshot is in
[`presets/antithesis-green-rain-01.json`](presets/antithesis-green-rain-01.json).

Green glyphs at 4% density, rain speed 33.3 / trail 39.9 / spacing 40, bloom 0.21 with blur
level 4, effect stopped and preset cycling off. Use **Restore Green Rain 01** in the panel to
return to these settings after experimenting, then **Play effect** to fade them in.

Presets ship in code (`src/example.mjs`): the base PlayCanvas orange, Neon Cyan, Ghost Room,
Snowfall, Deep Sea, Ember, and Uplink — cycle them with **Cycle presets** or pick one manually.
Camera position and the animation's exact frame are not part of the snapshot.

Drag to orbit, scroll to zoom. Manual edits pause preset cycling.

## Deploy

Built for Netlify (`netlify.toml` runs `npm run build` and publishes `dist/`):

```bash
netlify deploy --build --prod
```

## Notes

- Depends on `playcanvas@latest` (authored against `2.24.0`); a newer release may behave slightly differently.
- Splat assets are third-party — see [CREDITS.md](CREDITS.md).
