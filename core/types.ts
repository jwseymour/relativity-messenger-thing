/** Map-frame position in metres. */
export interface Vec {
  x: number;
  y: number;
}

/** One point on a path: map time in seconds, position in metres. */
export interface Sample extends Vec {
  t: number;
}

/** A user's path through space and time, linear between samples. */
export interface Worldline {
  id: string;
  samples: Sample[];
}

/** Anything emitted from a path that spreads outwards at c. */
export interface WorldEvent<P = unknown> extends Sample {
  id: string;
  emitter: string;
  /** Emitter's own clock at emission. */
  tau: number;
  kind: string;
  payload: P;
  /** Ids of events the emitter had received (or sent) before emitting this. */
  seen: string[];
}

export interface World {
  /** Speed of light in m/s. */
  c: number;
  lines: Record<string, Worldline>;
  events: WorldEvent[];
}

/** 20 mph in m/s. */
export const DEFAULT_C = 8.9408;
