# Krish Patel, portfolio

A scrolling portfolio set in the real mountains around Banff, made from satellite photographs and measured heights.

```bash
npm install
```
```bash
npm run dev
```

`npm test` checks the scoring rules and data. `npm run build` writes the site to `dist/`.

- `index.html`: all the words.
- `src/valley.js`: the landscape. `src/main.js`: the camera moves (`SHOTS`). `src/flight.js`: flying. `src/games.js`: the things to try.
- `public/photos/`: put photos here and list them in `photos.json` as `[{"file": "lake.jpg", "caption": "...", "alt": "..."}]`. The Banff section appears once there is at least one.
- `tools/get_valley.py` downloads the satellite photo and heights, `tools/build_valley.py` lights them, `tools/build_data.py` makes the market and solar files.

## Credits
Contains modified Copernicus Sentinel data 2024. Heights: Terrain Tiles on AWS, with information licensed under the Open Government Licence - Canada. Font: National Park (SIL Open Font License). Solar images: GONG H-alpha via MAGFiLO, Ahmadzadeh et al. 2024.

## Before going public
- Confirm the solar images in `public/data` may be published.
- Still missing: contact email, resume, Banff photos, Helix, Job Radar, VisionAssist, Energy Dashboard, GreenTrack, Flight Search.
