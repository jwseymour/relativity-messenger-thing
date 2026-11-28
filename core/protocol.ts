import type { Sample, World, WorldEvent } from "./types";

export interface PersonInfo {
  name: string;
  color: string;
}

/** Messages a client sends to the room server. */
export type ClientMessage =
  | { type: "join"; room: string; id: string; name: string; c?: number }
  /** A raw position reading in map metres. The server stamps the time and enforces the speed limit. */
  | { type: "position"; x: number; y: number }
  /** A chat message sent at room time t (the client's slightly delayed view of now). */
  | { type: "message"; text: string; t: number }
  /** The text currently in the sender's message box, sent as they type. */
  | { type: "typing"; text: string; t: number }
  | { type: "ping"; sent: number };

/** Messages the room server sends to clients. */
export type ServerMessage =
  | {
      type: "welcome";
      /** Wall-clock time (ms since 1970) at which room time was 0. */
      epoch: number;
      /** Room time in seconds when this was sent. */
      now: number;
      world: World;
      people: Record<string, PersonInfo>;
    }
  | { type: "person"; id: string; person: PersonInfo }
  | { type: "sample"; id: string; sample: Sample }
  /**
   * A change of plan for someone's path: forget anything at or after the
   * first sample's time, then add these. Only ever changes the future.
   */
  | { type: "replan"; id: string; samples: Sample[] }
  | { type: "event"; event: WorldEvent }
  | { type: "pong"; sent: number; now: number };
