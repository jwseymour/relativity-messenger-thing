import { Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState, type RefObject } from "react";
import { ORIGIN, toLatLon, toMetres, type Observation, type Vec } from "../../core";
import { drawScene, prepare, type Marker, type ViewMode } from "./draw";
import type { Scene } from "./scene";

// The bundler does not pick up the map worker by itself, so point at it explicitly.
setWorkerUrl(new URL(workerUrl, location.href).href);

interface Props {
  scene: Scene;
  /** The latest observation, read every frame. */
  live: RefObject<Observation | null>;
  view: ViewMode;
  onPick?: (target: Vec) => void;
  /** Extra labelled places to draw, such as a puzzle destination. */
  markers?: Marker[];
  /** Where the map starts. Defaults to central Cambridge. */
  centre?: Vec;
  zoom?: number;
  /** Keep the viewer in the middle of the map until they pan away. */
  follow?: boolean;
}

/** How far, in pixels, the viewer may drift from the middle before a following map re-centres. */
const DRIFT = 90;

/** A street map of Cambridge with the scene drawn on top. */
export function MapView(props: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [following, setFollowing] = useState(props.follow ?? false);
  const followingRef = useRef(following);
  followingRef.current = following;

  useEffect(() => {
    const first = latest.current;
    const start = first.centre ? toLatLon(first.centre) : ORIGIN;
    const m = new MapLibreMap({
      container: holder.current!,
      style: "https://tiles.openfreemap.org/styles/dark",
      center: [start.lon, start.lat],
      zoom: first.zoom ?? 14,
      // Rings are drawn as circles, which is only right for a flat, untilted map.
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
    });
    m.on("click", (e) => latest.current.onPick?.(toMetres(e.lngLat.lat, e.lngLat.lng)));
    m.on("dragstart", () => setFollowing(false));
    map.current = m;

    let frame = 0;
    let lastEase = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const { scene, live, view, markers } = latest.current;
      const obs = live.current;
      const cv = canvas.current;
      if (!obs || !cv) return;
      const { g, w, h } = prepare(cv);
      const px = (p: Vec) => {
        const ll = toLatLon(p);
        return m.project([ll.lon, ll.lat]);
      };
      const a = px(obs.pos);
      const b = px({ x: obs.pos.x + 1000, y: obs.pos.y });
      drawScene(g, px, Math.hypot(b.x - a.x, b.y - a.y) / 1000, scene, obs, view, markers);
      if (followingRef.current && now - lastEase > 1200 && Math.hypot(a.x - w / 2, a.y - h / 2) > DRIFT) {
        lastEase = now;
        const ll = toLatLon(obs.pos);
        m.easeTo({ center: [ll.lon, ll.lat], duration: 800 });
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      m.remove();
      map.current = null;
    };
  }, []);

  return (
    <div className={props.onPick ? "view map pickable" : "view map"}>
      <div ref={holder} className="fill" />
      <canvas ref={canvas} className="fill overlay" />
      {props.follow && !following && (
        <button className="recentre" onClick={() => setFollowing(true)}>
          Centre on me
        </button>
      )}
    </div>
  );
}
