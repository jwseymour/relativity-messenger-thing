import type { World, WorldEvent } from "./types";
import { receivedBy } from "./observe";
import { positionAt, properTimeAt } from "./worldline";

let counter = 0;

/**
 * Emit an event from a user's path at map time t and add it to the world.
 * Records which events the emitter had already received or sent.
 */
export function emit<P>(
  world: World,
  emitterId: string,
  t: number,
  kind: string,
  payload: P,
  id: string = `${emitterId}-${t.toFixed(3)}-${counter++}`,
): WorldEvent<P> {
  const line = world.lines[emitterId];
  if (!line) throw new Error(`unknown emitter ${emitterId}`);
  const pos = positionAt(line, t);
  const event: WorldEvent<P> = {
    id,
    emitter: emitterId,
    t,
    x: pos.x,
    y: pos.y,
    tau: properTimeAt(line, t, world.c),
    kind,
    payload,
    seen: receivedBy(world, line, t).map((r) => r.event.id),
  };
  world.events.push(event);
  return event;
}
