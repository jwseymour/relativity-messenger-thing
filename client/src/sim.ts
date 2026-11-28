import {
  DEFAULT_C,
  emit,
  gamma,
  parseGpx,
  trackToWorldline,
  positionAt,
  receivedBy,
  toMetres,
  velocityAt,
  type Sample,
  type Vec,
  type World,
  type Worldline,
} from "../../core";
import type { Person, Scene } from "./scene";

export const PLAYER = "you";

/** Paths begin this long before the simulation starts, so light from everyone has already spread. */
const HISTORY = 3600;
/** How far ahead character routes are laid out, in seconds of map time. */
const HORIZON = 12 * 3600;
/** Characters type this many characters per second of their own map time. */
const TYPING_SPEED = 7;
/** Characters' typing is shared every this many characters. */
const KEY_STEP = 2;

export interface Character {
  id: string;
  name: string;
  color: string;
  /** Seconds between hearing the player and replying. */
  replyDelay: number;
  reply: (heard: string) => string;
  /** Unprompted messages, at seconds of map time after the start. */
  script: { t: number; text: string }[];
}

export interface Sim extends Scene {
  world: World;
  /** Current map time. The simulation starts at 0. */
  t: number;
  /** Player's chosen travelling speed in m/s. */
  speed: number;
  /** Where the player is heading, if anywhere. */
  target: Vec | null;
  characters: Character[];
  people: Record<string, Person>;
  /** Things characters are due to emit: finished messages and the keystrokes leading up to them. */
  pending: { from: string; at: number; kind: "message" | "key"; text: string }[];
  repliedTo: Set<string>;
  scriptSent: Set<string>;
}

// Approximate landmark coordinates.
const PLACES = {
  greatStMarys: [52.2053, 0.1182],
  kings: [52.2043, 0.1166],
  trinity: [52.207, 0.1178],
  computerLab: [52.2109, 0.0917],
  parkersPiece: [52.202, 0.128],
  station: [52.1943, 0.1371],
  jesusGreen: [52.2115, 0.121],
  fitzwilliam: [52.1998, 0.1195],
} satisfies Record<string, [number, number]>;

function place(name: keyof typeof PLACES): Vec {
  const [lat, lon] = PLACES[name];
  return toMetres(lat, lon);
}

/** A path that goes back and forth along the waypoints at a constant speed. */
function patrol(id: string, points: Vec[], speed: number): Worldline {
  const samples: Sample[] = [{ t: -HISTORY, ...points[0]! }];
  if (points.length < 2 || speed <= 0) return { id, samples };
  let i = 0;
  let step = 1;
  let t = -HISTORY;
  while (t < HORIZON) {
    if (i + step < 0 || i + step >= points.length) step = -step;
    const a = points[i]!;
    const b = points[i + step]!;
    t += Math.hypot(b.x - a.x, b.y - a.y) / speed;
    samples.push({ t, ...b });
    i += step;
  }
  return { id, samples };
}

export function createSim(c: number = DEFAULT_C): Sim {
  const characters: Character[] = [
    {
      id: "porter",
      name: "Porter",
      color: "#f2c14e",
      replyDelay: 4,
      reply: (heard) => `Noted: "${heard}". Keep off the grass.`,
      script: [{ t: 20, text: "Gates close at midnight. Whenever that is for you." }],
    },
    {
      id: "supervisor",
      name: "Supervisor",
      color: "#c58af9",
      replyDelay: 8,
      reply: (heard) => `Re "${heard}": the deadline was when I sent this, not when you read it.`,
      script: [{ t: 5, text: "Supervision work is due. Where are you?" }],
    },
    {
      id: "cyclist",
      name: "Cyclist",
      color: "#5ad1a0",
      replyDelay: 3,
      reply: (heard) => `Can't stop! Got "${heard}" somewhere near the station, I think.`,
      script: [{ t: 40, text: "On my way to Jesus Green. Or I was when I sent this." }],
    },
  ];

  const lines: Worldline[] = [
    { id: PLAYER, samples: [{ t: -HISTORY, ...place("greatStMarys") }] },
    patrol("porter", [place("kings"), place("trinity")], 1.3),
    patrol("supervisor", [place("computerLab")], 0),
    patrol("cyclist", [place("station"), place("parkersPiece"), place("jesusGreen")], 6.5),
  ];

  const people: Sim["people"] = { [PLAYER]: { name: "You", color: "#ffffff" } };
  for (const ch of characters) people[ch.id] = { name: ch.name, color: ch.color };

  return {
    world: { c, lines: Object.fromEntries(lines.map((l) => [l.id, l])), events: [] },
    me: PLAYER,
    clockBase: () => 11 * 3600,
    t: 0,
    speed: 12 * 0.44704,
    target: null,
    characters,
    people,
    pending: [],
    repliedTo: new Set(),
    scriptSent: new Set(),
  };
}

