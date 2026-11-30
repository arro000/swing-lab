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
- **15 selectable clubs**: driver, fairway woods, hybrid, irons, wedges, and putter.
- **Three original 3D holes**: a wooded valley, a coastal links, and a desert ridge. The ball rolls over the same slopes, bunkers, and ditches you see on the course.
- **Four post-swing metrics** inspired by EvoSwing: swing path, transition, rhythm, and contact.
- **Touch, mouse, keyboard, and standard-mapped USB/Bluetooth controllers** in a layout that adapts to the screen.

## How It Works

1. Drag the dotted handle to place the stick, then open **Controls** and select **Lock stick** if you want to keep it there.
2. Pull straight down and wait for 100% power, then sweep straight up without letting go. The ring changes color and drains on the forward stroke.
3. Read **Last shot** for carry, total distance, offline yards, and the four swing metrics. Select **Replay path** to watch the stick move again against the ideal line.

On a keyboard, tab to the handle and use the arrow keys to move the stick. To swing, tab to the stick, hold **Down** to pull back, then switch to **Up** to sweep forward. **Left** and **Right** steer across the guide.

The defaults (720 ms to reach 100%, then a 240 ms downswing) are Swing Lab practice targets, not official game timings. [2K’s published tuning notes](https://support.2k.com/hc/en-us/articles/41184920240915-PGA-TOUR-2K25-Patch-Notes-May-14-2025) describe timing windows that vary by shot and difficulty, not a universal millisecond target. The 7-iron flight is a simplified simulation, not the game’s physics. The interface takes inspiration from [2K’s gameplay trailer](https://www.youtube.com/watch?v=9okRdqlh3_Q), but all visuals are original and Swing Lab does not connect to the game. The 3D view requires WebGL 2; swing metrics still work without it.

Path and contact show angle error; transition shows power at reversal; rhythm shows the downswing time. Finish inside the green swing arc for more predictable contact. The arc is narrower in rough and sand, and a large miss sends the ball farther to the corresponding side with variable dispersion and reduced distance.

Pair or plug in a controller, press a button while the page is open, then use the **right stick**. On supported browsers, touch vibrates the phone and controller input rumbles the controller at 100% and at impact. Use **Test vibration** to check the active device. Mobile Safari may recognize a controller without exposing vibration.

## Play A Round

Select the **flag icon** next to the settings gear to start a three-hole round. Starting over during a round asks for confirmation before resetting your score. Each tee and new lie gets a suggested club, shot type, aim and power. You can override them before swinging. The HUD separates the lie’s base carry percentage from the power target. The dashed preview shows where a clean swing would fly and roll at that power, with wind and terrain applied. After each stroke, select **Play from here** to move to the ball’s new lie. Hole the ball to unlock the next tee. Water stops the ball; in a round it adds one penalty stroke and sends you back to the previous lie. Club and shot type are available in the shot card beside the swing controls. On a controller, D-pad up/down cycles clubs and left/right cycles shot types; press Cross (PlayStation) or X (Xbox) to advance after a shot. Select **Reset camera** to return to the address view after the camera follows the ball. The score shows completed holes relative to par, plus strokes on the current hole. Shot results appear at the top, while the camera follows airborne shots from descent through rollout.

Choose **Practice** to repeat a setup, or **Putting practice** for repeat eight-yard putts on a sloped green. Moving dots follow the local downhill grade across the green, so the grid shows where the putt can change direction along its line. The yellow aim marker works for putts as well as airborne shots. Drag the field (or use the left stick): left/right sets direction, up/down sets distance. Distance depends on the club, shot type, lie, wind and strike; the power ring follows your target. Open **Controls → Reset aim** to aim back at the pin and recalculate power for the current club. Select **Green** to practice an eight-yard putt. The putter scales its maximum distance for short putts, rolls along the ground, and ignores wind. On full shots, crosswind adds drift and headwind or tailwind changes carry. Use **Calm** to isolate swing errors.

Distances show imperial and metric units. During a shot, the HUD shows how far the ball is from the starting point and the pin. Use **Full path** in the last-shot panel for an overhead view of the entire shot, including rollout. Close the last-shot panel immediately with the **×** icon or Escape, or let it hide after seven seconds. Use the **chart icon** to reopen the result. Use the crosshair icon or L1/LB to open shot shaping; with that panel open, the left stick adjusts the strike point instead of aiming. Distances, wind, slope, terrain, and cup capture are simplified training models. The three holes are fictional; this is local single-player stroke play, not online multiplayer.

The power dial is separate from the stick. The live ring expands from the center. The dashed yellow circle marks suggested power; the outer ring is 100%. The wind dial points in the direction the wind blows relative to your aim, and fills to 100% at 20 mph. Under **Controls → Ball strike**, tap or drag the point of contact: left for draw, right for fade, low for backspin, and high for topspin. Putts ignore wind and ball-strike adjustments.

## Shot Guide

Open the **book icon** in the HUD for PGA TOUR 2K25 shot recommendations by lie and goal, all 26 shot types with flight diagrams, and a ball-shaping simulator. The reference does not change your Swing Lab setup or add those shots to the simulation.

## Run Locally

From the repository root, serve the static site with Python 3 and open <http://localhost:8000>:

```sh
python3 -m http.server 8000 --directory docs
```

Run the swing and golf physics tests with Node.js 20 or newer:

```sh
node --test
```

## Privacy

No accounts, analytics, or uploads. Stick position and swing results are held in the current page and reset on reload.

## Project Structure

- `docs/` — static app, rendering, and shot simulation; GitHub Pages serves this directory from `main`.
- `docs/layouts/` — fairway routes, surface elevations, and hazards for each hole.
- `tests/` — tests for input, swing metrics, terrain, and shot simulation.

## License

[MIT](LICENSE). The bundled [Three.js 0.179.1](https://github.com/mrdoob/three.js/tree/r179) is [MIT licensed](docs/vendor/LICENSE). The bundled [Lucide icons](https://lucide.dev) retain their [ISC and Feather MIT notices](docs/vendor/LUCIDE-LICENSE). PGA TOUR 2K25 and EvoSwing are referenced for identification only. This is not an official or endorsed product.
