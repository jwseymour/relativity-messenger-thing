import {
  positionAt,
  toMetres,
  type ClientMessage,
  type ServerMessage,
  type Vec,
  type World,
} from "../../core";
import type { Person, Scene } from "./scene";

/**
 * Everyone views the room this many seconds late, so that positions between
 * the latest readings are always known and movement looks smooth.
 */
const VIEW_DELAY = 1.2;
/** Seconds between position reports while walking by tapping the map. */
const REPORT_EVERY = 0.25;
/** GPS fixes less accurate than this many metres are ignored. */
const WORST_ACCURACY = 50;

export type Status = "connecting" | "joined" | "reconnecting" | "closed";

/**
 * This person's id. Normally kept per tab; when a tracker app is posting
 * positions under the id it has to survive closing the page, so it is kept
 * for the whole browser instead.
 */
function ownId(lasting: boolean): string {
  const make = () => crypto.randomUUID();
  try {
    const store = lasting ? localStorage : sessionStorage;
    const saved = store.getItem("slow-light-id");
    if (saved) return saved;
    const id = make();
    store.setItem("slow-light-id", id);
    return id;
  } catch {
    return make();
  }
}

/** A connection to a live room. Holds the shared world as this client knows it. */
export class LiveSession implements Scene {
  world: World = { c: 1, lines: {}, events: [] };
  people: Record<string, Person> = {};
  me: string;
  target: Vec | null = null;
  status: Status = "connecting";
  /** Travelling speed in m/s when moving by tapping the map. */
  speed = 5.4;
  gpsError = "";

  private socket!: WebSocket;
  private closing = false;
  private retries = 0;
  private join: { room: string; name: string; c: number | undefined };
  private epoch = 0;
  /** Room time minus local monotonic time, in seconds. */
  private offset = 0;
  private bestRoundTrip = Infinity;
  /** Where this client last told the server it was. */
  private reported: Vec | null = null;
  private timers: number[] = [];
  private gpsWatch: number | null = null;
  private smoothed: Vec | null = null;

  /**
   * @param start Where to appear on joining, or null to wait for a tracker app to report a position.
   */
  constructor(room: string, name: string, c: number | undefined, private start: Vec | null) {
    this.me = ownId(start === null);
    this.join = { room, name, c };
    this.connect();
    this.timers.push(window.setInterval(() => this.ping(), 5000));
    this.timers.push(window.setInterval(() => this.walk(), REPORT_EVERY * 1000));
  }

