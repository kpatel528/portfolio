# Krish Patel, portfolio

A 3D flight over hills made from 40 years of NASDAQ-100 volatility, with a plain text version of everything.

```bash
npm install
```
```bash
npm run dev
```

`npm test` checks the scoring rules and data. `npm run build` writes the site to `dist/`.

- `index.html`: all the words. The text version and the panels in the flight both read from here.
- `src/world.js`: sky, Sun, hills, landmarks. `src/flight.js`: controls and autopilot. `src/games.js`: the three games.
- `tools/build_data.py`: rebuilds `public/data` from the NASDAQ and solar repos.

## Before going public
- Confirm the MAGFiLO/GONG image in `public/data/filament.png` may be published, and add any required credit line.
- Still missing: contact email, resume, photo, Helix, Job Radar, VisionAssist, Energy Dashboard, GreenTrack, Flight Search, the fourth game.
- Check this build against the original portfolio brief, which was not available when it was made.
