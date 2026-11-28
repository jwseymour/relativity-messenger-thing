import type { Vec, World } from "../../core";

export interface Person {
  name: string;
  color: string;
}

/** What the views need, whether the world is a solo simulation or a live room. */
export interface Scene {
  world: World;
  people: Record<string, Person>;
  /** Id of the person whose point of view this is. */
  me: string;
  /** Where that person is heading, if anywhere. */
  target: Vec | null;
  /** Label for that person's own dot. Defaults to "You". */
  selfLabel?: string;
  /** Time of day, in seconds, that a person's own clock showed when their path began. */
  clockBase(id: string): number;
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** A person's own-clock reading shown as a time of day. */
export function clockOf(scene: Scene, id: string, tau: number): string {
  return formatClock(scene.clockBase(id) + tau);
}
