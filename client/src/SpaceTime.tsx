import { useEffect, useRef, useState } from "react";
import { arrivalTime, positionAt, type Observation, type Vec } from "../../core";
import { clockOf, type Scene } from "./scene";

interface Props {
  scene: Scene;
  obs: Observation;
}

/** Seconds of history shown. */
const WINDOWS = [120, 300, 900];
/** Viewing angle above the ground plane; sets how squashed the map looks. */
const TILT = 0.5;

/**
 * Cambridge's rest frame drawn with the map flat and time running upwards.
 * Time is scaled by c, so light always travels along 45 degree lines.
 */
export function SpaceTime({ scene, obs }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [spin, setSpin] = useState(0.5);
  const [span, setSpan] = useState(300);
  const drag = useRef<{ x: number; spin: number } | null>(null);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const { c } = scene.world;
    const now = obs.t;
    const start = now - span;
    const depth = c * span;
    // Fit the cone of everything that could have reached "now" into the view.
    const radius = Math.max(depth, 600);
    const up = Math.sqrt(1 - TILT * TILT);
    const scale = Math.min((w * 0.46) / radius, (h * 0.8) / (depth * up + 2 * radius * TILT));
    const cx = w / 2;
    const top = h * 0.1 + radius * TILT * scale;
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);

    const project = (p: Vec, t: number) => {
      const dx = p.x - obs.pos.x;
      const dy = p.y - obs.pos.y;
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      return {
        x: cx + rx * scale,
        y: top - (ry * TILT + c * (t - now) * up) * scale,
      };
    };
    const disc = (centre: Vec, t: number, r: number, color: string, alpha: number, width = 1) => {
      const p = project(centre, t);
      g.beginPath();
      g.ellipse(p.x, p.y, r * scale, r * scale * TILT, 0, 0, Math.PI * 2);
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
      g.globalAlpha = 1;
    };
    const segment = (a: Vec, ta: number, b: Vec, tb: number, color: string, alpha: number, width: number, dash: number[] = []) => {
      // Clip to the visible time window.
      if (tb < start || ta > now) return;
      const lerp = (t: number): Vec => {
        const f = tb === ta ? 0 : (t - ta) / (tb - ta);
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      };
      const t0 = Math.max(ta, start);
      const t1 = Math.min(tb, now);
      const p = project(lerp(t0), t0);
      const q = project(lerp(t1), t1);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(q.x, q.y);
      g.setLineDash(dash);
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    };
    const colorOf = (id: string) => scene.people[id]?.color ?? "#fff";

    // Floor (the start of the window) and ceiling (now).
    disc(obs.pos, start, radius, "#8a93a8", 0.35);
    disc(obs.pos, now, radius, "#8a93a8", 0.6);

    // Your past light cone: everything you can see right now lies on it.
    for (const side of [-1, 1]) {
      const edge = { x: obs.pos.x + side * depth * cos, y: obs.pos.y - side * depth * sin };
      segment(edge, start, obs.pos, now, "#ffffff", 0.18, 1);
    }
    disc(obs.pos, start, depth, "#ffffff", 0.18);

    // Messages: a ring on the "now" plane, and a ray to each person it has reached.
    for (const e of scene.world.events) {
      if (e.kind !== "message" || e.t > now) continue;
      const color = colorOf(e.emitter);
      const r = c * (now - e.t);
      if (r < radius) disc(e, now, r, color, 0.55, 1.5);
      for (const line of Object.values(scene.world.lines)) {
        if (line.id === e.emitter) continue;
        const at = arrivalTime(e, line, c, now);
        if (at === null) continue;
        segment(e, e.t, positionAt(line, at), at, color, 0.8, 1.2);
        if (at >= start) {
          const p = project(positionAt(line, at), at);
          g.beginPath();
          g.arc(p.x, p.y, 3, 0, Math.PI * 2);
          g.fillStyle = color;
          g.fill();
        }
      }
      if (e.t >= start) {
        const p = project(e, e.t);
        g.beginPath();
        g.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
        g.strokeStyle = "#0b0d12";
        g.lineWidth = 1.5;
        g.stroke();
      }
    }

    // What you see: the light reaching you now from each other person.
    for (const seen of obs.others) {
      segment(seen.pos, seen.emittedAt, obs.pos, now, "#ffffff", 0.5, 1, [3, 4]);
    }

    // Everyone's path through the window.
    for (const line of Object.values(scene.world.lines)) {
      const color = colorOf(line.id);
      const first = line.samples[0];
      if (!first || first.t > now) continue;
      // A path only exists from its first sample onwards.
      const from = Math.max(start, first.t);
      const times = [from, ...line.samples.map((s) => s.t).filter((t) => t > from && t < now), now];
      for (let i = 0; i + 1 < times.length; i++) {
        const ta = times[i]!;
        const tb = times[i + 1]!;
        segment(positionAt(line, ta), ta, positionAt(line, tb), tb, color, 1, line.id === scene.me ? 3 : 2.2);
      }
      const head = project(positionAt(line, now), now);
      g.beginPath();
      g.arc(head.x, head.y, 5, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.font = "600 12px system-ui, sans-serif";
      g.fillText(scene.people[line.id]?.name ?? line.id, head.x + 9, head.y - 6);
    }

    g.font = "11px system-ui, sans-serif";
    g.fillStyle = "#9097a8";
    g.fillText("now", cx + radius * scale + 8, top + 4);
    g.fillText(`${span} s ago`, cx + radius * scale + 8, top + depth * up * scale + 4);
  });

  return (
    <div className="map spacetime">
      <canvas
        ref={canvas}
        className="map-base"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, spin };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) setSpin(drag.current.spin + (e.clientX - drag.current.x) * 0.008);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <div className="spacetime-controls">
        <span className="readout">Time runs upwards. Light travels at 45°. Drag to turn.</span>
        <div className="row" role="group" aria-label="History shown">
          {WINDOWS.map((s) => (
            <button key={s} className={span === s ? "on" : ""} onClick={() => setSpan(s)}>
              {s / 60} min
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
