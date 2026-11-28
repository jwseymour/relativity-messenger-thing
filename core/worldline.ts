import type { Sample, Vec, Worldline } from "./types";

/** Highest speed a path may have, as a fraction of c. */
export const MAX_BETA = 0.99;

export function gamma(speed: number, c: number): number {
  const b = Math.min(speed / c, MAX_BETA);
  return 1 / Math.sqrt(1 - b * b);
}

/** Index i of the segment [samples[i], samples[i+1]) containing t, or -1 if outside. */
function segmentIndex(w: Worldline, t: number): number {
  const s = w.samples;
  if (s.length < 2 || t < s[0]!.t || t >= s[s.length - 1]!.t) return -1;
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Position at map time t. Before the first sample and after the last one the
 * path is treated as stationary.
 */
export function positionAt(w: Worldline, t: number): Vec {
  const s = w.samples;
  if (s.length === 0) throw new Error(`worldline ${w.id} has no samples`);
  const first = s[0]!;
  const last = s[s.length - 1]!;
  if (t <= first.t) return { x: first.x, y: first.y };
  if (t >= last.t) return { x: last.x, y: last.y };
  const i = segmentIndex(w, t);
  const a = s[i]!;
  const b = s[i + 1]!;
  const f = (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

export function velocityAt(w: Worldline, t: number): Vec {
  const i = segmentIndex(w, t);
  if (i < 0) return { x: 0, y: 0 };
  const a = w.samples[i]!;
  const b = w.samples[i + 1]!;
  const dt = b.t - a.t;
  return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
}

/**
 * The path's own elapsed time at map time t, counted from its first sample.
 * Returns 0 before the path starts.
 */
export function properTimeAt(w: Worldline, t: number, c: number): number {
  const s = w.samples;
  if (s.length === 0 || t <= s[0]!.t) return 0;
  let tau = 0;
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i]!;
    const b = s[i + 1]!;
    if (t <= a.t) break;
    const dt = b.t - a.t;
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / dt;
    const rate = 1 / gamma(speed, c);
    tau += (Math.min(t, b.t) - a.t) * rate;
  }
  const last = s[s.length - 1]!;
  if (t > last.t) tau += t - last.t;
  return tau;
}

/**
 * Add a raw position reading to the path. If the reading would need a speed
 * above MAX_BETA * c, the stored point only moves as far as allowed, so the
 * avatar lags behind and catches up later. Readings that are not later than
 * the last sample are ignored. Returns the stored sample, or null if ignored.
 */
export function appendSample(w: Worldline, raw: Sample, c: number): Sample | null {
  const s = w.samples;
  const last = s[s.length - 1];
  if (!last) {
    const first = { t: raw.t, x: raw.x, y: raw.y };
    s.push(first);
    return first;
  }
  const dt = raw.t - last.t;
  if (dt <= 0) return null;
  const dx = raw.x - last.x;
  const dy = raw.y - last.y;
  const dist = Math.hypot(dx, dy);
  const max = MAX_BETA * c * dt;
  const f = dist > max ? max / dist : 1;
  const stored = { t: raw.t, x: last.x + dx * f, y: last.y + dy * f };
  s.push(stored);
  return stored;
}
