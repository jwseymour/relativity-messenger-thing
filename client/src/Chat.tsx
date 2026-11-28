import { useEffect, useMemo, useRef, useState } from "react";
import { crossed, indexEvents, type Observation, type ReceivedEvent } from "../../core";
import { dopplerColor } from "./draw";
import { clockOf, type Scene } from "./scene";

interface Props {
  scene: Scene;
  obs: Observation;
  onSend: (text: string) => void;
  /** Called with the contents of the message box as it changes. */
  onType?: (draft: string) => void;
  /** Shown while the transcript is empty. */
  emptyHint?: string;
}

/** Seconds of the viewer's own clock for which a newly arrived message is highlighted. */
const FRESH = 2.5;

/** Latest thing received from each other person, if it is unfinished typing. */
function typingNow(obs: Observation): ReceivedEvent[] {
  const latest = new Map<string, ReceivedEvent>();
  for (const r of obs.received) {
    if (r.event.emitter === obs.id) continue;
    if (r.event.kind === "message" || r.event.kind === "key") latest.set(r.event.emitter, r);
  }
  return [...latest.values()].filter((r) => r.event.kind === "key" && String(r.event.payload) !== "");
}

/** One person's transcript, in the order things reached them. */
export function Chat({ scene, obs, onSend, onType, emptyHint }: Props) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const messages = obs.received.filter((r) => r.event.kind === "message");
  const byId = useMemo(() => indexEvents(scene.world.events), [scene.world.events.length, scene.world]);
  const mine = messages.filter((r) => r.event.emitter === obs.id);
  const typing = typingNow(obs);
  const theirs = scene.selfLabel ? `${scene.selfLabel}'s` : "yours";

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, typing.length, obs.id]);

  return (
    <div className="chat">
      <div className="chat-list" aria-live="polite">
        {messages.length === 0 && typing.length === 0 && (
          <p className="note">{emptyHint ?? "Nothing has reached you yet. Send a message and watch it spread."}</p>
        )}
        {messages.map((r) => {
          const own = r.event.emitter === obs.id;
          const who = scene.people[r.event.emitter];
          const crossedWith = own
            ? []
            : mine.filter((m) => crossed(r.event, m.event, byId)).map((m) => String(m.event.payload));
          const fresh = !own && obs.tau - r.receivedTau < FRESH;
          return (
            <div key={r.event.id} className={`msg${own ? " own" : ""}${fresh ? " fresh" : ""}`}>
              {!own && (
                <div className="msg-from" style={{ color: who?.color }}>
                  {who?.name ?? r.event.emitter}
                </div>
              )}
              <div className="msg-text">{String(r.event.payload)}</div>
              <div className="msg-meta">
                {own ? (
                  <>sent {clockOf(scene, r.event.emitter, r.event.tau)}</>
                ) : (
                  <>
                    sent {clockOf(scene, r.event.emitter, r.event.tau)} their clock
                    <br />
                    arrived {clockOf(scene, obs.id, r.receivedTau)} {theirs}
                  </>
                )}
              </div>
              {crossedWith.length > 0 && (
                <div className="msg-crossed">
                  Crossed in flight with {crossedWith.length === 1 ? `"${crossedWith[0]}"` : `${crossedWith.length} of your messages`}
                </div>
              )}
            </div>
          );
        })}
        {typing.map((r) => {
          const who = scene.people[r.event.emitter];
          const rate = obs.others.find((o) => o.id === r.event.emitter)?.doppler ?? 1;
          return (
            <div key={r.event.emitter} className="msg typing">
              <div className="msg-from" style={{ color: who?.color }}>
                {who?.name ?? r.event.emitter} is typing
              </div>
              <div className="msg-text" style={{ color: dopplerColor(rate) }}>
                {String(r.event.payload)}
                <span className="caret" />
              </div>
              <div className="msg-meta">
                {Math.abs(rate - 1) < 0.03
                  ? "arriving at normal speed"
                  : `arriving at ${rate.toFixed(2)}× speed, ${rate < 1 ? "moving away" : "coming closer"}`}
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
          placeholder={scene.selfLabel ? `Message as ${scene.selfLabel}` : "Message everyone"}
          aria-label="Message"
          maxLength={500}
          enterKeyHint="send"
        />
        <button type="submit" className="primary" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