  /** Open the connection, and reopen it if it drops (phones drop it whenever the screen locks). */
  private connect(): void {
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(`${scheme}://${location.host}/ws`);
    this.socket = socket;
    socket.onopen = () => {
      this.send({ type: "join", id: this.me, ...this.join });
      this.ping();
    };
    socket.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage);
    socket.onclose = () => {
      if (this.closing || this.socket !== socket) return;
      this.status = this.status === "connecting" && this.retries > 4 ? "closed" : "reconnecting";
      const wait = Math.min(5000, 500 * 2 ** this.retries++);
      this.timers.push(window.setTimeout(() => this.connect(), wait));
    };
  }

  /** Room time as this client displays it. */
  now(): number {
    return performance.now() / 1000 + this.offset - VIEW_DELAY;
  }

  clockBase(id: string): number {
    const began = this.world.lines[id]?.samples[0]?.t ?? 0;
    const d = new Date(this.epoch + began * 1000);
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
  }

  /** Wall-clock time of day for a room time, in seconds. */
  roomClock(t: number): number {
    const d = new Date(this.epoch + t * 1000);
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  }

  say(text: string): void {
    this.send({ type: "message", text, t: this.now() });
  }

  /** Share what is in the message box, so others can watch it being typed. */
  typing(text: string): void {
    this.send({ type: "typing", text, t: this.now() });
  }

  setTarget(target: Vec | null): void {
    this.target = target;
  }

  /** Put this person somewhere immediately (subject to the server's speed limit). */
  place(p: Vec): void {
    this.reported = p;
    this.send({ type: "position", x: p.x, y: p.y });
  }

  get usingGps(): boolean {
    return this.gpsWatch !== null;
  }

  startGps(): void {
    if (this.gpsWatch !== null) return;
    if (!navigator.geolocation) {
      this.gpsError = "This browser has no location support.";
      return;
    }
    this.target = null;
    this.gpsError = "";
    // Location updates stop when the screen locks, so try to keep it awake.
    void (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<unknown> } }).wakeLock
      ?.request("screen")
      .catch(() => undefined);
    this.gpsWatch = navigator.geolocation.watchPosition(
      (fix) => {
        if (fix.coords.accuracy > WORST_ACCURACY) return;
        const raw = toMetres(fix.coords.latitude, fix.coords.longitude);
        const prev = this.smoothed;
        this.smoothed = prev
          ? { x: prev.x + (raw.x - prev.x) * 0.5, y: prev.y + (raw.y - prev.y) * 0.5 }
          : raw;
        this.place(this.smoothed);
      },
      (err) => {
        this.gpsError = err.message || "Location unavailable.";
        this.stopGps();
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    );
  }

  stopGps(): void {
    if (this.gpsWatch !== null) navigator.geolocation.clearWatch(this.gpsWatch);
    this.gpsWatch = null;
    this.smoothed = null;
  }

  close(): void {
    this.closing = true;
    this.stopGps();
    for (const t of this.timers) clearInterval(t);
    this.socket.close();
  }

  private send(message: ClientMessage): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private ping(): void {
    this.send({ type: "ping", sent: performance.now() });
  }

  private syncClock(roomNow: number, roundTrip: number): void {
    // The quickest round trip gives the most trustworthy reading.
    if (roundTrip > this.bestRoundTrip) return;
    this.bestRoundTrip = roundTrip;
    this.offset = roomNow + roundTrip / 2000 - performance.now() / 1000;
  }

  private walk(): void {
    if (this.status !== "joined" || this.usingGps || !this.target || !this.reported) return;
    const dx = this.target.x - this.reported.x;
    const dy = this.target.y - this.reported.y;
    const dist = Math.hypot(dx, dy);
    const stride = this.speed * REPORT_EVERY;
    if (dist <= stride) {
      this.place(this.target);
      this.target = null;
    } else {
      this.place({ x: this.reported.x + (dx / dist) * stride, y: this.reported.y + (dy / dist) * stride });
    }
  }

  private receive(msg: ServerMessage): void {
    if (msg.type === "welcome") {
      this.epoch = msg.epoch;
      this.world = msg.world;
      this.people = msg.people;
      if (this.bestRoundTrip === Infinity) this.offset = msg.now - performance.now() / 1000;
      this.status = "joined";
      this.retries = 0;
      const mine = this.world.lines[this.me];
      if (mine && mine.samples.length > 0) {
        // Rejoining: carry on from where the server last had us.
        this.reported = positionAt(mine, Infinity);
      } else if (this.start) {
        this.place(this.start);
      }
    } else if (msg.type === "pong") {
      this.syncClock(msg.now, performance.now() - msg.sent);
    } else if (msg.type === "person") {
      this.people[msg.id] = msg.person;
    } else if (msg.type === "sample") {
      const line = (this.world.lines[msg.id] ??= { id: msg.id, samples: [] });
      line.samples.push(msg.sample);
    } else if (msg.type === "replan") {
      const line = (this.world.lines[msg.id] ??= { id: msg.id, samples: [] });
      const from = msg.samples[0]?.t ?? Infinity;
      while (line.samples.length > 0 && line.samples[line.samples.length - 1]!.t >= from) line.samples.pop();
      line.samples.push(...msg.samples);
    } else if (msg.type === "event") {
      this.world.events.push(msg.event);
    }
  }
}
