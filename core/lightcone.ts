import type { Sample, Vec, Worldline } from "./types";
import { positionAt } from "./worldline";

const ITERATIONS = 60;

/**
 * Map time at which the wavefront from `event` reaches the path `w`, looking
 * no later than `until`. Returns null if it hasn't arrived by then, or if the
 * wavefront had already passed the path's starting point before the path began.
 *
 * Relies on the path being slower than c everywhere, which makes
 * c*(t - t_emit) - distance strictly increasing in t.
 */
export function arrivalTime(event: Sample, w: Worldline, c: number, until: number): number | null {
  const first = w.samples[0];
  if (!first) return null;
  const ahead = (t: number) => {
    const p = positionAt(w, t);
    return c * (t - event.t) - Math.hypot(p.x - event.x, p.y - event.y);
  };
  let lo = Math.max(event.t, first.t);
  if (lo > until) return null;
  const atStart = ahead(lo);
  if (atStart === 0) return lo;
  if (atStart > 0) return null;
  if (ahead(until) < 0) return null;
  let hi = until;
  for (let i = 0; i < ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    if (ahead(mid) < 0) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * The map time on path `w` whose light reaches an observer at `observer` at
 * map time `t`: where and when the observer currently sees `w`. Returns null
 * if no light from the path has reached the observer yet.
 */
export function retardedTime(observer: Vec, t: number, w: Worldline, c: number): number | null {
  const first = w.samples[0];
  if (!first || first.t > t) return null;
  const slack = (te: number) => {
    const p = positionAt(w, te);
    return c * (t - te) - Math.hypot(p.x - observer.x, p.y - observer.y);
  };
  if (slack(first.t) < 0) return null;
  let lo = first.t;
  let hi = t;
  for (let i = 0; i < ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    if (slack(mid) >= 0) lo = mid;
    else hi = mid;
  }
  return lo;
}
