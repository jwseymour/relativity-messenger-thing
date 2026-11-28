import { useEffect, useRef, type RefObject } from "react";
import { positionAt, type Observation, type Vec } from "../../core";
import { drawScene, prepare, type ViewMode } from "./draw";
import type { Scene } from "./scene";

interface Props {
  scene: Scene;
  live: RefObject<Observation | null>;
  view: ViewMode;
  /** Label drawn along the top edge, which is the direction of increasing y. */
  topLabel?: string;
}

/** The plan always shows at least this many metres across, so two neighbours don't fill the screen. */
const SMALLEST = 14;

/**
 * A bare top-down plan with no street map, scaled to fit everyone in the
 * room. Used when people are metres apart, where a map shows nothing useful.
 */
export function PlanView(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let frame = 0;
    // The fitted frame eases towards its target so the plan doesn't jump when someone joins.
    let fit: { cx: number; cy: number; span: number } | null = null;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const { scene, live, view, topLabel } = latest.current;
      const obs = live.current;
      const cv = canvas.current;
      if (!obs || !cv) return;
      const { g, w, h } = prepare(cv);

      const points = Object.values(scene.world.lines)
        .filter((l) => l.samples.length > 0)
        .map((l) => positionAt(l, obs.t));
      points.push(obs.pos);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const target = {
        cx: (Math.min(...xs) + Math.max(...xs)) / 2,
        cy: (Math.min(...ys) + Math.max(...ys)) / 2,
        span: Math.max(SMALLEST, (Math.max(...xs) - Math.min(...xs)) * 1.3, (Math.max(...ys) - Math.min(...ys)) * 1.3),
      };
      fit = fit
        ? {
            cx: fit.cx + (target.cx - fit.cx) * 0.08,
            cy: fit.cy + (target.cy - fit.cy) * 0.08,
            span: fit.span + (target.span - fit.span) * 0.08,
          }
        : target;
      const scale = (Math.min(w, h) * 0.86) / fit.span;
      const { cx, cy } = fit;
      const project = (p: Vec) => ({ x: w / 2 + (p.x - cx) * scale, y: h / 2 - (p.y - cy) * scale });

      // A faint metre grid for a sense of scale.
      const step = fit.span > 60 ? 10 : fit.span > 25 ? 5 : 1;
      g.strokeStyle = "rgba(255, 255, 255, 0.05)";
      g.lineWidth = 1;
      g.beginPath();
      for (let x = Math.ceil((cx - w / 2 / scale) / step) * step; x < cx + w / 2 / scale; x += step) {
        const sx = project({ x, y: 0 }).x;
        g.moveTo(sx, 0);
        g.lineTo(sx, h);
      }
      for (let y = Math.ceil((cy - h / 2 / scale) / step) * step; y < cy + h / 2 / scale; y += step) {
        const sy = project({ x: 0, y }).y;
        g.moveTo(0, sy);
        g.lineTo(w, sy);
      }
      g.stroke();
      g.font = "600 11px system-ui, sans-serif";
      g.fillStyle = "rgba(255, 255, 255, 0.4)";
      if (topLabel) g.fillText(topLabel.toUpperCase(), w / 2 - g.measureText(topLabel.toUpperCase()).width / 2, 22);
      g.fillText(`grid: ${step} m`, 12, h - 12);

      drawScene(g, project, scale, scene, obs, view);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="view plan">
      <canvas ref={canvas} className="fill" />
    </div>
  );
}
