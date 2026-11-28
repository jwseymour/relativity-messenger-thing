import { useState } from "react";
import { DEFAULT_C, toMetres, type Vec } from "../../core";
import { Demo } from "./Demo";
import { Live, unlockSound, type LiveOptions } from "./Live";
import { Solo } from "./Solo";
import { MPH, Segmented } from "./ui";

/** Speed of light for a room where people stay in their seats: a slow walk. */
const SEAT_C = 3 * MPH;
/** Seat mode places people around this point (Cambridge Guildhall, approximate). */
const VENUE = toMetres(52.2049, 0.1193);
const CITY_START = toMetres(52.2053, 0.1182);
const ROW_SPACING = 0.9;

type Mode = LiveOptions["movement"];

const MODES: { value: Mode; label: string; help: string }[] = [
  { value: "tap", label: "Tap the map", help: "No location needed. Tap anywhere on the map and your dot travels there. Good for trying it on a laptop." },
  { value: "gps", label: "Follow my phone", help: "Uses this phone's location. Keep this page open and the screen on while you move." },
  { value: "tracker", label: "Tracker app", help: "For tracking with the screen off. The OwnTracks app reports where you are in the background; this page is for reading and sending. Your dot runs one report behind you." },
  { value: "seat", label: "In the audience", help: "Stay in your seat. Light crosses the room at walking pace, and your phone flashes when a message reaches your row." },
];

function seatPosition(row: number, side: number): Vec {
  // A little scatter so people in the same row don't sit exactly on top of each other.
  return { x: VENUE.x + side + (Math.random() - 0.5) * 1.5, y: VENUE.y - row * ROW_SPACING };
}

export function App() {
  const params = new URLSearchParams(location.search);
  const invited = params.get("room");
  const invitedC = Number(params.get("c"));
  // Links can open straight into a mode: ?demo, ?demo=305 (seconds into the story), ?demo=305&pause, ?solo.
  const [screen, setScreen] = useState<"landing" | "solo" | "demo" | "live">(
    params.has("demo") ? "demo" : params.has("solo") ? "solo" : "landing",
  );
  const [options, setOptions] = useState<LiveOptions | null>(null);
  const [joining, setJoining] = useState(invited !== null);
  const [name, setName] = useState("");
  const [room, setRoom] = useState(invited ?? "cambridge");
  const [mode, setMode] = useState<Mode>(params.get("mode") === "seat" ? "seat" : invited ? "gps" : "tap");
  const [row, setRow] = useState(1);
  const [side, setSide] = useState(0);

  const home = () => setScreen("landing");
  if (screen === "solo") return <Solo onLeave={home} />;
  if (screen === "demo") {
    return <Demo onLeave={home} startAt={Number(params.get("demo")) || 0} paused={params.has("pause")} />;
  }
  if (screen === "live" && options) return <Live options={options} onLeave={home} />;

  const join = () => {
    unlockSound();
    setOptions({
      room: room.trim().replace(/[^\w-]/g, "-").slice(0, 40) || "cambridge",
      name: name.trim() || "Someone",
      c: invited && invitedC > 0 ? invitedC : mode === "seat" ? SEAT_C : DEFAULT_C,
      start: mode === "seat" ? seatPosition(row, side) : CITY_START,
      movement: mode,
    });
    setScreen("live");
  };

  return (
    <div className="landing">
      <div className="rings" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="card wide">
        <p className="eyebrow">CamHack 2026 · Out of sync</p>
        <h1>A messenger where light travels at 20&nbsp;mph</h1>
        <p className="lede">
          Every message spreads across Cambridge as a slow ring. By the time it reaches you the sender has moved on,
          your clocks have drifted apart, and nobody agrees on what order things happened in.
        </p>

        {!joining ? (
          <div className="choices">
            <button className="choice primary" onClick={() => setScreen("demo")}>
              <strong>Watch the story</strong>
              <span>A short guided tour of a story with five people. Start here.</span>
            </button>
            <button className="choice" onClick={() => setScreen("solo")}>
              <strong>Explore on your own</strong>
              <span>Cycle around a simulated Cambridge, message its residents and try the challenges.</span>
            </button>
            <button className="choice" onClick={() => setJoining(true)}>
              <strong>Join a live room</strong>
              <span>Real people, placed by phone location, a tracker app or their seat in the audience.</span>
            </button>
          </div>
        ) : (
          <form
            className="join"
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <div className="pair">
              <label>
                Your name
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Someone" autoFocus />
              </label>
              <label>
                Room
                <input value={room} onChange={(e) => setRoom(e.target.value)} maxLength={40} />
              </label>
            </div>
            <div className="field">
              <div className="label">How you move</div>
              <Segmented label="How you move" value={mode} onChange={setMode} options={MODES} />
              <p className="note">{MODES.find((m) => m.value === mode)!.help}</p>
            </div>
            {mode === "seat" && (
              <div className="pair">
                <label>
                  Your row, counting from the front
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={40}
                    value={row}
                    onChange={(e) => setRow(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  />
                </label>
                <div className="field">
                  <div className="label">Side of the room</div>
                  <Segmented
                    label="Side of the room"
                    value={side}
                    onChange={setSide}
                    options={[
                      { value: -4, label: "Left" },
                      { value: 0, label: "Middle" },
                      { value: 4, label: "Right" },
                    ]}
                  />
                </div>
              </div>
            )}
            <div className="row">
              <button type="submit" className="primary big">
                Join room
              </button>
              <button type="button" className="big" onClick={() => setJoining(false)}>
                Back
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
