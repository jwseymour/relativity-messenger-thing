import { useEffect, useRef, useState } from "react";
import { gamma, observe, toMetres, type Observation } from "../../core";
import { Encounters } from "./Encounters";
import { Side } from "./Side";
import { SpaceTime } from "./SpaceTime";
import { MapView, type ViewMode } from "./MapView";
import { clockOf, formatClock } from "./scene";
import {
  PLAYER,
  addRide,
  createSim,
  playerSpeed,
  sendMessage,
  sendTyping,
  setSpeed,
  setTarget,
  step,
} from "./sim";

const MPH = 0.44704;
const SPEEDS = [
  { label: "Walk", mph: 3 },
  { label: "Cycle", mph: 12 },
  { label: "Sprint", mph: 17 },
  { label: "Flat out", mph: 19.5 },
];
const RATES = [0, 1, 4, 16];

/** Gelato run: where it has to go, and how long it lasts on the carrier's own clock. */
const LAB = toMetres(52.2109, 0.0917);
const MELT = 240;
const DOORSTEP = 30;

interface Gelato {
  state: "carrying" | "delivered" | "melted";
  /** Player's clock and the map clock at the start, and at the end once finished. */
  startTau: number;
  startT: number;
  endTau?: number;
  endT?: number;
  /** Metres short of the door when it melted. */
  short?: number;
}

function minutes(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Solo({ onLeave }: { onLeave: () => void }) {
  const sim = useRef(createSim()).current;
  const [obs, setObs] = useState<Observation>(() => observe(sim.world, PLAYER, sim.t));
  const [view, setView] = useState<ViewMode | "spacetime">("mine");
  const [rate, setRate] = useState(1);
  const [gelato, setGelato] = useState<Gelato | null>(null);
  const [rideNote, setRideNote] = useState("");
  const rateRef = useRef(rate);
  rateRef.current = rate;

  useEffect(() => {
    let frame = 0;
    let before = performance.now();
    const loop = (now: number) => {
      // Cap the step so a background tab doesn't jump the world forward.
      const dt = Math.min((now - before) / 1000, 0.1);
      before = now;
      step(sim, dt * rateRef.current);
      setObs(observe(sim.world, PLAYER, sim.t));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [sim]);

  const toLab = Math.hypot(obs.pos.x - LAB.x, obs.pos.y - LAB.y);
  useEffect(() => {
    if (gelato?.state !== "carrying") return;
    if (toLab < DOORSTEP) {
      setGelato({ ...gelato, state: "delivered", endTau: obs.tau, endT: obs.t });
    } else if (obs.tau - gelato.startTau >= MELT) {
      setGelato({ ...gelato, state: "melted", endTau: obs.tau, endT: obs.t, short: toLab });
    }
  }, [obs, gelato, toLab]);

  const c = sim.world.c;
  const speed = playerSpeed(sim);
  const g = gamma(speed, c);

  return (
    <div className="app">
      {view === "spacetime" ? (
        <SpaceTime scene={sim} obs={obs} />
      ) : (
        <MapView
          scene={sim}
          obs={obs}
          view={view}
          onPick={(p) => setTarget(sim, p)}
          markers={gelato ? [{ pos: LAB, label: "Computer Lab", color: "#ffd6a5" }] : []}
        />
      )}
      <div className="hud">
        <div className="clock">
          <span className="label">Your clock</span>
          <span className="value">{clockOf(sim, PLAYER, obs.tau)}</span>
        </div>
        {view !== "mine" && (
          <div className="clock">
            <span className="label">Cambridge clock</span>
            <span className="value">{formatClock(12 * 3600 + obs.t)}</span>
          </div>
        )}
        <div className="readout">
          {(speed / MPH).toFixed(1)} mph · {((speed / c) * 100).toFixed(0)}% of light · world runs{" "}
          {g.toFixed(2)}× your clock
        </div>
        <div className="row" role="group" aria-label="Travel speed">
          {SPEEDS.map((s) => (
            <button
              key={s.label}
              className={Math.abs(sim.speed - s.mph * MPH) < 0.01 ? "on" : ""}
              onClick={() => setSpeed(sim, s.mph * MPH)}
            >
              {s.label}
            </button>
          ))}
          <button onClick={() => setTarget(sim, null)}>Stop</button>
        </div>
        <div className="row" role="group" aria-label="Simulation rate">
          {RATES.map((r) => (
            <button key={r} className={rate === r ? "on" : ""} onClick={() => setRate(r)}>
              {r === 0 ? "Pause" : `${r}×`}
            </button>
          ))}
        </div>
        <div className="row" role="group" aria-label="View">
          <button className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>
            What you see
          </button>
          <button className={view === "restFrame" ? "on" : ""} onClick={() => setView("restFrame")}>
            Cambridge rest frame
          </button>
          <button className={view === "spacetime" ? "on" : ""} onClick={() => setView("spacetime")}>
            Space-time
          </button>
        </div>
        <div className="readout">Light travels at 20 mph. Click the map to move.</div>
        <Encounters scene={sim} obs={obs} />
        {!gelato && (
          <div className="puzzle">
            <div className="readout">
              Gelato run: carry a gelato to the Computer Lab. It melts after 4 minutes on your own clock.
            </div>
            <div className="row">
              <button onClick={() => setGelato({ state: "carrying", startTau: obs.tau, startT: obs.t })}>
                Buy a gelato
              </button>
            </div>
          </div>
        )}
        {gelato?.state === "carrying" && (
          <div className="puzzle">
            <div className="clock">
              <span className="label">Gelato melts in</span>
              <span className="value">{minutes(MELT - (obs.tau - gelato.startTau))}</span>
            </div>
            <div className="readout">{Math.round(toLab)} m to the Computer Lab.</div>
          </div>
        )}
        {gelato && gelato.state !== "carrying" && (
          <div className={`puzzle ${gelato.state === "delivered" ? "won" : "lost"}`}>
            <div className="readout" style={{ color: "var(--text)" }}>
              {gelato.state === "delivered"
                ? `Delivered. Cambridge counted ${minutes(gelato.endT! - gelato.startT)} for the trip, but the gelato only felt ${minutes(gelato.endTau! - gelato.startTau)}.`
                : `Melted ${Math.round(gelato.short ?? 0)} m short, after ${minutes(gelato.endT! - gelato.startT)} of Cambridge time. Go faster: your clock slows down, the distance doesn't.`}
            </div>
            <div className="row">
              <button onClick={() => setGelato(null)}>Try again</button>
            </div>
          </div>
        )}
        <label className="file">
          Add a recorded ride (GPX file){" "}
          <input
            type="file"
            accept=".gpx,application/gpx+xml"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const ok = addRide(sim, file.name.replace(/\.gpx$/i, ""), await file.text());
              setRideNote(ok ? `Added ${file.name}. It starts now.` : `No track found in ${file.name}.`);
              e.target.value = "";
            }}
          />
        </label>
        {rideNote && <div className="readout">{rideNote}</div>}
        <div className="row">
          <button onClick={onLeave}>Leave simulation</button>
        </div>
      </div>
      <Side
        scene={sim}
        obs={obs}
        onSend={(text) => sendMessage(sim, text)}
        onType={(draft) => sendTyping(sim, draft)}
      />
    </div>
  );
}
