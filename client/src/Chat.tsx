import { useEffect, useMemo, useRef, useState } from "react";
import { crossed, indexEvents, type Observation, type ReceivedEvent } from "../../core";
import { dopplerColor } from "./MapView";
import { clockOf, type Scene } from "./scene";

interface Props {
  scene: Scene;
  obs: Observation;
  onSend: (text: string) => void;
  /** Called with the contents of the message box as it changes. */
  onType?: (draft: string) => void;
}

/** Latest thing received from each other person, if it is unfinished typing. */
function typingNow(obs: Observation): ReceivedEvent[] {
  const latest = new Map<string, ReceivedEvent>();
  for (const r of obs.received) {
    if (r.event.emitter === obs.id) continue;
    if (r.event.kind === "message" || r.event.kind === "key") latest.set(r.event.emitter, r);
  }
  return [...latest.values()].filter((r) => r.event.kind === "key" && String(r.event.payload) !== "");
}

export function Chat({ scene, obs, onSend, onType }: Props) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const messages = obs.received.filter((r) => r.event.kind === "message");
  const byId = useMemo(() => indexEvents(scene.world.events), [scene.world.events.length]);
  const mine = messages.filter((r) => r.event.emitter === scene.me);
  const typing = typingNow(obs);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, typing.length]);

  return (
    <div className="chat">
      <div className="chat-list">
        {messages.length === 0 && typing.length === 0 && (
          <p className="hint">Nothing has reached you yet. Send a message to watch it spread.</p>
        )}
        {messages.map((r) => {
          const own = r.event.emitter === scene.me;
          const who = scene.people[r.event.emitter];
          const crossedWith = own
            ? []
            : mine.filter((m) => crossed(r.event, m.event, byId)).map((m) => String(m.event.payload));
          return (
            <div key={r.event.id} className={own ? "msg own" : "msg"}>
              {!own && (
                <div className="msg-from" style={{ color: who?.color }}>
                  {who?.name ?? r.event.emitter}
                </div>
              )}
              <div className="msg-text">{String(r.event.payload)}</div>
              <div className="msg-meta">
                {own
                  ? `sent ${clockOf(scene, r.event.emitter, r.event.tau)}`
                  : `sent ${clockOf(scene, r.event.emitter, r.event.tau)} their clock · arrived ${clockOf(scene, scene.me, r.receivedTau)} yours`}
              </div>
              {crossedWith.map((text) => (
                <div key={text} className="msg-crossed">
                  Crossed in flight with your "{text}"
                </div>
              ))}
            </div>
          );
        })}
        {typing.map((r) => {
          const who = scene.people[r.event.emitter];
          const seen = obs.others.find((o) => o.id === r.event.emitter);
          const rate = seen?.doppler ?? 1;
          return (
            <div key={r.event.emitter} className="msg typing">
              <div className="msg-from" style={{ color: who?.color }}>
                {who?.name ?? r.event.emitter} is typing
              </div>
              <div className="msg-text" style={{ color: dopplerColor(rate) }}>
                {String(r.event.payload)}▍
              </div>
              <div className="msg-meta">
                {Math.abs(rate - 1) < 0.03
                  ? "arriving at normal speed"
                  : `arriving at ${rate.toFixed(2)}× speed (${rate < 1 ? "moving away from you" : "coming towards you"})`}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          const text = draft.trim();
          if (!text) return;
          onSend(text);
          setDraft("");
        }}
      >
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            onType?.(e.target.value);
          }}
          placeholder="Message everyone in range"
          aria-label="Message"
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}
