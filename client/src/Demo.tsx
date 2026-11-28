import { useEffect, useRef, useState } from "react";
import { observe, toMetres, type Observation } from "../../core";
import { DEMO_LENGTH, createDemo, sayInDemo, stepDemo } from "./story";
import { Encounters } from "./Encounters";
import { MapView, type ViewMode } from "./MapView";
import { clockOf, formatClock } from "./scene";
import { Side } from "./Side";
import { SpaceTime } from "./SpaceTime";

const RATES = [0, 1, 4, 16];
/** Roughly midway between the Computer Lab and the eastern end of Cat's ride. */
const CENTRE = toMetres(52.2055, 0.122);

const STORY = [
  "Ada and Dev each invite everyone to lunch at almost the same moment. Watch who hears which first.",
  "Ben cycles out and back at 17 mph. Compare his clock with Ada's when he returns.",
  "Cat rides east at 18 mph, just ahead of a message from Dev.",
];

/** A scripted five-person story that plays by itself, viewed through any one person's eyes. */
export function Demo({ onLeave }: { onLeave: () => void }) {
  const [demo, setDemo] = useState(createDemo);
  const [obs, setObs] = useState<Observation>(() => observe(demo.world, demo.me, demo.t));
  const [view, setView] = useState<ViewMode | "spacetime">("restFrame");
  const [rate, setRate] = useState(4);
  const rateRef = useRef(rate);
  rateRef.current = rate;

  useEffect(() => {
    let frame = 0;
    let before = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - before) / 1000, 0.1);
      before = now;
      stepDemo(demo, dt * rateRef.current);
      setObs(observe(demo.world, demo.me, demo.t));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [demo]);

  return (
    <div className="app">
      {view === "spacetime" ? (
        <SpaceTime scene={demo} obs={obs} />
      ) : (
        <MapView scene={demo} obs={obs} view={view} centre={CENTRE} zoom={12} onPick={() => undefined} />
      )}
      <div className="hud">
        <div className="clock">
          <span className="label">{demo.people[demo.me]?.name}'s clock</span>
          <span className="value">{clockOf(demo, demo.me, obs.tau)}</span>
        </div>
        <div className="clock">
          <span className="label">Cambridge clock</span>
          <span className="value">{formatClock(12 * 3600 + obs.t)}</span>
        </div>
        <div className="readout">
          {obs.t >= DEMO_LENGTH ? "The scripted story has finished. It keeps running so late messages can land." : "Scripted demo. Light travels at 20 mph."}
        </div>
        <div className="row" role="group" aria-label="Whose view">
          {Object.entries(demo.people).map(([id, person]) => (
            <button key={id} className={demo.me === id ? "on" : ""} onClick={() => (demo.me = id)}>
              {person.name}
            </button>
          ))}
        </div>
        <div className="row" role="group" aria-label="Playback rate">
          {RATES.map((r) => (
            <button key={r} className={rate === r ? "on" : ""} onClick={() => setRate(r)}>
              {r === 0 ? "Pause" : `${r}×`}
            </button>
          ))}
          <button onClick={() => setDemo(createDemo())}>Restart</button>
        </div>
        <div className="row" role="group" aria-label="View">
          <button className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>
            What they see
          </button>
          <button className={view === "restFrame" ? "on" : ""} onClick={() => setView("restFrame")}>
            Cambridge rest frame
          </button>
          <button className={view === "spacetime" ? "on" : ""} onClick={() => setView("spacetime")}>
            Space-time
          </button>
        </div>
        <Encounters scene={demo} obs={obs} />
        <ul className="story">
          {STORY.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="row">
          <button onClick={onLeave}>Leave demo</button>
        </div>
      </div>
      <Side scene={demo} obs={obs} onSend={(text) => sayInDemo(demo, text)} />
    </div>
  );
}