/** Send the player towards a point at the current speed, replacing any journey in progress. */
export function setTarget(sim: Sim, target: Vec | null): void {
  const line = sim.world.lines[PLAYER]!;
  const here = positionAt(line, sim.t);
  const s = line.samples;
  while (s.length > 0 && s[s.length - 1]!.t >= sim.t) s.pop();
  s.push({ t: sim.t, ...here });
  sim.target = null;
  if (!target || sim.speed <= 0) return;
  const dist = Math.hypot(target.x - here.x, target.y - here.y);
  if (dist < 0.5) return;
  s.push({ t: sim.t + dist / sim.speed, ...target });
  sim.target = target;
}

export function setSpeed(sim: Sim, speed: number): void {
  sim.speed = speed;
  if (sim.target) setTarget(sim, sim.target);
}

export function sendMessage(sim: Sim, text: string): void {
  emit(sim.world, PLAYER, sim.t, "message", text);
}

/** Share what is in the player's message box, so characters could watch it being typed. */
export function sendTyping(sim: Sim, draft: string): void {
  emit(sim.world, PLAYER, sim.t, "key", draft);
}

const RIDE_COLORS = ["#ff8a7a", "#6ec6ff", "#f78fb3", "#b8e06a"];

/** Add a recorded GPX ride as another person, starting now. Returns false if the file has no track. */
export function addRide(sim: Sim, name: string, gpx: string): boolean {
  const points = parseGpx(gpx);
  if (points.length < 2) return false;
  const id = `ride-${Object.keys(sim.world.lines).length}`;
  sim.world.lines[id] = trackToWorldline(id, points, sim.t, sim.world.c);
  sim.people[id] = { name, color: RIDE_COLORS[Object.keys(sim.people).length % RIDE_COLORS.length]! };
  return true;
}

export function playerSpeed(sim: Sim): number {
  const v = velocityAt(sim.world.lines[PLAYER]!, sim.t);
  return Math.hypot(v.x, v.y);
}

/**
 * Advance the simulation. `ownSeconds` is time on the player's own clock, so
 * the rest of the world advances faster while the player is moving.
 */
export function step(sim: Sim, ownSeconds: number): void {
  const line = sim.world.lines[PLAYER]!;
  const { c } = sim.world;
  // Advance leg by leg so the rate changes exactly when the player stops.
  let remaining = ownSeconds;
  while (remaining > 1e-9) {
    const g = gamma(playerSpeed(sim), c);
    const last = line.samples[line.samples.length - 1]!;
    const legLeft = last.t > sim.t ? last.t - sim.t : Infinity;
    const mapStep = Math.min(remaining * g, legLeft);
    sim.t += mapStep;
    remaining -= mapStep / g;
  }
  const last = line.samples[line.samples.length - 1]!;
  if (sim.target && sim.t >= last.t) sim.target = null;

  for (const ch of sim.characters) {
    for (const said of ch.script) {
      const key = `${ch.id}:${said.t}`;
      if (said.t <= sim.t && !sim.scriptSent.has(key)) {
        sim.scriptSent.add(key);
        emit(sim.world, ch.id, said.t, "message", said.text);
      }
    }
    for (const r of receivedBy(sim.world, sim.world.lines[ch.id]!, sim.t)) {
      if (r.event.emitter !== PLAYER || r.event.kind !== "message") continue;
      const key = `${ch.id}:${r.event.id}`;
      if (sim.repliedTo.has(key)) continue;
      sim.repliedTo.add(key);
      // Characters type their replies out, so the typing can be watched arriving.
      const text = ch.reply(String(r.event.payload));
      const began = r.receivedAt + ch.replyDelay;
      for (let n = KEY_STEP; n < text.length; n += KEY_STEP) {
        sim.pending.push({ from: ch.id, at: began + n / TYPING_SPEED, kind: "key", text: text.slice(0, n) });
      }
      sim.pending.push({ from: ch.id, at: began + text.length / TYPING_SPEED, kind: "message", text });
    }
  }

  sim.pending.sort((a, b) => a.at - b.at);
  while (sim.pending.length > 0 && sim.pending[0]!.at <= sim.t) {
    const due = sim.pending.shift()!;
    emit(sim.world, due.from, due.at, due.kind, due.text);
  }
}
