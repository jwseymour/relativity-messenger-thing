import { describe, expect, it } from "vitest";
import {
  DEFAULT_C,
  MAX_BETA,
  appendSample,
  arrivalTime,
  crossed,
  emit,
  happenedBefore,
  indexEvents,
  observe,
  positionAt,
  properTimeAt,
  retardedTime,
  toLatLon,
  toMetres,
  type Sample,
  type World,
  type Worldline,
} from "./index";

const c = DEFAULT_C;

function line(id: string, ...pts: [number, number, number][]): Worldline {
  return { id, samples: pts.map(([t, x, y]) => ({ t, x, y })) };
}

function world(...lines: Worldline[]): World {
  return { c, lines: Object.fromEntries(lines.map((l) => [l.id, l])), events: [] };
}

/** Small deterministic random generator so failures are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function randomWalk(id: string, rand: () => number, steps: number): Worldline {
  const w: Worldline = { id, samples: [] };
  let x = (rand() - 0.5) * 2000;
  let y = (rand() - 0.5) * 2000;
  appendSample(w, { t: 0, x, y }, c);
  for (let i = 1; i <= steps; i++) {
    // Raw steps of up to 3c, so the clamp is exercised.
    x += (rand() - 0.5) * 6 * c * 5;
    y += (rand() - 0.5) * 6 * c * 5;
    appendSample(w, { t: i * 5, x, y }, c);
  }
  return w;
}

describe("worldline", () => {
  it("interpolates and holds still outside its samples", () => {
    const w = line("a", [10, 0, 0], [20, 50, 0]);
    expect(positionAt(w, 15)).toEqual({ x: 25, y: 0 });
    expect(positionAt(w, 0)).toEqual({ x: 0, y: 0 });
    expect(positionAt(w, 99)).toEqual({ x: 50, y: 0 });
  });

  it("clamps readings that would exceed the speed limit", () => {
    const w: Worldline = { id: "bus", samples: [] };
    appendSample(w, { t: 0, x: 0, y: 0 }, c);
    const stored = appendSample(w, { t: 1, x: 100, y: 0 }, c)!;
    expect(stored.x).toBeCloseTo(MAX_BETA * c, 9);
    expect(appendSample(w, { t: 1, x: 5, y: 5 }, c)).toBeNull();
  });

  it("twin paradox: a 10 minute loop at 7.5 m/s takes about 5.4 minutes on the rider's clock", () => {
    const rider = line("rider", [0, 0, 0], [300, 2250, 0], [600, 0, 0]);
    const tau = properTimeAt(rider, 600, c);
    expect(tau).toBeCloseTo(600 * Math.sqrt(1 - (7.5 / c) ** 2), 9);
    expect(tau / 60).toBeCloseTo(5.44, 1);
    const home = line("home", [0, 0, 0]);
    expect(properTimeAt(home, 600, c)).toBe(600);
  });

  it("gelato: 3 km melts at 5.5 m/s but survives at 7.5 m/s (4 minute limit on the rider's clock)", () => {
    const slow = line("slow", [0, 0, 0], [3000 / 5.5, 3000, 0]);
    const fast = line("fast", [0, 0, 0], [3000 / 7.5, 3000, 0]);
    expect(properTimeAt(slow, 3000 / 5.5, c) / 60).toBeCloseTo(7.17, 1);
    expect(properTimeAt(fast, 3000 / 7.5, c) / 60).toBeCloseTo(3.63, 1);
  });
});

describe("light cone", () => {
  it("reaches a stationary receiver after distance / c", () => {
    const w = line("b", [0, 100, 0]);
    expect(arrivalTime({ t: 0, x: 0, y: 0 }, w, c, 1000)).toBeCloseTo(100 / c, 6);
    expect(arrivalTime({ t: 0, x: 0, y: 0 }, w, c, 5)).toBeNull();
  });

  it("outrunning: fleeing at 7.5 m/s delays a message from 100 m behind to about 69 s", () => {
    const fleeing = line("f", [0, 100, 0], [1000, 100 + 7500, 0]);
    expect(arrivalTime({ t: 0, x: 0, y: 0 }, fleeing, c, 1000)).toBeCloseTo(100 / (c - 7.5), 6);
  });

  it("never delivers a wavefront that passed before the path began", () => {
    const late = line("late", [100, 10, 0]);
    expect(arrivalTime({ t: 0, x: 0, y: 0 }, late, c, 1000)).toBeNull();
  });

  it("shows others where they were when the light left", () => {
    const mover = line("m", [0, 0, 0], [100, 500, 0]);
    const te = retardedTime({ x: 0, y: 0 }, 60, mover, c)!;
    // Light leaves x = 5*te at te and travels back to the origin by t = 60.
    expect(te).toBeCloseTo(60 / (1 + 5 / c), 6);
    expect(retardedTime({ x: 0, y: 0 }, 1, line("far", [0, 500, 0]), c)).toBeNull();
  });

  it("on random clamped paths, every message arrives after it is sent and exactly once", () => {
    const rand = rng(42);
    for (let trial = 0; trial < 200; trial++) {
      const sender = randomWalk("s", rand, 40);
      const receiver = randomWalk("r", rand, 40);
      const te = rand() * 100;
      const p = positionAt(sender, te);
      const event: Sample = { t: te, x: p.x, y: p.y };
      const end = 5000;
      const at = arrivalTime(event, receiver, c, end);
      expect(at).not.toBeNull();
      expect(at!).toBeGreaterThanOrEqual(te);
      // Once inside the wavefront the receiver can never get back out.
      for (let t = at! + 1; t < end; t += 37) {
        const q = positionAt(receiver, t);
        expect(c * (t - te) - Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(0);
      }
    }
  });
});

describe("histories", () => {
  it("messages that cross in flight arrive in different orders for different people", () => {
    const w = world(
      line("alice", [0, 0, 0]),
      line("bob", [0, 1000, 0]),
      line("nearAlice", [0, 100, 0]),
      line("nearBob", [0, 900, 0]),
    );
    const a = emit(w, "alice", 0, "message", "A");
    const b = emit(w, "bob", 0, "message", "B");
    const order = (id: string) => observe(w, id, 500).received.map((r) => r.event.payload);
    expect(order("nearAlice")).toEqual(["A", "B"]);
    expect(order("nearBob")).toEqual(["B", "A"]);
    expect(order("alice")).toEqual(["A", "B"]);
    expect(order("bob")).toEqual(["B", "A"]);
    expect(crossed(a, b, indexEvents(w.events))).toBe(true);
  });

  it("a reply never arrives before the message it replies to", () => {
    const rand = rng(7);
    for (let trial = 0; trial < 50; trial++) {
      const ids = ["p", "q", "r", "s"];
      const w = world(...ids.map((id) => randomWalk(id, rand, 60)));
      const first = emit(w, "p", 5, "message", "first");
      const heard = arrivalTime(first, w.lines["q"]!, c, 10000)!;
      const reply = emit(w, "q", heard + 1, "message", "reply");
      const byId = indexEvents(w.events);
      expect(reply.seen).toContain(first.id);
      expect(happenedBefore(first, reply, byId)).toBe(true);
      expect(crossed(first, reply, byId)).toBe(false);
      for (const id of ids) {
        const got = observe(w, id, 10000).received.map((r) => r.event.payload);
        expect(got).toEqual(["first", "reply"]);
      }
    }
  });

  it("hides messages and people whose light has not arrived yet", () => {
    const w = world(line("alice", [0, 0, 0]), line("bob", [0, 1000, 0]));
    emit(w, "alice", 0, "message", "hello");
    const early = observe(w, "bob", 50);
    expect(early.received).toHaveLength(0);
    expect(early.others).toHaveLength(0);
    const later = observe(w, "bob", 200);
    expect(later.received).toHaveLength(1);
    expect(later.received[0]!.receivedAt).toBeCloseTo(1000 / c, 6);
    expect(later.others.map((o) => o.id)).toEqual(["alice"]);
  });
});

describe("doppler", () => {
  const beta = 7.5 / c;

  it("a receding sender's clock is seen running at about 0.30x, an approaching one at about 3.4x", () => {
    const receding = world(line("me", [0, 0, 0]), line("them", [0, 100, 0], [1000, 7600, 0]));
    const seen = observe(receding, "me", 500).others[0]!;
    expect(seen.doppler).toBeCloseTo(Math.sqrt((1 - beta) / (1 + beta)), 9);
    expect(seen.doppler).toBeCloseTo(0.3, 1);

    const approaching = world(line("me", [0, 0, 0]), line("them", [0, 7600, 0], [1000, 100, 0]));
    const seen2 = observe(approaching, "me", 900).others[0]!;
    expect(seen2.doppler).toBeCloseTo(Math.sqrt((1 + beta) / (1 - beta)), 9);
    expect(seen2.doppler).toBeCloseTo(3.4, 1);
  });

  it("matches the spacing of keystrokes as they actually arrive", () => {
    const w = world(
      line("me", [0, 0, 0], [1000, 3000, 2000]),
      line("them", [0, 500, 300], [1000, -4000, 5000]),
    );
    const k1 = emit(w, "them", 100, "key", "a");
    const k2 = emit(w, "them", 100.01, "key", "b");
    const me = w.lines["me"]!;
    const r1 = arrivalTime(k1, me, c, 1000)!;
    const r2 = arrivalTime(k2, me, c, 1000)!;
    const measured =
      (k2.tau - k1.tau) / (properTimeAt(me, r2, c) - properTimeAt(me, r1, c));
    const predicted = observe(w, "me", r1).others[0]!.doppler;
    expect(predicted).toBeCloseTo(measured, 4);
  });
});

describe("geo", () => {
  it("round-trips latitude and longitude", () => {
    const p = toMetres(52.2109, 0.0917);
    const back = toLatLon(p);
    expect(back.lat).toBeCloseTo(52.2109, 9);
    expect(back.lon).toBeCloseTo(0.0917, 9);
    expect(Math.hypot(p.x, p.y)).toBeGreaterThan(1500);
    expect(Math.hypot(p.x, p.y)).toBeLessThan(2500);
  });
});

describe("recorded rides", () => {
  it("reads a GPX track and holds it under the speed limit", async () => {
    const { parseGpx, trackToWorldline } = await import("./index");
    const gpx = `<gpx><trk><trkseg>
      <trkpt lat="52.2053" lon="0.1182"><ele>10</ele><time>2026-11-28T10:00:00Z</time></trkpt>
      <trkpt lat="52.2054" lon="0.1183"><time>2026-11-28T10:00:05Z</time></trkpt>
      <trkpt lon="0.1300" lat="52.2060"><time>2026-11-28T10:00:10Z</time></trkpt>
    </trkseg></trk></gpx>`;
    const points = parseGpx(gpx);
    expect(points).toHaveLength(3);
    expect(points[1]!.time! - points[0]!.time!).toBe(5);
    const ride = trackToWorldline("ride", points, 100, c);
    expect(ride.samples.map((s) => s.t)).toEqual([100, 105, 110]);
    // The last hop is about 800 m in 5 s, far above c, so it is held back.
    const [, b, d] = ride.samples;
    expect(Math.hypot(d!.x - b!.x, d!.y - b!.y) / 5).toBeCloseTo(MAX_BETA * c, 6);
  });
});
