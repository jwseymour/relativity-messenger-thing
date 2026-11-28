import { useEffect, useRef, useState, type RefObject } from "react";
import type { Observation } from "../../core";

/** How often the React side of the screen is refreshed, in milliseconds. Canvases redraw every frame. */
const PANEL_REFRESH = 100;

/**
 * Runs `tick` every animation frame with the seconds elapsed since the last
 * one. The latest observation is always available in `live` for canvases,
 * while `obs` updates only a few times a second so panels stay cheap.
 */
export function useTicker(tick: (dt: number) => Observation | null): {
  obs: Observation | null;
  live: RefObject<Observation | null>;
} {
  const live = useRef<Observation | null>(null);
  const [obs, setObs] = useState<Observation | null>(null);
  const latest = useRef(tick);
  latest.current = tick;

  useEffect(() => {
    let frame = 0;
    let before = performance.now();
    let shown = -Infinity;
    const loop = (now: number) => {
      // Cap the step so a tab left in the background doesn't lurch forward.
      const dt = Math.min((now - before) / 1000, 0.1);
      before = now;
      live.current = latest.current(dt);
      if (now - shown >= PANEL_REFRESH) {
        shown = now;
        setObs(live.current);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return { obs, live };
}
