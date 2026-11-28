import {
  DEFAULT_C,
  emit,
  receivedBy,
  toMetres,
  type Sample,
  type Vec,
  type World,
  type Worldline,
} from "../../core";
import type { Person, Scene } from "./scene";

/** Everyone has existed for this long before the demo starts, so their light has already spread. */
const HISTORY = 600;
/** Map time at which the scripted story is over. */
export const DEMO_LENGTH = 600;
const TYPING_SPEED = 7;
const KEY_STEP = 2;
const MPH = 0.44704;

// Approximate coordinates.
const at = (lat: number, lon: number): Vec => toMetres(lat, lon);
const GREAT_ST_MARYS = at(52.2053, 0.1182);
const BESIDE_ADA = at(52.20535, 0.11835);
const PARKERS_PIECE = at(52.202, 0.128);
const FAR_EAST = at(52.199, 0.156);
const COMPUTER_LAB = at(52.2109, 0.0917);
const CHURCHILL = at(52.213, 0.101);
const TURNAROUND = at(52.215, 0.101);

/** Build a path from a start point and a list of "leave at this time for that place at this speed". */
function route(id: string, start: Vec, legs: { leave: number; to: Vec; speed: number }[]): Worldline {
  const samples: Sample[] = [{ t: -HISTORY, ...start }];
  let here = start;
  for (const leg of legs) {
    samples.push({ t: leg.leave, ...here });
    const dist = Math.hypot(leg.to.x - here.x, leg.to.y - here.y);
    samples.push({ t: leg.leave + dist / leg.speed, ...leg.to });
    here = leg.to;
  }
  return { id, samples };
}

interface Line {
  key: string;
  from: string;
  text: string;
  /** Sent at this map time... */
  at?: number;
  /** ...or this many seconds after the sender receives another line. */
  after?: { key: string; delay: number };
}

const SCRIPT: Line[] = [
  { key: "a1", from: "ada", at: 10, text: "Lunch at 1? Meet at Great St Mary's." },
  { key: "d1", from: "dev", at: 12, text: "Lunch at 12? Meet at the Computer Lab." },
  { key: "c0", from: "cat", at: 28, text: "Heading east. Fast." },
  { key: "b1", from: "ben", at: 34, text: "Off for a ride. Back in a few minutes, by my watch." },
  { key: "d2", from: "dev", at: 40, text: "Cat, your essay is due in five minutes." },
  { key: "e1", from: "eve", after: { key: "d1", delay: 6 }, text: "Dev said 12 at the Lab. I'm in." },
  { key: "e2", from: "eve", after: { key: "a1", delay: 6 }, text: "Hang on, Ada says 1 at Great St Mary's. Who asked first?" },
  { key: "a2", from: "ada", after: { key: "d1", delay: 5 }, text: "Dev, I asked first. Didn't I?" },
  { key: "d3", from: "dev", after: { key: "a1", delay: 5 }, text: "Ada, I'd said 12 long before I heard from you." },
  { key: "b2", from: "ben", at: 250, text: "Turning round. See you soon." },
  { key: "c1", from: "cat", after: { key: "d2", delay: 4 }, text: "Only just got this. I was outrunning it." },
  { key: "a3", from: "ada", at: 450, text: "Welcome back, Ben. What time do you make it?" },
  { key: "b3", from: "ben", after: { key: "a3", delay: 3 }, text: "Earlier than you do. I've aged less than you." },
];

export interface Demo extends Scene {
  /** Current map time. */
  t: number;
  /** Script lines not yet scheduled, and emissions waiting for their time. */
  waiting: Line[];
  pending: { from: string; at: number; kind: "message" | "key"; text: string; key?: string }[];
  /** Event id of each script line once sent. */
  sent: Record<string, string>;
}

export function createDemo(c: number = DEFAULT_C): Demo {
  const people: Record<string, Person> = {
    ada: { name: "Ada", color: "#f2c14e" },
    ben: { name: "Ben", color: "#5ad1a0" },
    cat: { name: "Cat", color: "#ff8a7a" },
    dev: { name: "Dev", color: "#c58af9" },
    eve: { name: "Eve", color: "#6ec6ff" },
  };
  const lines = [
    route("ada", GREAT_ST_MARYS, []),
    // The travelling twin: out and back at 17 mph.
    route("ben", BESIDE_ADA, [
      { leave: 20, to: TURNAROUND, speed: 17 * MPH },
      { leave: 232, to: BESIDE_ADA, speed: 17 * MPH },
    ]),
    // Flees east at 18 mph, just ahead of a message she doesn't want.
    route("cat", PARKERS_PIECE, [{ leave: 30, to: FAR_EAST, speed: 18 * MPH }]),
    route("dev", COMPUTER_LAB, []),
    route("eve", CHURCHILL, []),
  ];
  const world: World = { c, lines: Object.fromEntries(lines.map((l) => [l.id, l])), events: [] };
  return {
    world,
    people,
    me: "ada",
    get selfLabel() {
      return people[this.me]?.name;
    },
    target: null,
    clockBase: () => 12 * 3600 - HISTORY,
    t: 0,
    waiting: [...SCRIPT],
    pending: [],
    sent: {},
  };
}

