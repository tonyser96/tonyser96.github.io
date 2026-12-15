# Developing

## Run it locally
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check and build into dist/
```
Stack: Vite + TypeScript, MapLibre GL, tiles from OpenFreeMap. Two pages: the homepage (`index.html`) and the map (`surfshark/index.html`, code in `src/main.ts`).

## Data
| File | Made by | Notes |
| --- | --- | --- |
| `public/data/servers.json` | `scripts/update_servers.py` | Weekly GitHub Action (`update-data.yml`), or run `npm run update-data`. One entry per unique city. Only rewritten when locations change; load numbers are ignored because the page fetches them live. |
| `public/data/places.json` | `scripts/build_places.mjs` | Search suggestions: cities 15k+ people, regions, countries. Rarely needs rebuilding. |
| `public/data/physical.json` | by hand | Surfshark's feed does not say where a *virtual* server physically runs. Add `"<hostname>": {"name": "Dubai, AE", "lat": 25.2, "lon": 55.27}` to show it. |

The server feed (`api.surfshark.com/v4/server/clusters/all`) is unofficial and undocumented, so it may change.

## Weekly update job
`update-data.yml` runs Mondays and from Actions, "Update server data", "Run workflow". Its run summary says "no changes" or lists added, removed and changed locations. It commits only when something changed, then triggers a deploy.

## Deploy
Pushing to `main` builds and deploys with `deploy.yml`. In the repository settings, Pages must use **Source: GitHub Actions**. The previous version of the site is on the `archive` branch and as a static copy at `/legacy/`.
