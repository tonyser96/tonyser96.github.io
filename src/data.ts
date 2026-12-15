import type { PlaceRow, Server } from "./types";

const base = import.meta.env.BASE_URL;
const FEED = "https://api.surfshark.com/v4/server/clusters/all";

interface ServersFile {
  generated: string;
  servers: Omit<Server, "id" | "phys">[];
}

export async function loadServers(): Promise<{ servers: Server[]; generated: string }> {
  const [file, physical] = await Promise.all([
    fetch(`${base}data/servers.json`).then((r) => r.json() as Promise<ServersFile>),
    fetch(`${base}data/physical.json`).then((r) => r.json()).catch(() => ({})) as Promise<
      Record<string, { name: string; lat: number; lon: number }>
    >,
  ]);
  const servers = file.servers.map((s, id) => ({ ...s, id, phys: physical[s.host] }));
  return { servers, generated: file.generated };
}

export const loadPlaces = (): Promise<PlaceRow[]> => fetch(`${base}data/places.json`).then((r) => r.json());

/**
 * Ask Surfshark's feed for current load. Its CORS headers allow this from any origin.
 * Returns the number of locations updated, or 0 if the feed was unreachable.
 */
export async function refreshLoad(servers: Server[]): Promise<number> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(FEED, { signal: ctl.signal });
    if (!res.ok) return 0;
    const feed: { connectionName: string; load: number }[] = await res.json();
    const byHost = new Map(feed.map((f) => [f.connectionName, f.load]));
    let n = 0;
    for (const s of servers) {
      const l = byHost.get(s.host);
      if (l !== undefined) { s.load = l; n++; }
    }
    return n;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/** Free geocoder fallback for places missing from the bundled list. Sends only the typed text. */
export async function geocode(q: string): Promise<{ name: string; lat: number; lon: number } | null> {
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&lang=en`);
  if (!res.ok) return null;
  const f = (await res.json()).features?.[0];
  if (!f) return null;
  const [lon, lat] = f.geometry.coordinates;
  const p = f.properties;
  return { name: [p.name, p.state && p.state !== p.name ? p.state : p.country].filter(Boolean).join(", "), lat, lon };
}
