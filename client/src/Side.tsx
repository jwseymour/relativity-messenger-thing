import { useState } from "react";
import type { Observation } from "../../core";
import { Chat } from "./Chat";
import { Compare } from "./Compare";
import type { Scene } from "./scene";

interface Props {
  scene: Scene;
  obs: Observation;
  onSend: (text: string) => void;
  onType?: (draft: string) => void;
}

/** The side panel: your own transcript, or two transcripts compared. */
export function Side({ scene, obs, onSend, onType }: Props) {
  const [tab, setTab] = useState<"chat" | "compare">("chat");
  return (
    <div className="side">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "chat"} className={tab === "chat" ? "on" : ""} onClick={() => setTab("chat")}>
          Messages
        </button>
        <button role="tab" aria-selected={tab === "compare"} className={tab === "compare" ? "on" : ""} onClick={() => setTab("compare")}>
          Compare histories
        </button>
      </div>
      {tab === "chat" ? <Chat scene={scene} obs={obs} onSend={onSend} onType={onType} /> : <Compare scene={scene} t={obs.t} />}
    </div>
  );
}
