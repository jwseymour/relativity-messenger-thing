import { positionAt, toMetres, type Observation, type Vec } from "../../core";
import type { Marker } from "./draw";
import type { Sim } from "./sim";
import { minutes } from "./ui";

/** What a puzzle remembers from the moment it started. */
interface Start {
  tau: number;
  t: number;
}

export interface Outcome {
  won: boolean;
  text: string;
}

export interface Puzzle {
  id: string;
  name: string;
  brief: string;
  /** Places to mark on the map while the puzzle runs. */
  markers: Marker[];
  /** One line of progress shown while it runs. */
  status(sim: Sim, obs: Observation, start: Start): string;
  /** The result, once there is one. */
  outcome(sim: Sim, obs: Observation, start: Start): Outcome | null;
}

const LAB = toMetres(52.2109, 0.0917);
/** The gelato lasts this long on the carrier's own clock. */
const MELT = 240;
const REACH = 30;
const far = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export const PUZZLES: Puzzle[] = [
  {
    id: "gelato",
    name: "Gelato run",
    brief: "Carry a gelato to the Computer Lab. It melts after 4 minutes on your own clock, and at cycling speed the trip takes longer than that.",
    markers: [{ pos: LAB, label: "Computer Lab", color: "#ffd6a5" }],
    status: (_sim, obs, start) =>
      `Melts in ${minutes(MELT - (obs.tau - start.tau))} · ${Math.round(far(obs.pos, LAB))} m to go`,
    outcome: (_sim, obs, start) => {
      const felt = obs.tau - start.tau;
      const counted = obs.t - start.t;
      if (far(obs.pos, LAB) < REACH) {
        return {
          won: true,
          text: `Delivered. Cambridge counted ${minutes(counted)} for the trip, but the gelato only felt ${minutes(felt)}.`,
        };
      }
      if (felt >= MELT) {
        return {
          won: false,
          text: `Melted ${Math.round(far(obs.pos, LAB))} m short, after ${minutes(counted)} of Cambridge time. Go faster: your clock slows down, the distance doesn't.`,
        };
      }
      return null;
    },
  },
  {
    id: "catch",
    name: "Catch the cyclist",
    brief: "Get within 25 m of the Cyclist. You only ever see where they were, so aim for where they will be.",
    markers: [],
    status: (_sim, obs) => {
      const seen = obs.others.find((o) => o.id === "cyclist");
      return seen
        ? `They appear ${Math.round(far(obs.pos, seen.pos))} m away, but that was ${Math.round(obs.t - seen.emittedAt)} s ago.`
        : "Their light hasn't reached you yet.";
    },
    outcome: (sim, obs, start) =>
      far(obs.pos, positionAt(sim.world.lines["cyclist"]!, obs.t)) < 25
        ? {
            won: true,
            text: `Caught, after ${minutes(obs.tau - start.tau)} on your clock and ${minutes(obs.t - start.t)} on Cambridge's.`,
          }
        : null,
  },
];
