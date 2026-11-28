import { positionAt, receivedBy, type Observation, type Vec } from "../../core";
import type { Scene } from "./scene";

/** "mine" shows only what has reached the viewer. "restFrame" shows everything as it is now. */
export type ViewMode = "mine" | "restFrame";

export interface Marker {
  pos: Vec;
  label: string;
  color: string;
}

type Point = { x: number; y: number };
type Project = (p: Vec) => Point;

/** Rings fade out over the distance light covers in this many seconds. */
const RING_LIFE = 500;
/** Seconds of the viewer's own clock for which an arriving ring stays visible. */
const FLASH = 3;
/** Seconds for which a person pulses after a message reaches them (rest frame view). */
const PULSE = 1.6;
/** Seconds of recent path drawn behind a moving person. */
const TRAIL = 40;
const INK = "#0b0d12";
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Red for a clock seen running slow, blue for one seen running fast, white for neither. */
export function dopplerColor(doppler: number): string {
  const shift = Math.max(-1, Math.min(1, Math.log2(doppler) / 1.8));
  if (Math.abs(shift) < 0.03) return "#ffffff";
  const hue = shift < 0 ? 8 : 215;
  return `hsl(${hue} 95% ${88 - Math.abs(shift) * 28}%)`;
}

/**
 * Draw one person's view of the world onto a canvas. `project` turns map
 * metres into canvas pixels, so the same drawing works over a street map or
 * on a bare plan of a room.
 */
