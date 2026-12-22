# Krish Patel, portfolio

Four projects, each with what it is, why it matters, how it went, and a short game with a score.

```bash
npm install
```
```bash
npm run dev
```

`npm test` checks the scoring rules and data. `npm run build` writes the site to `dist/`.

- `index.html`: all the words.
- `src/games.js`: the project games. `src/scores.js`: best scores, kept in the visitor's own browser. `src/profile.js`: the market chart.
- `public/img/`: the full-screen photographs, each at 3000 and 1500 pixels wide.
- `src/valley.js`, `src/flight.js`: the flight over Mount Aspiring, only downloaded when someone starts it. `public/aspiring/` holds 144 sharp photo tiles (1 metre a pixel), a coarser surround, and heights.
- `public/photos/`: put photos here and list them in `photos.json` as `[{"file": "lake.jpg", "caption": "...", "alt": "..."}]`. The Banff section appears once there is at least one.
- `tools/build_aspiring.py` turns the New Zealand survey photos and heights into the files the flight uses. `tools/build_data.py` makes the market and solar files.

## Credits
Photographs from Unsplash (Unsplash License): Meina Yin, NASA, Gene Dizon, Berkan Küçükgül, Evgeni Tcherkasski, Nunzio Guerrera. Flight: Otago 0.3 m Rural Aerial Photos (2017-2019), 1 m LiDAR and 8 m contour elevation, sourced from the LINZ Data Service and licensed for reuse under CC BY 4.0; adapted. The far northwest corner contains modified Copernicus Sentinel data 2019. Place names: Wikidata (CC0) and OpenStreetMap contributors (ODbL). Font: National Park (SIL Open Font License). Solar images: GONG H-alpha via MAGFiLO, Ahmadzadeh et al. 2024.

## Before going public
- Confirm the solar images in `public/data` may be published.
- Still missing: contact email, resume, Banff photos, Helix, VisionAssist, Energy Dashboard, GreenTrack, Flight Search.
