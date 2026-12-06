# Horizon

Browser flight sim over real US terrain. Vite + three.js, no framework, no Cesium.
`npm run dev` serves on 127.0.0.1:5173; every push to `main` deploys to GitHub Pages.

- Scale: 1 three.js world unit = 10 metres, everywhere.
- Most game logic is in `src/main.js`; each aircraft has a model file and a `*-glb.js` loader.
- Scenery is baked offline by `scripts/` into `public/` (see README "Scenery data").
- Product and design direction: `.impeccable.md`. Read it before any UI work.
- Keep the README's Controls and Current scope sections true when you change them.

## Autopilot

Horizon is developed continuously by scheduled agents (Designer, Builder, QA & Ship).
Their rules and state live in `autopilot/`; start with `autopilot/PROTOCOL.md`.
The owner follows and steers them from the Horizon Control artifact (`autopilot/control/`).
To stop them, create `autopilot/PAUSE` or use Pause in Horizon Control.
