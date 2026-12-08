# Stipple Lines

Pattern effects that run in the browser. Each one reads the dark areas of an image (PNG, JPG or SVG) and turns them into a pattern. Exports SVG and PNG.

## Effects
- **Stipple lines**: dots, pills, dashes or blocks threaded along lines.
- **Quadtree**: a grid of squares with a mark in each; dark or detailed areas split into smaller squares.
- **Circuit**: coloured pixels where the image is dark, crossed by arrow routes and traces.

## Using it
- Left panel: pick an effect. Hover a row for a live preview.
- Right panel: presets (with previews on your image) and settings.
  - Drag a slider row anywhere; click its value to type a number; double-click the row to reset.
  - Arrow keys step a focused slider (Shift ×10), Enter types a value.
  - Each section has a reset button once something in it changed.
- Bottom toolbar: undo / redo, current image + add image, randomize, hold to compare with the original.
- Drop or paste an image anywhere to load it.
- Shortcuts: ⌘Z / ⇧⌘Z undo/redo, R randomize (Shift-click the button to randomize settings), hold C to compare, 1–3 switch effects.
- Settings, seeds and panel state are remembered in this browser.

## Structure
- `index.html`: layout
- `css/style.css`: styles (tokens from the Figma draft)
- `js/icons.js`: icon set (from the Figma draft)
- `js/core.js`: source image, tone sampling, rendering helpers, saving files
- `js/effects/*.js`: one file per effect (`defs`, `presets`, `build`)
- `js/app.js`: panels, controls, history, toolbar, export

## Adding an effect
Create `js/effects/your-effect.js` that pushes `{ id, name, tag, desc, defs, presets, build, seed }` onto `FX.effects`, then add a `<script>` tag for it in `index.html` before `js/app.js`.

## Run / deploy
Open `index.html` in a browser, or upload the whole folder to Netlify Drop, Vercel or GitHub Pages.
