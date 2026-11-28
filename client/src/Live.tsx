import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { gamma, observe, velocityAt, type Vec } from "../../core";
import { dopplerColor } from "./draw";
import { Encounters } from "./Encounters";
import { MapView } from "./MapView";
import { PlanView } from "./PlanView";
import { clockOf, formatClock } from "./scene";
import { LiveSession } from "./session";
import { Side } from "./Side";
import { SpaceTime } from "./SpaceTime";
import { Clock, Field, MPH, Panel, Segmented, ViewSwitch, type AnyView } from "./ui";
import { useTicker } from "./useTicker";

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

function inviteUrl(options: LiveOptions): string {
  const mode = options.movement === "seat" ? "seat" : "city";
  return `${location.origin}/?room=${encodeURIComponent(options.room)}&mode=${mode}&c=${options.c}`;
}

/** A shared room: everyone in it is a real person, placed by phone, tracker app, tapping or seat. */
export function Live({ options, onLeave }: { options: LiveOptions; onLeave: () => void }) {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [view, setView] = useState<AnyView>("mine");
  const [flash, setFlash] = useState(0);
  const [qr, setQr] = useState("");
  const [inviting, setInviting] = useState(false);
  const [, refresh] = useState(0);
  const heard = useRef(-1);
  const seated = options.movement === "seat";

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

  const { obs, live } = useTicker(() => {
    const line = session?.world.lines[session.me];
    if (!session || session.status === "connecting" || !line || line.samples.length === 0) return null;
    return observe(session.world, session.me, session.now());
  });

  // Flash, chime and buzz when someone else's message arrives.
  const arrived = obs
    ? obs.received.filter((r) => r.event.kind === "message" && r.event.emitter !== obs.id).length
    : -1;
  useEffect(() => {
    if (arrived < 0) return;
    if (heard.current >= 0 && arrived > heard.current) {
      setFlash((n) => n + 1);
      chime();
      navigator.vibrate?.(200);
    }
    heard.current = arrived;
  }, [arrived]);

  const link = inviteUrl(options);
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 480 }).then(setQr, () => setQr(""));
  }, [link]);

  const trackerUrl = session
    ? `${location.origin}/track?room=${encodeURIComponent(options.room)}&id=${session.me}&u=${encodeURIComponent(options.name)}`
    : "";
  const ownLine = session?.world.lines[session.me];

  if (!session || !obs || !ownLine) {
    return (
      <div className="landing">
        <div className="card">
          <h1>{session?.status === "closed" ? "Can't reach the room server" : "Joining room…"}</h1>
          {session?.gpsError && <p className="note warn">{session.gpsError}</p>}
          {options.movement === "gps" && !session?.gpsError && (
            <p className="note">Waiting for a location fix. Allow location access if asked.</p>
          )}
          {options.movement === "tracker" && session?.status === "joined" && (
            <>
              <p className="note">
                Waiting for your tracker app. In OwnTracks, switch the connection to HTTP, paste this address as the
                URL, and set monitoring to Move. You will appear here after its first report.
              </p>
              <div className="link">{trackerUrl}</div>
              <p className="note">Anyone with this address can set your position in this room, so keep it to yourself.</p>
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
  const others = Object.keys(session.people).filter((id) => id !== session.me && session.world.lines[id]?.samples.length);

  return (
    <div className="app">
      <div className="stage">
        {view === "spacetime" ? (
          <SpaceTime scene={session} live={live} />
        ) : seated ? (
          <PlanView scene={session} live={live} view={view} topLabel="Front of the room" />
        ) : (
          <MapView
            scene={session}
            live={live}
            view={view}
            centre={obs.pos}
            zoom={15}
            follow={options.movement !== "tap"}
            onPick={options.movement === "tap" ? (p) => session.setTarget(p) : undefined}
          />
        )}
        {flash > 0 && <div key={flash} className="flash" />}
        {session.status === "reconnecting" && <div className="banner">Connection lost. Reconnecting…</div>}

        <Panel
          head={
            <>
              <Clock label="Your clock" value={clockOf(session, session.me, obs.tau)} />
              {view !== "mine" && <Clock label="Room clock" value={formatClock(session.roomClock(obs.t))} />}
            </>
          }
        >
          <div className="note">
            Room <strong>{options.room}</strong> · {others.length + 1} here · light travels at {(c / MPH).toFixed(1)} mph
            {speed > 0.05 &&
              ` · you: ${(speed / MPH).toFixed(1)} mph, clock running at ${(1 / gamma(speed, c)).toFixed(2)}×`}
          </div>
          {options.movement === "tap" && (
            <Field label="Travel speed (tap the map to move)">
              <Segmented
                label="Travel speed"
                value={Math.round((session.speed / c) * 100)}
                onChange={(percent) => {
                  session.speed = (percent / 100) * c;
                  refresh((n) => n + 1);
                }}
                options={[15, 60, 85, 97].map((p) => ({ value: p, label: `${p}% of light` }))}
              />
            </Field>
          )}
          {session.gpsError && <div className="note warn">{session.gpsError}</div>}
          <ViewSwitch view={view} onChange={setView} whose="You see" />
          <Encounters scene={session} obs={obs} />
          <Field label="People">
            {others.length === 0 && <div className="note">Nobody else yet. Invite someone.</div>}
            <ul className="people">
              {others.map((id) => {
                const seen = obs.others.find((o) => o.id === id);
                return (
                  <li key={id}>
                    <span className="swatch" style={{ background: session.people[id]?.color }} />
                    <span className="who">{session.people[id]?.name}</span>
                    <span className="note" style={seen ? { color: dopplerColor(seen.doppler) } : undefined}>
                      {seen ? `seen as of ${Math.round(obs.t - seen.emittedAt)} s ago` : "their light hasn't reached you"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Field>
          <div className="row">
            <button className="primary" onClick={() => setInviting(true)}>
              Invite
            </button>
            <button onClick={onLeave}>Leave room</button>
          </div>
        </Panel>

        {inviting && (
          <div className="modal" role="dialog" aria-label="Invite people" onClick={() => setInviting(false)}>
            <div className="card" onClick={(e) => e.stopPropagation()}>
              <h1>Join room {options.room}</h1>
              {qr && <img className="qr" src={qr} alt="QR code to join this room" />}
              <div className="link">{link}</div>
              {options.movement === "tracker" && (
                <>
                  <p className="note">Your own tracker app address (keep it private):</p>
                  <div className="link">{trackerUrl}</div>
                </>
              )}
              <button onClick={() => setInviting(false)}>Close</button>
            </div>
          </div>
        )}
      </div>
      <Side
        scene={session}
        obs={obs}
        onSend={(text) => session.say(text)}
        onType={(draft) => session.typing(draft)}
        emptyHint={
          seated
            ? "Nothing has reached your seat yet. Your screen will flash when a message arrives."
            : "Nothing has reached you yet. Send a message and watch it spread."
        }
      />
    </div>
  );
}
