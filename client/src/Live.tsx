import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { gamma, observe, velocityAt, type Observation, type Vec } from "../../core";
import { Encounters } from "./Encounters";
import { LiveSession } from "./session";
import { MapView, type ViewMode } from "./MapView";
import { clockOf, formatClock } from "./scene";
import { Side } from "./Side";
import { SpaceTime } from "./SpaceTime";

const MPH = 0.44704;

export interface LiveOptions {
  room: string;
  name: string;
  /** Speed of light for the room, used only if this person creates it. */
  c: number;
  start: Vec;
  /**
   * "gps" follows the phone while this page is open, "tracker" follows a
   * background tracker app, "tap" walks to wherever the map is tapped,
   * "seat" stays put.
   */
  movement: "gps" | "tracker" | "tap" | "seat";
}

let audio: AudioContext | null = null;

/** Call from a click handler so the browser allows sound later. */
export function unlockSound(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}

function chime(): void {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.2, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.4);
}

export function inviteUrl(room: string, movement: LiveOptions["movement"], c: number): string {
  const mode = movement === "seat" ? "seat" : "city";
  return `${location.origin}/?room=${encodeURIComponent(room)}&mode=${mode}&c=${c}`;
}

export function Live({ options, onLeave }: { options: LiveOptions; onLeave: () => void }) {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [obs, setObs] = useState<Observation | null>(null);
  const [view, setView] = useState<ViewMode | "spacetime">("mine");
  const [flash, setFlash] = useState(0);
  const [qr, setQr] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [, redraw] = useState(0);
  const heard = useRef(-1);

  useEffect(() => {
    const s = new LiveSession(
      options.room,
      options.name,
      options.c,
      options.movement === "tracker" ? null : options.start,
    );
    if (options.movement === "gps") s.startGps();
    setSession(s);
    return () => s.close();
  }, [options]);

  useEffect(() => {
    if (!session) return;
    let frame = 0;
    const loop = () => {
      const line = session.world.lines[session.me];
      if (session.status === "joined" && line && line.samples.length > 0) {
        setObs(observe(session.world, session.me, session.now()));
      } else {
        redraw((n) => n + 1);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [session]);

  // Flash, chime and buzz when someone else's message arrives.
  const arrived = obs
    ? obs.received.filter((r) => r.event.kind === "message" && r.event.emitter !== obs.id).length
    : 0;
  useEffect(() => {
    if (!obs) return;
    if (heard.current >= 0 && arrived > heard.current) {
      setFlash((n) => n + 1);
      chime();
      navigator.vibrate?.(200);
    }
    heard.current = arrived;
  }, [arrived, obs !== null]);

  const link = inviteUrl(options.room, options.movement, options.c);
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 220 }).then(setQr, () => setQr(""));
  }, [link]);

  const ownLine = session?.world.lines[session.me];
  const trackerUrl = session
    ? `${location.origin}/track?room=${encodeURIComponent(options.room)}&id=${session.me}&u=${encodeURIComponent(options.name)}`
    : "";
  if (!session || !obs || !ownLine) {
    return (
      <div className="landing">
        <div className="card">
          <h1>{session?.status === "closed" ? "Connection lost" : "Joining room…"}</h1>
          {session?.gpsError && <p className="hint">{session.gpsError}</p>}
          {options.movement === "gps" && !session?.gpsError && (
            <p className="hint">Waiting for a location fix. Allow location access if asked.</p>
          )}
          {options.movement === "tracker" && session?.status === "joined" && (
            <>
              <p className="hint">
                Waiting for your tracker app. In OwnTracks, switch the connection to HTTP, paste this address as the
                URL, and set monitoring to Move. You will appear here after its first report.
              </p>
              <div className="readout link">{trackerUrl}</div>
              <p className="hint">Anyone with this address can set your position in this room, so keep it to yourself.</p>
            </>
          )}
          <button onClick={onLeave}>Back</button>
        </div>
      </div>
    );
  }

  const c = session.world.c;
  const v = velocityAt(ownLine, obs.t);
  const speed = Math.hypot(v.x, v.y);
  const people = Object.keys(session.world.lines).length;

  return (
    <div className="app">
      {view === "spacetime" ? (
        <SpaceTime scene={session} obs={obs} />
      ) : (
        <MapView
          scene={session}
          obs={obs}
          view={view}
          centre={options.start}
          zoom={options.movement === "seat" ? 20 : 15}
          onPick={(p) => {
            if (options.movement === "tap" && !session.usingGps) session.setTarget(p);
          }}
        />
      )}
      {flash > 0 && <div key={flash} className="flash" />}
      <div className="hud">
        <div className="clock">
          <span className="label">Your clock</span>
          <span className="value">{clockOf(session, session.me, obs.tau)}</span>
        </div>
        {view !== "mine" && (
          <div className="clock">
            <span className="label">Room clock</span>
            <span className="value">{formatClock(session.roomClock(obs.t))}</span>
          </div>
        )}
        <div className="readout">
          Room {options.room} · {people} here · light travels at {(c / MPH).toFixed(1)} mph
        </div>
        <div className="readout">
          {(speed / MPH).toFixed(1)} mph · {((speed / c) * 100).toFixed(0)}% of light · clock rate{" "}
          {(1 / gamma(speed, c)).toFixed(2)}×
        </div>
        {options.movement === "tap" && (
          <div className="row" role="group" aria-label="Travel speed">
            {[0.15, 0.6, 0.85, 0.97].map((beta) => (
              <button
                key={beta}
                className={Math.abs(session.speed - beta * c) < 1e-6 ? "on" : ""}
                onClick={() => (session.speed = beta * c)}
              >
                {Math.round(beta * 100)}% of light
              </button>
            ))}
            <button onClick={() => session.setTarget(null)}>Stop</button>
          </div>
        )}
        <Encounters scene={session} obs={obs} />
        {session.gpsError && <div className="readout warn">{session.gpsError}</div>}
        <div className="row" role="group" aria-label="View">
          <button className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>
            What you see
          </button>
          <button className={view === "restFrame" ? "on" : ""} onClick={() => setView("restFrame")}>
            Rest frame
          </button>
          <button className={view === "spacetime" ? "on" : ""} onClick={() => setView("spacetime")}>
            Space-time
          </button>
        </div>
        <div className="row">
          <button className={showInvite ? "on" : ""} onClick={() => setShowInvite(!showInvite)}>
            Invite
          </button>
          <button onClick={onLeave}>Leave room</button>
        </div>
        {showInvite && (
          <div className="invite">
            {qr && <img src={qr} alt="QR code to join this room" width={180} height={180} />}
            <div className="readout link">{link}</div>
            {options.movement === "tracker" && (
              <>
                <div className="readout">Your tracker app address:</div>
                <div className="readout link">{trackerUrl}</div>
              </>
            )}
          </div>
        )}
      </div>
      <Side scene={session} obs={obs} onSend={(text) => session.say(text)} onType={(draft) => session.typing(draft)} />
    </div>
  );
}
