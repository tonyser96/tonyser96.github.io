const R = Math.PI / 180;

/** Great-circle distance in km. */
export function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = Math.sin(((lat2 - lat1) * R) / 2) ** 2 +
    Math.cos(lat1 * R) * Math.cos(lat2 * R) * Math.sin(((lon2 - lon1) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

/** Estimated round-trip latency in ms from distance (about 1 ms per 100 km, plus overhead). */
export const pingEstimate = (d: number): number => Math.max(2, Math.round(d / 50 + 4));

/**
 * Points along the great-circle path between two coordinates, as [lon, lat].
 * Longitudes are unwrapped so the line is continuous across the antimeridian.
 */
export function arc(lon1: number, lat1: number, lon2: number, lat2: number, steps = 48): [number, number][] {
  const p1 = lat1 * R, l1 = lon1 * R, p2 = lat2 * R, l2 = lon2 * R;
  const d = 2 * Math.asin(Math.sqrt(
    Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-9) return [[lon1, lat1], [lon2, lat2]];
  const out: [number, number][] = [];
  let prev = lon1;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, a = Math.sin((1 - f) * d) / Math.sin(d), b = Math.sin(f * d) / Math.sin(d);
    const x = a * Math.cos(p1) * Math.cos(l1) + b * Math.cos(p2) * Math.cos(l2);
    const y = a * Math.cos(p1) * Math.sin(l1) + b * Math.cos(p2) * Math.sin(l2);
    const z = a * Math.sin(p1) + b * Math.sin(p2);
    let lon = Math.atan2(y, x) / R;
    const lat = Math.atan2(z, Math.hypot(x, y)) / R;
    while (lon - prev > 180) lon -= 360;
    while (prev - lon > 180) lon += 360;
    prev = lon;
    out.push([lon, lat]);
  }
  return out;
}

export const fmt = (n: number): string => Math.round(n).toLocaleString();
export const norm = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
