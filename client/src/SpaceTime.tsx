import { useEffect, useRef, useState, type RefObject } from "react";
import { arrivalTime, positionAt, type Observation, type Vec } from "../../core";
import { prepare } from "./draw";
import type { Scene } from "./scene";
import { Segmented } from "./ui";

interface Props {
  scene: Scene;
  live: RefObject<Observation | null>;
  /** Pixels at the bottom to keep clear, for a caption drawn over the view. */
  bottomInset?: number;
}

/** Seconds of history that can be shown. */
const SPANS = [120, 300, 900];
/** Viewing angle above the ground plane; sets how squashed the ground looks. */
const TILT = 0.5;
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

/**
 * The rest frame drawn with the ground flat and time running upwards.
 * Time is scaled by c, so light always travels along 45 degree lines.
 */
export function SpaceTime(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [span, setSpan] = useState(300);
  const state = useRef({ spin: 0.5, span, props });
  state.current.span = span;
  state.current.props = props;
  const drag = useRef<{ x: number; spin: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const { spin, span, props } = state.current;
      const { scene } = props;
      const obs = props.live.current;
      const cv = canvas.current;
      if (!obs || !cv) return;
      const { g, w, h } = prepare(cv);

      const { c } = scene.world;
      const now = obs.t;
      const start = now - span;
      const depth = c * span;
      // Wide enough for the viewer's past light cone and for everyone present, within reason.
      let furthest = 0;
      for (const line of Object.values(scene.world.lines)) {
        if (line.samples.length === 0) continue;
        const p = positionAt(line, now);
        furthest = Math.max(furthest, Math.hypot(p.x - obs.pos.x, p.y - obs.pos.y));
      }
      const radius = Math.max(depth, 20, Math.min(furthest * 1.08, depth * 2.5));
      const room = h - (w > 760 ? (props.bottomInset ?? 0) : 0);
      const up = Math.sqrt(1 - TILT * TILT);
      // On wide screens the control panel sits on the left, so shift the drawing clear of it.
      const inset = w > 900 ? 320 : 0;
      const scale = Math.min(((w - inset) * 0.46) / radius, (room * 0.8) / (depth * up + 2 * radius * TILT));
      const cx = inset + (w - inset) / 2;
      const top = room * 0.08 + radius * TILT * scale;
      const cos = Math.cos(spin);
      const sin = Math.sin(spin);

      const project = (p: Vec, t: number) => {
        const dx = p.x - obs.pos.x;
        const dy = p.y - obs.pos.y;
        return {
          x: cx + (dx * cos - dy * sin) * scale,
          y: top - ((dx * sin + dy * cos) * TILT + c * (t - now) * up) * scale,
        };
      };
      const disc = (centre: Vec, t: number, r: number, color: string, alpha: number, width = 1, fill = "") => {
        const p = project(centre, t);
        g.beginPath();
        g.ellipse(p.x, p.y, r * scale, r * scale * TILT, 0, 0, Math.PI * 2);
        g.globalAlpha = alpha;
        if (fill) {
          g.fillStyle = fill;
          g.fill();
        }
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
        g.globalAlpha = 1;
      };
      const segment = (
        a: Vec,
        ta: number,
        b: Vec,
        tb: number,
        color: string,
        alpha: number,
        width: number,
        dash: number[] = [],
      ) => {
        // Clip to the visible stretch of time.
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

      // The floor (the past) and the ceiling (now).
      disc(obs.pos, start, radius, "#8a93a8", 0.5, 1, "rgba(120, 140, 190, 0.06)");
      disc(obs.pos, now, radius, "#8a93a8", 0.7, 1, "rgba(120, 140, 190, 0.05)");

      // The viewer's past light cone: everything they can see right now lies on it.
      for (const side of [-1, 1]) {
        const edge = { x: obs.pos.x + side * depth * cos, y: obs.pos.y - side * depth * sin };
        segment(edge, start, obs.pos, now, "#ffffff", 0.2, 1);
      }
      disc(obs.pos, start, depth, "#ffffff", 0.2);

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
          segment(e, e.t, positionAt(line, at), at, color, 0.75, 1.2);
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

      // The light reaching the viewer now from each other person.
      for (const seen of obs.others) {
        segment(seen.pos, seen.emittedAt, obs.pos, now, "#ffffff", 0.5, 1, [3, 4]);
      }

      // Everyone's path, with a faint shadow on the floor showing where they went.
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
          const a = positionAt(line, ta);
          const b = positionAt(line, tb);
          const pa = project(a, start);
          const pb = project(b, start);
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.globalAlpha = 0.25;
          g.strokeStyle = color;
          g.lineWidth = 1.5;
          g.stroke();
          g.globalAlpha = 1;
          segment(a, ta, b, tb, color, 1, line.id === obs.id ? 3.2 : 2.2);
        }
        const head = project(positionAt(line, now), now);
        g.beginPath();
        g.arc(head.x, head.y, 5, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
        g.font = `600 12px ${FONT}`;
        g.lineWidth = 3;
        g.strokeStyle = "#0b0d12";
        g.lineJoin = "round";
        const name = line.id === obs.id ? (scene.selfLabel ?? "You") : (scene.people[line.id]?.name ?? line.id);
        g.strokeText(name, head.x + 9, head.y - 6);
        g.fillText(name, head.x + 9, head.y - 6);
      }

      g.font = `11px ${FONT}`;
      g.fillStyle = "#9097a8";
      g.fillText("now", cx + radius * scale + 8, top + 4);
      g.fillText(span >= 120 ? `${span / 60} min ago` : `${span} s ago`, cx + radius * scale + 8, top + depth * up * scale + 4);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="view spacetime">
      <canvas
        ref={canvas}
        className="fill"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, spin: state.current.spin };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) state.current.spin = drag.current.spin + (e.clientX - drag.current.x) * 0.008;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <div className="corner">
        <span className="note">Time runs upwards. Light travels at 45°. Drag to turn.</span>
        <Segmented
          label="History shown"
          value={span}
          onChange={setSpan}
          options={SPANS.map((s) => ({ value: s, label: `${s / 60} min` }))}
        />
      </div>
    </div>
  );
}
