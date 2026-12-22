# Krish Patel, portfolio

Three projects, each with what it is, why it matters, how it went, and a short game with a score.

```bash
npm install
```
```bash
npm run dev
```

`npm test` checks the scoring rules and data. `npm run build` writes the site to `dist/`.

- `index.html`: all the words.
- `src/games.js`: the three games. `src/scores.js`: best scores, kept in the visitor's own browser. `src/profile.js`: the market chart.
- `public/img/`: the full-screen photographs, each at 3000 and 1500 pixels wide.
- `src/valley.js`, `src/flight.js`: the optional flyover, only downloaded when someone asks for it.
- `public/photos/`: put photos here and list them in `photos.json` as `[{"file": "lake.jpg", "caption": "...", "alt": "..."}]`. The Banff section appears once there is at least one.
- `tools/get_valley.py` downloads the satellite photo and heights, `tools/build_valley.py` lights them, `tools/build_data.py` makes the market and solar files.

## Credits
Photographs from Unsplash (Unsplash License): Meina Yin, NASA, Gene Dizon, Berkan Küçükgül, Nunzio Guerrera. Contains modified Copernicus Sentinel data 2024. Heights: Terrain Tiles on AWS, with information licensed under the Open Government Licence - Canada. Font: National Park (SIL Open Font License). Solar images: GONG H-alpha via MAGFiLO, Ahmadzadeh et al. 2024.

## Before going public
- Confirm the solar images in `public/data` may be published.
- Still missing: contact email, resume, Banff photos, Helix, Job Radar, VisionAssist, Energy Dashboard, GreenTrack, Flight Search.
