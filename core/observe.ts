import type { Vec, World, WorldEvent, Worldline } from "./types";
import { arrivalTime, retardedTime } from "./lightcone";
import { gamma, positionAt, properTimeAt, velocityAt } from "./worldline";

export interface ReceivedEvent {
  event: WorldEvent;
  /** Map time of arrival. */
  receivedAt: number;
  /** Observer's own clock at arrival. */
  receivedTau: number;
}

export interface SeenUser {
  id: string;
  /** Where the observer sees them: their position when the light left. */
  pos: Vec;
  /** Map time the light left them. */
  emittedAt: number;
  /** Their own clock as the observer currently sees it. */
  tau: number;
  /**
   * Rate at which the observer sees their clock run, per second of the
   * observer's own clock. Below 1 is red-shifted (slow), above 1 blue-shifted.
   */
  doppler: number;
}

export interface Observation {
  id: string;
  t: number;
  pos: Vec;
  tau: number;
  /** Events that have reached the observer, in the order they arrived. */
  received: ReceivedEvent[];
  /** Other users whose light has reached the observer. */
  others: SeenUser[];
}

function speedOf(v: Vec): number {
  return Math.hypot(v.x, v.y);
}

/**
 * Arrival times already worked out, per path. Once an event has reached a
 * path its arrival time never changes, because the past of a path is fixed.
 */
const arrivals = new WeakMap<Worldline, Map<string, { at: number; tau: number }>>();

/** Events that have reached path `w` by map time `t`, in arrival order. */
export function receivedBy(world: World, w: Worldline, t: number): ReceivedEvent[] {
  let known = arrivals.get(w);
  if (!known) arrivals.set(w, (known = new Map()));
  const out: ReceivedEvent[] = [];
  for (const event of world.events) {
    let hit = known.get(event.id);
    if (!hit) {
      const at = arrivalTime(event, w, world.c, t);
      if (at === null) continue;
      hit = { at, tau: properTimeAt(w, at, world.c) };
      known.set(event.id, hit);
    }
    if (hit.at > t) continue;
    out.push({ event, receivedAt: hit.at, receivedTau: hit.tau });
  }
  out.sort(
    (a, b) =>
      a.receivedAt - b.receivedAt || a.event.t - b.event.t || (a.event.id < b.event.id ? -1 : 1),
  );
  return out;
}

/** Everything the given user can know at map time t, and nothing more. */
export function observe(world: World, observerId: string, t: number): Observation {
  const me = world.lines[observerId];
  if (!me) throw new Error(`unknown observer ${observerId}`);
  const { c } = world;
  const pos = positionAt(me, t);
  const myVel = velocityAt(me, t);
  const myGamma = gamma(speedOf(myVel), c);

  const others: SeenUser[] = [];
  for (const line of Object.values(world.lines)) {
    if (line.id === observerId) continue;
    const te = retardedTime(pos, t, line, c);
    if (te === null) continue;
    const theirPos = positionAt(line, te);
    const theirVel = velocityAt(line, te);
    const dx = pos.x - theirPos.x;
    const dy = pos.y - theirPos.y;
    const dist = Math.hypot(dx, dy);
    // Unit vector from them (then) to me (now); zero if we coincide.
    const nx = dist > 0 ? dx / dist : 0;
    const ny = dist > 0 ? dy / dist : 0;
    const mine = 1 - (nx * myVel.x + ny * myVel.y) / c;
    const theirs = 1 - (nx * theirVel.x + ny * theirVel.y) / c;
    others.push({
      id: line.id,
      pos: theirPos,
      emittedAt: te,
      tau: properTimeAt(line, te, c),
      doppler: (myGamma / gamma(speedOf(theirVel), c)) * (mine / theirs),
    });
  }

  return {
    id: observerId,
    t,
    pos,
    tau: properTimeAt(me, t, c),
    received: receivedBy(world, me, t),
    others,
  };
}
