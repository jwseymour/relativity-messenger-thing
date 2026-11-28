import { toMetres } from "./geo";
import type { Worldline } from "./types";
import { appendSample } from "./worldline";

export interface TrackPoint {
  lat: number;
  lon: number;
  /** Seconds since 1970, or null if the file has no times. */
  time: number | null;
}

/** Read the track points out of a GPX file. */
export function parseGpx(text: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  const point = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g;
  for (let m = point.exec(text); m; m = point.exec(text)) {
    const lat = Number(/\blat\s*=\s*["']([^"']+)["']/.exec(m[1]!)?.[1]);
    const lon = Number(/\blon\s*=\s*["']([^"']+)["']/.exec(m[1]!)?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const stamp = /<time>\s*([^<]+?)\s*<\/time>/.exec(m[2] ?? "")?.[1];
    const ms = stamp ? Date.parse(stamp) : NaN;
    points.push({ lat, lon, time: Number.isFinite(ms) ? ms / 1000 : null });
  }
  return points;
}

/**
 * Turn a recorded track into a path that starts at map time `startT`.
 * Points without times are taken to be one second apart. Speeds above the
 * limit are held back in the same way as live readings.
 */
export function trackToWorldline(id: string, points: TrackPoint[], startT: number, c: number): Worldline {
  const line: Worldline = { id, samples: [] };
  const first = points[0]?.time ?? null;
  points.forEach((p, i) => {
    const elapsed = first !== null && p.time !== null ? p.time - first : i;
    appendSample(line, { t: startT + elapsed, ...toMetres(p.lat, p.lon) }, c);
  });
  return line;
}