/** Queue a line to be typed out and then sent, finishing at `sendAt`. */
function schedule(demo: Demo, line: Line, sendAt: number): void {
  const began = sendAt - line.text.length / TYPING_SPEED;
  for (let n = KEY_STEP; n < line.text.length; n += KEY_STEP) {
    demo.pending.push({ from: line.from, at: began + n / TYPING_SPEED, kind: "key", text: line.text.slice(0, n) });
  }
  demo.pending.push({ from: line.from, at: sendAt, kind: "message", text: line.text, key: line.key });
}

/** Advance the demo by a number of seconds of map time. */
export function stepDemo(demo: Demo, seconds: number): void {
  demo.t += seconds;
  demo.waiting = demo.waiting.filter((line) => {
    if (line.at !== undefined) {
      schedule(demo, line, line.at);
      return false;
    }
    const cause = demo.sent[line.after!.key];
    if (!cause) return true;
    const heard = receivedBy(demo.world, demo.world.lines[line.from]!, demo.t).find((r) => r.event.id === cause);
    if (!heard) return true;
    // Replies take time to type as well as the pause before starting.
    schedule(demo, line, heard.receivedAt + line.after!.delay + line.text.length / TYPING_SPEED);
    return false;
  });
  demo.pending.sort((a, b) => a.at - b.at);
  while (demo.pending.length > 0 && demo.pending[0]!.at <= demo.t) {
    const due = demo.pending.shift()!;
    const event = emit(demo.world, due.from, due.at, due.kind, due.text);
    if (due.key) demo.sent[due.key] = event.id;
  }
}

/** Send a message as the person currently being watched. */
export function sayInDemo(demo: Demo, text: string): void {
  emit(demo.world, demo.me, demo.t, "message", text);
}

/** One step of the guided tour: what to look at, through whose eyes, and what it shows. */
export interface Chapter {
  /** Map time at which the chapter begins. */
  t: number;
  title: string;
  text: string;
  pov: string;
  view: "mine" | "restFrame" | "spacetime";
  /** Show the two-transcript comparison against this person. */
  compareWith?: string;
}

export const CHAPTERS: Chapter[] = [
  {
    t: 0,
    title: "Two invitations",
    text: "Ada, in the centre, and Dev, two kilometres west, each invite everyone to lunch, two seconds apart. Light crosses Cambridge at 20 mph, so each message is a slowly growing ring.",
    pov: "ada",
    view: "restFrame",
  },
  {
    t: 42,
    title: "Setting off",
    text: "Ben leaves on a 17 mph round trip. Cat rides east at 18 mph. Dev sends Cat an essay reminder, which chases her at 20.",
    pov: "ada",
    view: "restFrame",
  },
  {
    t: 95,
    title: "Eve's side of town",
    text: "This is all Eve can see. She has heard Dev's invitation but not Ada's, and she sees everyone where they were when their light left them, not where they are.",
    pov: "eve",
    view: "mine",
  },
  {
    t: 190,
    title: "Who asked first?",
    text: "Eve heard Dev, then Ada. Ben heard Ada, then Dev. Neither is mistaken: the invitations crossed in flight, so there is no single true order.",
    pov: "eve",
    view: "restFrame",
    compareWith: "ben",
  },
  {
    t: 245,
    title: "Outrunning a message",
    text: "Dev's reminder has been gaining on Cat at only 2 mph. Standing still she would have had it by about 12:05:40. She can delay it, but never escape it.",
    pov: "cat",
    view: "restFrame",
  },
  {
    t: 305,
    title: "The same story in space-time",
    text: "The map lies flat and time runs upwards. Each message spreads as a cone, and reaches a person where the cone meets their path. The paths that lean belong to Ben and Cat, the two who moved.",
    pov: "ada",
    view: "spacetime",
  },
  {
    t: 408,
    title: "Ben heads home",
    text: "Ada has only just seen Ben turn round, three minutes after he did it. His whole ride home now reaches her squeezed into half a minute, blue-shifted. On the way out he looked slow and red.",
    pov: "ada",
    view: "mine",
  },
  {
    t: 445,
    title: "The twin paradox",
    text: "Ben is back beside Ada, and his clock is more than three minutes behind hers. Neither clock is wrong. He took a shorter path through time.",
    pov: "ada",
    view: "mine",
  },
  {
    t: 520,
    title: "Caught at last",
    text: "Cat stopped riding at 12:04:31. The reminder sent at 12:00:40 finally reaches her around 12:09:12, after eight and a half minutes in flight.",
    pov: "cat",
    view: "mine",
  },
];

export function chapterAt(t: number): number {
  let index = 0;
  CHAPTERS.forEach((ch, i) => {
    if (t >= ch.t) index = i;
  });
  return index;
}

/** A fresh demo played forward to map time `t`. The story is deterministic, so this is how seeking works. */
export function demoAt(t: number): Demo {
  const demo = createDemo();
  for (let now = 0; now + 0.25 <= t; now += 0.25) stepDemo(demo, 0.25);
  return demo;
}
