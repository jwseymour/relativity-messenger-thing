import { Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef } from "react";
import { ORIGIN, positionAt, toLatLon, toMetres, type Observation, type Vec } from "../../core";
import { clockOf, type Scene } from "./scene";

export type ViewMode = "mine" | "restFrame";

interface Props {
  scene: Scene;
  obs: Observation;
  view: ViewMode;
  onPick: (target: Vec) => void;
  /** Extra labelled places to draw, such as a puzzle destination. */
  markers?: { pos: Vec; label: string; color: string }[];
  /** Where the map starts. Defaults to central Cambridge. */
  centre?: Vec;
  zoom?: number;
}

// The bundler does not pick up the map worker by itself, so point at it explicitly.
setWorkerUrl(new URL(workerUrl, location.href).href);

/** Rings are drawn until they are this many metres across, fading as they grow. */
const RING_LIMIT = 4500;
/** Seconds of the player's own clock for which an arriving ring stays visible. */
const FLASH = 3;

/** Red for a clock seen running slow, blue for one seen running fast. */
export function dopplerColor(doppler: number): string {
  const shift = Math.max(-1, Math.min(1, Math.log2(doppler) / 1.8));
  if (Math.abs(shift) < 0.03) return "#ffffff";
  const hue = shift < 0 ? 8 : 215;
  return `hsl(${hue} 95% ${88 - Math.abs(shift) * 28}%)`;
}

export function MapView({ scene, obs, view, onPick, centre, zoom, markers }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    const start = centre ? toLatLon(centre) : null;
    const m = new MapLibreMap({
      container: holder.current!,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: start ? [start.lon, start.lat] : [ORIGIN.lon, ORIGIN.lat],
      zoom: zoom ?? 14,
      // Rings are drawn as circles, which is only right for a flat, untilted map.
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
    });
    m.on("click", (e) => pick.current(toMetres(e.lngLat.lat, e.lngLat.lng)));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const cv = canvas.current;
    if (!m || !cv) return;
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

    const px = (p: Vec) => {
      const ll = toLatLon(p);
      return m.project([ll.lon, ll.lat]);
    };
    const a = px(obs.pos);
    const b = px({ x: obs.pos.x + 1000, y: obs.pos.y });
    const pxPerMetre = Math.hypot(b.x - a.x, b.y - a.y) / 1000;
    const { c } = scene.world;
    const t = obs.t;

    const ring = (centre: Vec, radius: number, color: string, alpha: number, width = 2) => {
      if (radius <= 0 || alpha <= 0) return;
      const p = px(centre);
      g.beginPath();
      g.arc(p.x, p.y, radius * pxPerMetre, 0, Math.PI * 2);
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
      g.globalAlpha = 1;
    };
    const dot = (p: Vec, color: string, label: string, hollow = false, sub = "") => {
      const q = px(p);
      g.beginPath();
      g.arc(q.x, q.y, 7, 0, Math.PI * 2);
      if (hollow) {
        g.setLineDash([3, 3]);
        g.strokeStyle = color;
        g.lineWidth = 2;
        g.stroke();
        g.setLineDash([]);
      } else {
        g.fillStyle = color;
        g.fill();
        g.strokeStyle = "#0b0d12";
        g.lineWidth = 2;
        g.stroke();
      }
      g.font = "600 12px system-ui, sans-serif";
      g.fillStyle = color;
      g.fillText(label, q.x + 11, q.y + 4);
      if (sub) {
        g.font = "11px system-ui, sans-serif";
        g.globalAlpha = 0.75;
        g.fillText(sub, q.x + 11, q.y + 18);
        g.globalAlpha = 1;
      }
    };
    const fade = (radius: number) => Math.max(0, 1 - radius / RING_LIMIT);

    if (view === "restFrame") {
      // Everything as it is right now in Cambridge's rest frame.
      for (const e of scene.world.events) {
        if (e.kind !== "message" || e.t > t) continue;
        const r = c * (t - e.t);
        ring(e, r, scene.people[e.emitter]?.color ?? "#fff", fade(r) * 0.9);
      }
      for (const seen of obs.others) {
        const now = positionAt(scene.world.lines[seen.id]!, t);
        const from = px(seen.pos);
        const to = px(now);
        g.beginPath();
        g.moveTo(from.x, from.y);
        g.lineTo(to.x, to.y);
        g.setLineDash([2, 4]);
        g.strokeStyle = scene.people[seen.id]?.color ?? "#fff";
        g.globalAlpha = 0.6;
        g.lineWidth = 1;
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
        dot(seen.pos, scene.people[seen.id]?.color ?? "#fff", "", true);
      }
      for (const line of Object.values(scene.world.lines)) {
        if (line.id === scene.me) continue;
        const who = scene.people[line.id];
        dot(positionAt(line, t), who?.color ?? "#fff", who?.name ?? line.id);
      }
    } else {
      // Only what has reached the player, plus the player's own outgoing rings.
      for (const e of scene.world.events) {
        if (e.kind !== "message" || e.emitter !== scene.me) continue;
        const r = c * (t - e.t);
        ring(e, r, "#ffffff", fade(r) * 0.9);
      }
      for (const r of obs.received) {
        if (r.event.emitter === scene.me || r.event.kind !== "message") continue;
        const age = obs.tau - r.receivedTau;
        if (age > FLASH) continue;
        const color = scene.people[r.event.emitter]?.color ?? "#fff";
        ring(r.event, c * (t - r.event.t), color, 1 - age / FLASH, 3);
      }
      for (const seen of obs.others) {
        const who = scene.people[seen.id];
        const lag = t - seen.emittedAt;
        dot(seen.pos, dopplerColor(seen.doppler), who?.name ?? seen.id, false, `${lag.toFixed(0)} s ago`);
      }
    }

    for (const marker of markers ?? []) {
      const q = px(marker.pos);
      g.beginPath();
      g.moveTo(q.x, q.y - 9);
      g.lineTo(q.x + 9, q.y);
      g.lineTo(q.x, q.y + 9);
      g.lineTo(q.x - 9, q.y);
      g.closePath();
      g.fillStyle = marker.color;
      g.fill();
      g.strokeStyle = "#0b0d12";
      g.lineWidth = 2;
      g.stroke();
      g.font = "600 12px system-ui, sans-serif";
      g.fillText(marker.label, q.x - g.measureText(marker.label).width / 2, q.y - 15);
    }

    if (scene.target) {
      const from = px(obs.pos);
      const to = px(scene.target);
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.lineTo(to.x, to.y);
      g.setLineDash([6, 6]);
      g.strokeStyle = "#ffffff";
      g.globalAlpha = 0.5;
      g.lineWidth = 1.5;
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
    dot(obs.pos, "#ffffff", scene.selfLabel ?? "You");
  });

  return (
    <div className="map">
      <div ref={holder} className="map-base" />
      <canvas ref={canvas} className="map-overlay" />
    </div>
  );
}
