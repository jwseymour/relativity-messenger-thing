import { useState, type ReactNode } from "react";
import type { ViewMode } from "./draw";

export const MPH = 0.44704;

export type AnyView = ViewMode | "spacetime";

/** A row of mutually exclusive buttons. */
export function Segmented<T extends string | number>(props: {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="segmented" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={props.value === o.value}
          className={props.value === o.value ? "on" : ""}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Clock({ label, value }: { label: string; value: string }) {
  return (
    <div className="clock">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </div>
  );
}

/** A labelled group of controls inside the panel. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <div className="label">{label}</div>
      {children}
    </div>
  );
}

export function ViewSwitch({ view, onChange, whose }: { view: AnyView; onChange: (v: AnyView) => void; whose: string }) {
  return (
    <Field label="View">
      <Segmented<AnyView>
        label="View"
        value={view}
        onChange={onChange}
        options={[
          { value: "mine", label: whose },
          { value: "restFrame", label: "Rest frame" },
          { value: "spacetime", label: "Space-time" },
        ]}
      />
      <div className="note">
        {view === "mine" && "Only light that has already arrived. Everyone appears where they were."}
        {view === "restFrame" && "Everything as it is right now. Dashed dots show where each person is seen."}
        {view === "spacetime" && "The rest frame with time as the vertical axis."}
      </div>
    </Field>
  );
}

function startsOpen(): boolean {
  return typeof matchMedia === "undefined" || !matchMedia("(max-width: 760px)").matches;
}

/**
 * The floating control panel. Its head (clocks) is always visible; the rest
 * folds away, and starts folded on phones so the map isn't covered.
 */
export function Panel({ head, children }: { head: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(startsOpen);
  return (
    <div className={open ? "panel" : "panel folded"}>
      <div className="panel-head">
        <div className="panel-clocks">{head}</div>
        <button
          type="button"
          className="fold"
          aria-expanded={open}
          aria-label={open ? "Hide controls" : "Show controls"}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide" : "Controls"}
        </button>
      </div>
      {open && <div className="panel-body">{children}</div>}
    </div>
  );
}

export function minutes(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function duration(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
}
