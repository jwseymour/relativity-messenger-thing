import type { Vec } from "./types";

/** Map origin: Great St Mary's, central Cambridge (approximate). */
export const ORIGIN = { lat: 52.2053, lon: 0.1182 };

const EARTH_RADIUS = 6371008.8;
const RAD = Math.PI / 180;

/** Latitude/longitude to flat metres east (x) and north (y) of the origin. Fine at city scale. */
export function toMetres(lat: number, lon: number, origin = ORIGIN): Vec {
  return {
    x: (lon - origin.lon) * RAD * EARTH_RADIUS * Math.cos(origin.lat * RAD),
    y: (lat - origin.lat) * RAD * EARTH_RADIUS,
  };
}

export function toLatLon(p: Vec, origin = ORIGIN): { lat: number; lon: number } {
  return {
    lat: origin.lat + p.y / (RAD * EARTH_RADIUS),
    lon: origin.lon + p.x / (RAD * EARTH_RADIUS * Math.cos(origin.lat * RAD)),
  };
}
