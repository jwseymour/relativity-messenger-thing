import { useState } from "react";
import { receivedBy, type ReceivedEvent } from "../../core";
import { clockOf, type Scene } from "./scene";
import { Segmented } from "./ui";

interface Props {
  scene: Scene;
  /** Whose history is on the left. */
  me: string;
  /** Current map time. */
  t: number;
  /** Who to compare with, when the screen decides rather than the viewer. */
  pick?: string | null;
}

/**
 * Ids of the messages that are out of place between the two lists: the
 * fewest that would have to move for both people to agree on the order.
 * (Everything not in the longest run the two orders have in common.)
 */
function disagreements(a: ReceivedEvent[], b: ReceivedEvent[]): Set<string> {
  const inB = new Set(b.map((r) => r.event.id));
  const inA = new Set(a.map((r) => r.event.id));
  const x = a.map((r) => r.event.id).filter((id) => inB.has(id));
  const y = b.map((r) => r.event.id).filter((id) => inA.has(id));
  // Longest common subsequence, by the usual table.
  const table = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      table[i]![j] = x[i] === y[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const out = new Set(x);
  for (let i = 0, j = 0; i < x.length && j < y.length; ) {
    if (x[i] === y[j]) {
      out.delete(x[i]!);
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/** Two people's transcripts side by side, each in the order that person received them. */
export function Compare({ scene, me, t, pick }: Props) {
  const others = Object.keys(scene.people).filter((id) => id !== me && scene.world.lines[id]?.samples.length);
  const [chosen, setChosen] = useState<string | null>(null);
  const wanted = pick ?? chosen;
  const other = wanted && others.includes(wanted) ? wanted : others[0];
  if (!other) return <div className="compare"><p className="note">Nobody else is here to compare with yet.</p></div>;

  const history = (id: string) =>
    receivedBy(scene.world, scene.world.lines[id]!, t).filter((r) => r.event.kind === "message");
  const mine = history(me);
  const theirs = history(other);
  const differ = disagreements(mine, theirs);
  const nameOf = (id: string) => scene.people[id]?.name ?? id;

  const column = (id: string, list: ReceivedEvent[]) => (
    <div className="compare-col">
      <div className="compare-head" style={{ color: scene.people[id]?.color }}>
        {id === me && !scene.selfLabel ? "You" : nameOf(id)}
      </div>
      {list.length === 0 && <p className="note">Nothing received yet.</p>}
      {list.map((r) => (
        <div key={r.event.id} className={differ.has(r.event.id) ? "compare-msg differs" : "compare-msg"}>
          <span className="who" style={{ color: scene.people[r.event.emitter]?.color }}>
            {nameOf(r.event.emitter)}
          </span>{" "}
          {String(r.event.payload)}
          <div className="msg-meta">{clockOf(scene, id, r.receivedTau)}</div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="compare">
      <Segmented
        label="Compare with"
        value={other}
        onChange={setChosen}
        options={others.map((id) => ({ value: id, label: nameOf(id) }))}
      />
      <p className={differ.size > 0 ? "note strong" : "note"}>
        {differ.size > 0
          ? "Outlined messages are in a different place in each history. Both orders are correct."
          : "So far these two have received their shared messages in the same order."}
      </p>
      <div className="compare-cols">
        {column(me, mine)}
        {column(other, theirs)}
      </div>
    </div>
  );
}
