<div align="center">
  <h1>Swing Lab</h1>
  <p><strong>A quick swing-stick practice range for PGA TOUR 2K25 players.</strong></p>
  <p><a href="https://arro000.github.io/swing-lab/"><strong>Open the practice range →</strong></a></p>

  [![GitHub Pages](https://img.shields.io/badge/play-GitHub%20Pages-18241e?style=flat-square)](https://arro000.github.io/swing-lab/)
  [![MIT License](https://img.shields.io/badge/license-MIT-d7fa9d?style=flat-square)](LICENSE)
</div>

## Why Swing Lab?

Practice the shape and timing of a straight analog swing without loading a round. Swing Lab keeps the focus on the stick movement and shows what happened as soon as you reach contact.

## Highlights

- **Analog-style stick** with circular travel, a vertical target line, and an animated replay after each shot.
- **Thumb-height controls** with a compact stick you can drag anywhere on the screen and lock in place.
- **Three.js practice range** with three courses, three starting lies, a ball tracer, and a landing marker. Fairway, heavy rough, and bunker change carry and rollout.
- **Four post-swing metrics** inspired by EvoSwing: swing path, transition, rhythm, and contact.
- **Touch, mouse, and keyboard** support in a layout that adapts to the screen.

## How It Works

1. Drag the dotted handle to place the stick, then select **Lock position** if you want to keep it there.
2. Pull straight down until the charge ring fills, then sweep straight up without letting go. The ring changes color and drains on the forward stroke.
3. Read **Last shot** for carry, total distance, offline yards, and the four swing metrics. Select **Replay path** to watch the stick move again against the ideal line.

On a keyboard, tab to the handle and use the arrow keys to move the stick. To swing, tab to the stick, hold **Down** to pull back, then switch to **Up** to sweep forward. **Left** and **Right** steer across the guide.

The targets (84% pull and 270 ms forward stroke) are Swing Lab practice targets, not official game timings or scoring. The 7-iron flight is a simplified simulation, not the game’s physics. The interface takes inspiration from [2K’s gameplay trailer](https://www.youtube.com/watch?v=9okRdqlh3_Q), but all visuals are original and Swing Lab does not connect to the game. The 3D view requires WebGL 2; swing metrics still work without it.

Path and contact show angle error; transition shows peak pull; rhythm shows the time from peak pull to contact. Finish within 3 yards of the target line to see **On line**.

## Run Locally

From the repository root, serve the static site with Python 3 and open <http://localhost:8000>:

```sh
python3 -m http.server 8000 --directory docs
```

Run the scoring tests with Node.js 20 or newer:

```sh
node --test tests/swing.test.mjs
```

## Privacy

No accounts, analytics, or uploads. Stick position and swing results are held in the current page and reset on reload.

## Project Structure

- `docs/` — static app and swing metrics; GitHub Pages serves this directory from `main`.
- `tests/` — tests for input clamping, scoring, and shot simulation.

## License

[MIT](LICENSE). The bundled [Three.js 0.179.1](https://github.com/mrdoob/three.js/tree/r179) is [MIT licensed](docs/vendor/LICENSE). PGA TOUR 2K25 and EvoSwing are referenced for identification only. This is not an official or endorsed product.
