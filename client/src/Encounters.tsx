import type { Observation } from "../../core";
import { clockOf, type Scene } from "./scene";

/** Two people count as side by side within this many metres. */
const NEARBY = 20;

function duration(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
}

/** When you are next to someone, compare clocks: the twin paradox readout. */
export function Encounters({ scene, obs }: { scene: Scene; obs: Observation }) {
  const near = obs.others.filter((o) => Math.hypot(o.pos.x - obs.pos.x, o.pos.y - obs.pos.y) < NEARBY);
  if (near.length === 0) return null;
  return (
    <div className="encounters">
      {near.map((o) => {
        // Difference between the two clocks as times of day.
        const gap = scene.clockBase(scene.me) + obs.tau - (scene.clockBase(o.id) + o.tau);
        const mine = scene.selfLabel ? `${scene.selfLabel}'s` : "Yours";
        return (
          <div key={o.id} className="readout">
            Next to {scene.people[o.id]?.name ?? o.id}: their clock reads {clockOf(scene, o.id, o.tau)}.{" "}
            {Math.abs(gap) < 1
              ? "Your clocks agree."
              : `${mine} is ${duration(gap)} ${gap > 0 ? "ahead" : "behind"}.`}
          </div>
        );
      })}
    </div>
  );
}
