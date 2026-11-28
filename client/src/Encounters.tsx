import type { Observation } from "../../core";
import { clockOf, type Scene } from "./scene";
import { duration } from "./ui";

/** Two people count as side by side when light crosses the gap between them in under this many seconds. */
const NEARBY = 1.5;

/** When the viewer is next to someone, compare clocks: the twin paradox readout. */
export function Encounters({ scene, obs }: { scene: Scene; obs: Observation }) {
  const { c } = scene.world;
  const apart = (o: { pos: { x: number; y: number } }) => Math.hypot(o.pos.x - obs.pos.x, o.pos.y - obs.pos.y);
  const near = obs.others.filter((o) => apart(o) < NEARBY * c);
  if (near.length === 0) return null;
  const mine = scene.selfLabel ? `${scene.selfLabel}'s clock` : "Your clock";
  return (
    <div className="callout">
      {near.map((o) => {
        // Difference between the two clocks as times of day.
        // Their clock is seen slightly late; add back the moment the light took to cross.
        const theirs = o.tau + apart(o) / c;
        const gap = scene.clockBase(obs.id) + obs.tau - (scene.clockBase(o.id) + theirs);
        const name = scene.people[o.id]?.name ?? o.id;
        return (
          <div key={o.id}>
            <strong>Side by side with {name}.</strong> Their clock reads {clockOf(scene, o.id, theirs)}.{" "}
            {Math.abs(gap) < 2 ? "The two clocks agree." : `${mine} is ${duration(gap)} ${gap > 0 ? "ahead" : "behind"}.`}
          </div>
        );
      })}
    </div>
  );
}
