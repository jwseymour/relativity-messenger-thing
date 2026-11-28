import { useState } from "react";
import type { Observation } from "../../core";
import { Chat } from "./Chat";
import { Compare } from "./Compare";
import type { Scene } from "./scene";
import { Segmented } from "./ui";

export type SideTab = "chat" | "compare";

interface Props {
  scene: Scene;
  obs: Observation;
  onSend: (text: string) => void;
  onType?: (draft: string) => void;
  emptyHint?: string;
  /** Set these to let the screen choose the tab and comparison (used by the guided demo). */
  tab?: SideTab;
  onTab?: (tab: SideTab) => void;
  compareWith?: string | null;
}

/** The side panel: one transcript, or two compared. On phones it folds down to just the message box. */
export function Side({ scene, obs, onSend, onType, emptyHint, tab, onTab, compareWith }: Props) {
  const [own, setOwn] = useState<SideTab>("chat");
  const [folded, setFolded] = useState(false);
  const current = tab ?? own;
  const unread = obs.received.filter((r) => r.event.kind === "message").length;
  return (
    <div className={folded ? "side folded" : "side"}>
      <div className="tabs">
        <Segmented<SideTab>
          label="Side panel"
          value={current}
          onChange={(next) => {
            setOwn(next);
            onTab?.(next);
            setFolded(false);
          }}
          options={[
            { value: "chat", label: `Messages${unread ? ` (${unread})` : ""}` },
            { value: "compare", label: "Compare histories" },
          ]}
        />
        <button type="button" className="fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          {folded ? "Show" : "Hide"}
        </button>
      </div>
      {current === "chat" ? (
        <Chat scene={scene} obs={obs} onSend={onSend} onType={onType} emptyHint={emptyHint} />
      ) : (
        <Compare scene={scene} me={obs.id} t={obs.t} pick={compareWith} />
      )}
    </div>
  );
}
