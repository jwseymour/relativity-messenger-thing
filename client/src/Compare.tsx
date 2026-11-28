import { useState } from "react";
import { receivedBy, type ReceivedEvent } from "../../core";
import { clockOf, type Scene } from "./scene";

interface Props {
  scene: Scene;
  /** Current map time. */
  t: number;
}

/** Ids of messages that appear in a different relative order in the two lists. */
function disagreements(a: ReceivedEvent[], b: ReceivedEvent[]): Set<string> {
  const placeInB = new Map(b.map((r, i) => [r.event.id, i]));
  const shared = a.filter((r) => placeInB.has(r.event.id));
  const out = new Set<string>();
  for (let i = 0; i < shared.length; i++) {
    for (let j = i + 1; j < shared.length; j++) {
      const first = shared[i]!.event.id;
      const second = shared[j]!.event.id;
      if (placeInB.get(first)! > placeInB.get(second)!) {
        out.add(first);
        out.add(second);
      }
    }
  }
  return out;
}

/** Two people's transcripts side by side, each in the order that person received them. */
export function Compare({ scene, t }: Props) {
  const others = Object.keys(scene.people).filter((id) => id !== scene.me && scene.world.lines[id]);
  const [picked, setOther] = useState<string | null>(null);
  const other = picked && others.includes(picked) ? picked : (others[0] ?? scene.me);
  const history = (id: string) =>
    receivedBy(scene.world, scene.world.lines[id]!, t).filter((r) => r.event.kind === "message");
  const mine = history(scene.me);
  const theirs = history(other);
  const differ = disagreements(mine, theirs);

  const column = (id: string, list: ReceivedEvent[]) => (
    <div className="compare-col">
      <div className="compare-head" style={{ color: scene.people[id]?.color }}>
        {id === scene.me ? "Your history" : `${scene.people[id]?.name}'s history`}
      </div>
      {list.length === 0 && <p className="hint">Nothing received yet.</p>}
      {list.map((r) => (
        <div key={r.event.id} className={differ.has(r.event.id) ? "compare-msg differs" : "compare-msg"}>
          <span style={{ color: scene.people[r.event.emitter]?.color }}>
            {scene.people[r.event.emitter]?.name ?? r.event.emitter}
          </span>{" "}
          {String(r.event.payload)}
          <div className="msg-meta">{clockOf(scene, id, r.receivedTau)}</div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="compare">
      <div className="row" role="group" aria-label="Compare with">
        {others.map((id) => (
          <button key={id} className={other === id ? "on" : ""} onClick={() => setOther(id)}>
            {scene.people[id]?.name}
          </button>
        ))}
      </div>
      <p className="hint">
        {differ.size > 0
          ? "Highlighted messages arrived in a different order for each of you. Both orders are correct."
          : "So far you both received the shared messages in the same order."}
      </p>
      <div className="compare-cols">
        {column(scene.me, mine)}
        {column(other, theirs)}
      </div>
    </div>
  );
}
