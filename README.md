# Surfshark server map

An interactive map of Surfshark server locations with nearest-server search. Live at the root of this
GitHub Pages site; the map app is at `/surfshark/`. An independent project, not affiliated with Surfshark.

## Features
- Search any city, region or country (bundled list of ~29,000 places, with a free geocoder fallback),
  or click the map to drop a pin anywhere. The six nearest servers are ranked by great-circle distance.
- Dotted lines with distances, an estimated ping, and green highlighting when a server is in the searched city.
- Virtual servers shown as hollow pins. Favorites, server-type filters, share links, light/dark themes.
- Live load fetched in the browser from Surfshark's feed, with a weekly saved copy as a fallback.

## Develop
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check and build into dist/
```

## Data
| File | Made by | Notes |
| --- | --- | --- |
| `public/data/servers.json` | `scripts/update_servers.py` | Weekly GitHub Action (`update-data.yml`), or run it by hand. One entry per unique city. |
| `public/data/places.json` | `scripts/build_places.mjs` | Search suggestions: cities 15k+ people, regions, countries. Rarely needs rebuilding. |
| `public/data/physical.json` | by hand | Surfshark's feed does not say where a *virtual* server physically runs. Add `"<hostname>": {"name": "Dubai, AE", "lat": 25.2, "lon": 55.27}` to show it. |

The server feed (`api.surfshark.com/v4/server/clusters/all`) is unofficial and undocumented, so it may change.

## Deploy
Pushing to `main` builds and deploys with `deploy.yml`. In the repository settings, Pages must use
**Source: GitHub Actions**. The previous version of this site is kept on the `archive` branch and as a static copy at `/legacy/`.

## Credits
Map tiles by [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Place data from [GeoNames](https://www.geonames.org) via `all-the-cities` and `country-state-city`.
