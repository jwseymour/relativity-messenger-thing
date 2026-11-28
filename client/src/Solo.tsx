import { useRef, useState } from "react";
import { gamma, observe } from "../../core";
import { Encounters } from "./Encounters";
import { MapView } from "./MapView";
import { PUZZLES, type Outcome } from "./puzzles";
import { clockOf, formatClock } from "./scene";
import { Side } from "./Side";
import { PLAYER, addRide, createSim, playerSpeed, sendMessage, sendTyping, setSpeed, setTarget, step } from "./sim";
import { SpaceTime } from "./SpaceTime";
import { Clock, Field, MPH, Panel, Segmented, ViewSwitch, type AnyView } from "./ui";
import { useTicker } from "./useTicker";

const SPEEDS = [
  { value: 3, label: "Walk 3" },
  { value: 12, label: "Cycle 12" },
  { value: 17, label: "Sprint 17" },
  { value: 19.5, label: "Flat out 19.5" },
];

interface Running {
  id: string;
  start: { tau: number; t: number };
  outcome: Outcome | null;
}

/** A one-player Cambridge with scripted characters. Time is the player's own, so the world speeds up when they move. */
export function Solo({ onLeave }: { onLeave: () => void }) {
  const sim = useRef(createSim()).current;
  const [view, setView] = useState<AnyView>("mine");
  const [rate, setRate] = useState(1);
  const [puzzle, setPuzzle] = useState<Running | null>(null);
  const [tips, setTips] = useState(true);
  const [rideNote, setRideNote] = useState("");
  const [, refresh] = useState(0);

  const { obs, live } = useTicker((dt) => {
    step(sim, dt * rate);
    return observe(sim.world, PLAYER, sim.t);
  });
  if (!obs) return null;

  const def = puzzle ? PUZZLES.find((p) => p.id === puzzle.id)! : null;
  if (puzzle && def && !puzzle.outcome) {
    const outcome = def.outcome(sim, obs, puzzle.start);
    if (outcome) setPuzzle({ ...puzzle, outcome });
  }

  const c = sim.world.c;
  const speed = playerSpeed(sim);

  return (
    <div className="app">
      <div className="stage">
        {view === "spacetime" ? (
          <SpaceTime scene={sim} live={live} />
        ) : (
          <MapView
            scene={sim}
            live={live}
            view={view}
            onPick={(p) => {
              setTarget(sim, p);
              setTips(false);
            }}
            markers={puzzle && !puzzle.outcome ? def!.markers : []}
          />
        )}
        <Panel
          head={
            <>
              <Clock label="Your clock" value={clockOf(sim, PLAYER, obs.tau)} />
              {view !== "mine" && <Clock label="Cambridge clock" value={formatClock(12 * 3600 + obs.t)} />}
            </>
          }
        >
          <div className="note">
            {speed > 0.05
              ? `Moving at ${(speed / MPH).toFixed(1)} mph, ${Math.round((speed / c) * 100)}% of light speed. Cambridge is running ${gamma(speed, c).toFixed(2)}× faster than your clock.`
              : "Standing still. Light travels at 20 mph. Click the map to travel."}
          </div>
          <Field label="Travel speed (mph)">
            <Segmented
              label="Travel speed"
              value={Math.round((sim.speed / MPH) * 10) / 10}
              onChange={(mph) => {
                setSpeed(sim, mph * MPH);
                refresh((n) => n + 1);
              }}
              options={SPEEDS}
            />
          </Field>
          <Field label="Time">
            <Segmented
              label="Simulation speed"
              value={rate}
              onChange={setRate}
              options={[
                { value: 0, label: "Pause" },
                { value: 1, label: "1×" },
                { value: 4, label: "4×" },
                { value: 16, label: "16×" },
              ]}
            />
          </Field>
          <ViewSwitch view={view} onChange={setView} whose="You see" />
          <Encounters scene={sim} obs={obs} />

          <Field label="Challenges">
            {!puzzle &&
              PUZZLES.map((p) => (
                <div key={p.id} className="challenge">
                  <div>
                    <strong>{p.name}.</strong> {p.brief}
                  </div>
                  <button onClick={() => setPuzzle({ id: p.id, start: { tau: obs.tau, t: obs.t }, outcome: null })}>
                    Start
                  </button>
                </div>
              ))}
            {puzzle && def && (
              <div className={`callout ${puzzle.outcome ? (puzzle.outcome.won ? "won" : "lost") : ""}`}>
                <strong>{def.name}.</strong> {puzzle.outcome ? puzzle.outcome.text : def.status(sim, obs, puzzle.start)}
                <div className="row">
                  <button onClick={() => setPuzzle(null)}>{puzzle.outcome ? "Done" : "Give up"}</button>
                </div>
              </div>
            )}
          </Field>

          <details>
            <summary>Add a recorded ride</summary>
            <label className="file">
              A GPX file joins the map as another person, starting now. Try the ones in demo-data.
              <input
                type="file"
                accept=".gpx,application/gpx+xml"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const ok = addRide(sim, file.name.replace(/\.gpx$/i, ""), await file.text());
                  setRideNote(ok ? `Added ${file.name}.` : `No track found in ${file.name}.`);
                  e.target.value = "";
                }}
              />
            </label>
            {rideNote && <div className="note">{rideNote}</div>}
          </details>
          <button onClick={onLeave}>Back to start</button>
        </Panel>

        {tips && (
          <div className="caption small">
            <h2>You are in Cambridge, where light travels at 20 mph</h2>
            <p>
              Click the map to travel. Send a message and watch it spread as a ring. Everyone you see is where they
              were when their light left them. Switch to <em>Rest frame</em> to see where they really are.
            </p>
            <div className="caption-controls">
              <button className="primary" onClick={() => setTips(false)}>
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
      <Side
        scene={sim}
        obs={obs}
        onSend={(text) => {
          sendMessage(sim, text);
          setTips(false);
        }}
        onType={(draft) => sendTyping(sim, draft)}
      />
    </div>
  );
}
