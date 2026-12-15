# Surfshark server map

**Find the nearest Surfshark server to anywhere.**
Live at **https://tonyser96.github.io/surfshark/**

An interactive map of every Surfshark server location. Search a place, or drop a pin anywhere, and see the closest servers ranked by distance. An independent project, not affiliated with Surfshark.

## How to use it
- **Search:** type any city, region or country in the search bar (press `/` to jump to it). Pick a suggestion, or choose "Search more places" for anything not listed.
- **Drop a pin:** click anywhere on the map, even in the middle of the ocean.
- **Read the results:** the map draws dotted lines to the six nearest server locations, with the distance on each. The strip at the bottom lists the closest three with an estimated ping. Choose one (a chip, a list row, or a pin on the map) to highlight its line, distance and pin. **See all** opens the full list.
- **Exact matches:** if a server is in the city you searched, it is highlighted in green.
- **Virtual servers:** hollow pins and a VIRTUAL tag mark locations that are not physically where they say. If all six results are virtual, a seventh row shows the nearest physical server.
- **Menu (☰):** filter by server type (standard, static IP, obfuscated), show only favorites, copy a share link to your current search, and switch between light, dark or system theme.
- **Favorites:** star a location in the list. Favorites are saved in your browser only.
- **Copy a hostname:** use Copy on any row of the list.

## About the data
- Server locations come from Surfshark's public server list and are refreshed weekly. Server load is fetched live when the page opens.
- Distances are straight-line (great-circle). Ping is an estimate from distance, not a measurement.
- Surfshark does not publish where virtual servers physically run, so that is not shown yet.

## Privacy
No accounts and no tracking scripts. The map tiles come from OpenFreeMap, so they see your IP address like any website you load from. Text you type is sent to a third-party place-lookup service (Photon) only if you choose "Search more places".

## Credits
Map tiles by [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Place names from [GeoNames](https://www.geonames.org) (CC BY 4.0).

For developers (running it locally, how the data updates, deploying): see [docs/DEVELOPING.md](docs/DEVELOPING.md).
