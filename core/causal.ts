import type { WorldEvent } from "./types";

/** True if `a` could have influenced `b`: b's sender had a (directly or via a chain) when sending b. */
export function happenedBefore(a: WorldEvent, b: WorldEvent, byId: Map<string, WorldEvent>): boolean {
  const visited = new Set<string>();
  const stack = [...b.seen];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === a.id) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    const e = byId.get(id);
    if (e) stack.push(...e.seen);
  }
  return false;
}

/** True if neither event's sender knew of the other: the messages crossed in flight. */
export function crossed(a: WorldEvent, b: WorldEvent, byId: Map<string, WorldEvent>): boolean {
  return a.id !== b.id && !happenedBefore(a, b, byId) && !happenedBefore(b, a, byId);
}

export function indexEvents(events: WorldEvent[]): Map<string, WorldEvent> {
  return new Map(events.map((e) => [e.id, e]));
}
