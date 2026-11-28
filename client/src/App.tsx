import { useState } from "react";
import { DEFAULT_C, toMetres, type Vec } from "../../core";
import { Demo } from "./Demo";
import { Live, unlockSound, type LiveOptions } from "./Live";
import { Solo } from "./Solo";

const MPH = 0.44704;
/** Speed of light for a room where people stay in their seats: a slow walk. */
const SEAT_C = 3 * MPH;
/** Seat mode places people around this point (Cambridge Guildhall, approximate). */
const VENUE = toMetres(52.2049, 0.1193);
const CITY_START = toMetres(52.2053, 0.1182);
const ROW_SPACING = 0.9;
const SIDES: { label: string; offset: number }[] = [
  { label: "Left", offset: -4 },
  { label: "Middle", offset: 0 },
  { label: "Right", offset: 4 },
];

type Mode = "gps" | "tracker" | "tap" | "seat";

function seatPosition(row: number, side: number): Vec {
  // A little scatter so people in the same row don't sit exactly on top of each other.
  return {
    x: VENUE.x + side + (Math.random() - 0.5) * 1.5,
    y: VENUE.y - row * ROW_SPACING,
  };
}

export function App() {
  const params = new URLSearchParams(location.search);
  const invited = params.get("room");
  const invitedC = Number(params.get("c"));
  const [screen, setScreen] = useState<"landing" | "solo" | "demo" | "live">("landing");
  const [options, setOptions] = useState<LiveOptions | null>(null);
  const [name, setName] = useState("");
  const [room, setRoom] = useState(invited ?? "cambridge");
  const [mode, setMode] = useState<Mode>(params.get("mode") === "seat" ? "seat" : invited ? "gps" : "tap");
  const [row, setRow] = useState(1);
  const [side, setSide] = useState(0);

  if (screen === "solo") return <Solo onLeave={() => setScreen("landing")} />;
  if (screen === "demo") return <Demo onLeave={() => setScreen("landing")} />;
  if (screen === "live" && options) return <Live options={options} onLeave={() => setScreen("landing")} />;

  const join = () => {
    unlockSound();
    const fallbackC = mode === "seat" ? SEAT_C : DEFAULT_C;
    setOptions({
      room: room.trim().replace(/[^\w-]/g, "-").slice(0, 40) || "cambridge",
      name: name.trim() || "Someone",
      c: invited && invitedC > 0 ? invitedC : fallbackC,
      start: mode === "seat" ? seatPosition(row, side) : CITY_START,
      movement: mode,
    });
    setScreen("live");
  };

  return (
    <div className="landing">
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          join();
        }}
      >
        <h1>Slow light messenger</h1>
        <p className="hint">
          Messages cross Cambridge at 20 mph. By the time one reaches you, the sender has moved on, and nobody
          agrees on what order things happened.
        </p>

        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Someone" />
        </label>
        <label>
          Room
          <input value={room} onChange={(e) => setRoom(e.target.value)} maxLength={40} />
        </label>

        <div className="row" role="group" aria-label="How you move">
          <button type="button" className={mode === "gps" ? "on" : ""} onClick={() => setMode("gps")}>
            Follow my phone
          </button>
          <button type="button" className={mode === "tracker" ? "on" : ""} onClick={() => setMode("tracker")}>
            Use a tracker app
          </button>
          <button type="button" className={mode === "tap" ? "on" : ""} onClick={() => setMode("tap")}>
            Tap the map to move
          </button>
          <button type="button" className={mode === "seat" ? "on" : ""} onClick={() => setMode("seat")}>
            I'm in the audience
          </button>
        </div>

        {mode === "seat" && (
          <>
            <label>
              Your row, counting from the front
              <input
                type="number"
                min={1}
                max={40}
                value={row}
                onChange={(e) => setRow(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
              />
            </label>
            <div className="row" role="group" aria-label="Side of the room">
              {SIDES.map((s) => (
                <button
                  type="button"
                  key={s.label}
                  className={side === s.offset ? "on" : ""}
                  onClick={() => setSide(s.offset)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="hint">Light crosses this room at walking pace. Your phone will flash when a message reaches your row.</p>
          </>
        )}
        {mode === "tracker" && (
          <p className="hint">
            For tracking with the screen off. A tracker app (OwnTracks) reports where you are in the background, and
            this page is only for reading and sending messages. Your dot runs one report behind you.
          </p>
        )}
        {mode === "gps" && (
          <p className="hint">Keep this page open and the screen on while you move. Location stops when the phone locks.</p>
        )}

        <button type="submit" className="primary">
          Join room
        </button>
        <button type="button" onClick={() => setScreen("solo")}>
          Play the solo simulation
        </button>
        <button type="button" onClick={() => setScreen("demo")}>
          Watch the scripted demo
        </button>
      </form>
    </div>
  );
}
