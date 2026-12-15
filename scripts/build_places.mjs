// Builds public/data/places.json, the bundled list used for instant search suggestions.
// Contents: cities with 15,000+ people (GeoNames via all-the-cities), regions/states
// and countries (country-state-city). Row: [name, countryCode, lat, lon, kind, importance]
// kind: 0 = city, 1 = region, 2 = country.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const cities = require("all-the-cities");
const root = "node_modules/country-state-city/lib/assets/";
const states = JSON.parse(readFileSync(root + "state.json", "utf8"));
const countries = JSON.parse(readFileSync(root + "country.json", "utf8"));
const r = (n) => Math.round(n * 1e3) / 1e3;
const out = [];
for (const c of cities) {
  if (c.population < 15000) continue;
  out.push([c.name, c.country, r(c.loc.coordinates[1]), r(c.loc.coordinates[0]), 0, c.population]);
}
for (const s of states) if (s.latitude) out.push([s.name, s.countryCode, r(+s.latitude), r(+s.longitude), 1, 400000]);
for (const c of countries) out.push([c.name, c.isoCode, r(+c.latitude), r(+c.longitude), 2, 20000000]);
writeFileSync("public/data/places.json", JSON.stringify(out));
console.log(out.length + " places");
