import { useRef, useState } from "react";
import { observe, toMetres } from "../../core";
import { Encounters } from "./Encounters";
import { MapView } from "./MapView";
import { clockOf, formatClock } from "./scene";
import { Side, type SideTab } from "./Side";
import { SpaceTime } from "./SpaceTime";
import { CHAPTERS, DEMO_LENGTH, chapterAt, demoAt, sayInDemo, stepDemo } from "./story";
import { Clock, Field, Panel, Segmented, ViewSwitch, type AnyView } from "./ui";
import { useTicker } from "./useTicker";

/** Framed so the Computer Lab in the west and the end of Cat's ride in the east are both in view. */
const CENTRE = toMetres(52.2055, 0.117);

/** A scripted five-person story that plays by itself, with a guided tour through any one person's eyes. */
export function Demo({ onLeave, startAt = 0, paused = false }: { onLeave: () => void; startAt?: number; paused?: boolean }) {
  const demo = useRef(demoAt(startAt));
  const [rate, setRate] = useState(paused ? 0 : 4);
  const [guided, setGuided] = useState(true);
  const [view, setView] = useState<AnyView>(CHAPTERS[0]!.view);
  const [tab, setTab] = useState<SideTab>("chat");
  const applied = useRef(-1);

  const { obs, live } = useTicker((dt) => {
    const d = demo.current;
    stepDemo(d, dt * rate);
    return observe(d.world, d.me, d.t);
  });

  const index = obs ? chapterAt(obs.t) : 0;
  const chapter = CHAPTERS[index]!;
  // Entering a new chapter of the tour sets whose eyes, which view and which side tab.
  if (guided && obs && applied.current !== index) {
    applied.current = index;
    demo.current.me = chapter.pov;
    if (view !== chapter.view) setView(chapter.view);
    const wanted = chapter.compareWith ? "compare" : "chat";
    if (tab !== wanted) setTab(wanted);
  }
  if (!obs) return null;

  const d = demo.current;
  const seek = (t: number) => {
    const me = d.me;
    demo.current = demoAt(t);
    demo.current.me = me;
    applied.current = -1;
  };
  const leaveTour = () => setGuided(false);
  const finished = obs.t >= DEMO_LENGTH;
  const progress = Math.min(1, obs.t / DEMO_LENGTH);

  return (
    <div className="app">
      <div className="stage">
        {view === "spacetime" ? (
          <SpaceTime scene={d} live={live} bottomInset={230} />
        ) : (
          <MapView scene={d} live={live} view={view} centre={CENTRE} zoom={12.3} />
        )}
        <Panel
          head={
            <>
              <Clock label={`${d.people[d.me]?.name}'s clock`} value={clockOf(d, d.me, obs.tau)} />
              <Clock label="Cambridge clock" value={formatClock(12 * 3600 + obs.t)} />
            </>
          }
        >
          <Field label="Whose eyes">
            <Segmented
              label="Whose eyes"
              value={d.me}
              onChange={(id) => {
                d.me = id;
                leaveTour();
              }}
              options={Object.entries(d.people).map(([id, p]) => ({ value: id, label: p.name }))}
            />
          </Field>
          <ViewSwitch
            view={view}
            whose={`${d.people[d.me]?.name} sees`}
            onChange={(v) => {
              setView(v);
              leaveTour();
            }}
          />
          <Encounters scene={d} obs={obs} />
          <button onClick={onLeave}>Back to start</button>
        </Panel>

        <div className="caption">
          <div className="caption-step">
            {guided ? `${index + 1} of ${CHAPTERS.length}` : "Free roam"}
            {finished && " · story finished"}
          </div>
          <h2>{guided ? chapter.title : "Look around"}</h2>
          <p>
            {guided
              ? chapter.text
              : "You've left the tour. Choose whose eyes to look through, switch views, or send a message of your own."}
          </p>
          <div
            className="timeline"
            role="slider"
            aria-label="Position in the story"
            aria-valuemin={0}
            aria-valuemax={DEMO_LENGTH}
            aria-valuenow={Math.round(Math.min(obs.t, DEMO_LENGTH))}
            tabIndex={0}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              seek(((e.clientX - box.left) / box.width) * DEMO_LENGTH);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") seek(Math.min(DEMO_LENGTH, obs.t + 15));
              if (e.key === "ArrowLeft") seek(Math.max(0, obs.t - 15));
            }}
          >
            <div className="timeline-fill" style={{ width: `${progress * 100}%` }} />
            {CHAPTERS.map((ch, i) => (
              <span
                key={ch.t}
                className={i <= index ? "tick passed" : "tick"}
                style={{ left: `${(ch.t / DEMO_LENGTH) * 100}%` }}
                title={ch.title}
              />
            ))}
          </div>
          <div className="caption-controls">
            <button onClick={() => seek(CHAPTERS[Math.max(0, index - 1)]!.t)} disabled={index === 0}>
              Previous
            </button>
            <Segmented
              label="Playback speed"
              value={rate}
              onChange={setRate}
              options={[
                { value: 0, label: "Pause" },
                { value: 1, label: "1×" },
                { value: 4, label: "4×" },
                { value: 16, label: "16×" },
              ]}
            />
            <button onClick={() => seek(CHAPTERS[index + 1]?.t ?? 0)}>
              {index + 1 < CHAPTERS.length ? "Next" : "Replay"}
            </button>
            {!guided && (
              <button
                className="primary"
                onClick={() => {
                  applied.current = -1;
                  setGuided(true);
                }}
              >
                Resume tour
              </button>
            )}
          </div>
        </div>
      </div>
      <Side
        scene={d}
        obs={obs}
        onSend={(text) => sayInDemo(d, text)}
        tab={tab}
        onTab={(next) => {
          setTab(next);
          leaveTour();
        }}
        compareWith={guided ? chapter.compareWith : undefined}
        emptyHint={`Nothing has reached ${d.people[d.me]?.name} yet.`}
      />
    </div>
  );
}