export function drawScene(
  g: CanvasRenderingContext2D,
  project: Project,
  pxPerMetre: number,
  scene: Scene,
  obs: Observation,
  view: ViewMode,
  markers: Marker[] = [],
): void {
  const { c } = scene.world;
  const t = obs.t;
  const colorOf = (id: string) => scene.people[id]?.color ?? "#ffffff";
  const nameOf = (id: string) => scene.people[id]?.name ?? id;
  const ringLimit = c * RING_LIFE;
  const labels: { at: Point; text: string; sub: string; color: string }[] = [];

  const ring = (centre: Vec, radius: number, color: string, alpha: number, width = 2) => {
    if (radius <= 0 || alpha <= 0) return;
    const p = project(centre);
    g.beginPath();
    g.arc(p.x, p.y, radius * pxPerMetre, 0, Math.PI * 2);
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
    g.globalAlpha = 1;
  };
  const fade = (radius: number) => Math.max(0, 1 - radius / ringLimit) ** 0.7;
  const line = (a: Point, b: Point, color: string, alpha: number, width: number, dash: number[] = []) => {
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.setLineDash(dash);
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  };
  const trail = (id: string) => {
    const path = scene.world.lines[id];
    if (!path) return;
    const steps = 16;
    let prev = project(positionAt(path, t - TRAIL));
    for (let i = 1; i <= steps; i++) {
      const next = project(positionAt(path, t - TRAIL + (TRAIL * i) / steps));
      line(prev, next, colorOf(id), (i / steps) * 0.55, 3);
      prev = next;
    }
  };
  const dot = (p: Vec, color: string, style: "solid" | "ghost" | "self", halo = "") => {
    const q = project(p);
    if (halo) {
      g.beginPath();
      g.arc(q.x, q.y, 11, 0, Math.PI * 2);
      g.strokeStyle = halo;
      g.lineWidth = 3;
      g.stroke();
    }
    g.beginPath();
    g.arc(q.x, q.y, style === "ghost" ? 6 : 7, 0, Math.PI * 2);
    if (style === "ghost") {
      g.setLineDash([3, 3]);
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.stroke();
      g.setLineDash([]);
    } else {
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2;
      g.stroke();
    }
    if (style === "self") {
      g.beginPath();
      g.arc(q.x, q.y, 12, 0, Math.PI * 2);
      g.globalAlpha = 0.45;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1.5;
      g.stroke();
      g.globalAlpha = 1;
    }
    return q;
  };

  if (view === "restFrame") {
    for (const e of scene.world.events) {
      if (e.kind !== "message" || e.t > t) continue;
      const r = c * (t - e.t);
      if (r < ringLimit) ring(e, r, colorOf(e.emitter), fade(r) * 0.9);
    }
    for (const path of Object.values(scene.world.lines)) {
      if (path.samples.length === 0 || path.samples[0]!.t > t) continue;
      trail(path.id);
      const now = positionAt(path, t);
      // A pulse as each message reaches each person.
      for (const r of receivedBy(scene.world, path, t)) {
        const age = t - r.receivedAt;
        if (r.event.kind !== "message" || r.event.emitter === path.id || age > PULSE) continue;
        const q = project(now);
        g.beginPath();
        g.arc(q.x, q.y, 8 + (age / PULSE) * 22, 0, Math.PI * 2);
        g.globalAlpha = 1 - age / PULSE;
        g.strokeStyle = colorOf(r.event.emitter);
        g.lineWidth = 3;
        g.stroke();
        g.globalAlpha = 1;
      }
      if (path.id === obs.id) continue;
      // Where the viewer currently sees this person, joined to where they really are.
      const seen = obs.others.find((o) => o.id === path.id);
      if (seen && Math.hypot(seen.pos.x - now.x, seen.pos.y - now.y) * pxPerMetre > 10) {
        line(project(seen.pos), project(now), colorOf(path.id), 0.6, 1, [2, 4]);
        dot(seen.pos, colorOf(path.id), "ghost");
      }
      labels.push({ at: dot(now, colorOf(path.id), "solid"), text: nameOf(path.id), sub: "", color: colorOf(path.id) });
    }
  } else {
    trail(obs.id);
    for (const e of scene.world.events) {
      if (e.kind !== "message" || e.emitter !== obs.id) continue;
      const r = c * (t - e.t);
      if (r < ringLimit) ring(e, r, "#ffffff", fade(r) * 0.9);
    }
    for (const r of obs.received) {
      if (r.event.emitter === obs.id || r.event.kind !== "message") continue;
      const age = obs.tau - r.receivedTau;
      if (age > FLASH) continue;
      ring(r.event, c * (t - r.event.t), colorOf(r.event.emitter), 1 - age / FLASH, 3);
    }
    for (const seen of obs.others) {
      const shifted = Math.abs(Math.log2(seen.doppler)) > 0.05;
      const lag = t - seen.emittedAt;
      labels.push({
        at: dot(seen.pos, colorOf(seen.id), "solid", shifted ? dopplerColor(seen.doppler) : ""),
        text: nameOf(seen.id),
        sub: lag >= 1 ? `${lag.toFixed(0)} s ago` : "",
        color: colorOf(seen.id),
      });
    }
  }

  for (const marker of markers) {
    const q = project(marker.pos);
    g.beginPath();
    g.moveTo(q.x, q.y - 9);
    g.lineTo(q.x + 9, q.y);
    g.lineTo(q.x, q.y + 9);
    g.lineTo(q.x - 9, q.y);
    g.closePath();
    g.fillStyle = marker.color;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke();
    labels.push({ at: q, text: marker.label, sub: "", color: marker.color });
  }

  if (scene.target) line(project(obs.pos), project(scene.target), "#ffffff", 0.5, 1.5, [6, 6]);
  labels.push({ at: dot(obs.pos, "#ffffff", "self"), text: scene.selfLabel ?? "You", sub: "", color: "#ffffff" });

  // Place labels last, nudging each one clear of those already placed.
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  for (const label of labels.reverse()) {
    g.font = `600 12px ${FONT}`;
    const w = Math.max(g.measureText(label.text).width, label.sub ? g.measureText(label.sub).width : 0) + 4;
    const h = label.sub ? 30 : 16;
    const spots = [
      { x: label.at.x + 13, y: label.at.y - 8 },
      { x: label.at.x + 13, y: label.at.y + 10 },
      { x: label.at.x - 13 - w, y: label.at.y - 8 },
      { x: label.at.x - w / 2, y: label.at.y - 30 },
      { x: label.at.x + 13, y: label.at.y - 28 },
      { x: label.at.x - w / 2, y: label.at.y + 14 },
    ];
    const clear = (s: Point) =>
      placed.every((b) => s.x + w < b.x || b.x + b.w < s.x || s.y + h < b.y || b.y + b.h < s.y);
    const spot = spots.find(clear) ?? spots[0]!;
    placed.push({ ...spot, w, h });
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.lineJoin = "round";
    g.strokeText(label.text, spot.x, spot.y + 12);
    g.fillStyle = label.color;
    g.fillText(label.text, spot.x, spot.y + 12);
    if (label.sub) {
      g.font = `11px ${FONT}`;
      g.strokeText(label.sub, spot.x, spot.y + 26);
      g.globalAlpha = 0.8;
      g.fillText(label.sub, spot.x, spot.y + 26);
      g.globalAlpha = 1;
    }
  }
}

/** Size a canvas for the screen's pixel density and return a cleared drawing context in CSS pixels. */
export function prepare(cv: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } {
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
  return { g, w, h };
}
