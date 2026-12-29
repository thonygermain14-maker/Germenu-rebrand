# Germenu 3D

An interactive dish viewer. Open `index.html` in a browser; there is nothing to install or build.

- Drag, or use the arrow keys, to turn a dish. Scroll or pinch to zoom. Tap the table for ripples.
- **Take it apart** separates a dish into labelled ingredients.
- Link straight to a dish with `index.html#ramen`, or `index.html#ramen-apart` to open it taken apart.

`dishes.js` holds the dishes (all five are samples), `scene.js` draws them with WebGL2, and `style.css`
uses the colors and font of the Germenu site's dark theme. The font loads from Google Fonts; offline,
the page falls back to a system font.
