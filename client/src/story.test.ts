import { describe, expect, it } from "vitest";
import { observe, positionAt, properTimeAt, receivedBy } from "../../core";
import { DEMO_LENGTH, createDemo, stepDemo } from "./story";

function played() {
  const demo = createDemo();
  // Step in quarter seconds, as the screen would at a fast playback rate.
  for (let t = 0; t < DEMO_LENGTH; t += 0.25) stepDemo(demo, 0.25);
  return demo;
}

describe("demo story", () => {
  const demo = played();
  const { world } = demo;
  const heardBy = (id: string) =>
    receivedBy(world, world.lines[id]!, demo.t).filter((r) => r.event.kind === "message");
  const order = (id: string) => heardBy(id).map((r) => r.event.id);
  const before = (id: string, first: string, second: string) =>
    order(id).indexOf(demo.sent[first]!) < order(id).indexOf(demo.sent[second]!);

  it("sends every scripted line", () => {
    expect(demo.waiting).toHaveLength(0);
    expect(demo.pending).toHaveLength(0);
    expect(Object.keys(demo.sent)).toHaveLength(13);
  });

  it("people disagree about which lunch invitation came first", () => {
    expect(before("ben", "a1", "d1")).toBe(true);
    expect(before("cat", "a1", "d1")).toBe(true);
    expect(before("eve", "d1", "a1")).toBe(true);
    expect(before("dev", "d1", "a1")).toBe(true);
  });

  it("Cat outruns the essay reminder for minutes", () => {
    const reminder = heardBy("cat").find((r) => r.event.id === demo.sent["d2"])!;
    const cat = positionAt(world.lines["cat"]!, 40);
    const dev = positionAt(world.lines["dev"]!, 40);
    const ifStill = 40 + Math.hypot(cat.x - dev.x, cat.y - dev.y) / world.c;
    expect(reminder.receivedAt).toBeGreaterThan(ifStill + 60);
    expect(reminder.receivedAt).toBeLessThan(DEMO_LENGTH);
  });

  it("Ben comes back younger than Ada, standing next to her", () => {
    const ada = properTimeAt(world.lines["ada"]!, demo.t, world.c);
    const ben = properTimeAt(world.lines["ben"]!, demo.t, world.c);
    expect(ada - ben).toBeGreaterThan(120);
    const seen = observe(world, "ada", demo.t).others.find((o) => o.id === "ben")!;
    expect(Math.hypot(seen.pos.x - observe(world, "ada", demo.t).pos.x, seen.pos.y - observe(world, "ada", demo.t).pos.y)).toBeLessThan(20);
  });
});
