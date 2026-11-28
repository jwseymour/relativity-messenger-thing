// Writes the demo riders' paths as GPX files, for trying the recorded-ride import.
import { writeFileSync } from "node:fs";
import { positionAt, toLatLon } from "../core";
import { createDemo } from "../client/src/story";

const START = Date.parse("2026-11-28T12:00:00Z");
const demo = createDemo();

for (const [id, file] of [["ben", "ben-out-and-back"], ["cat", "cat-heading-east"]] as const) {
  const line = demo.world.lines[id]!;
  const end = line.samples[line.samples.length - 1]!.t + 20;
  let points = "";
  for (let t = 0; t <= end; t += 2) {
    const { lat, lon } = toLatLon(positionAt(line, t));
    points += `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><time>${new Date(START + t * 1000).toISOString()}</time></trkpt>\n`;
  }
  writeFileSync(
    `demo-data/${file}.gpx`,
    `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="slow-light-messenger demo data">\n  <trk>\n    <name>${file} (made-up demo data)</name>\n    <trkseg>\n${points}    </trkseg>\n  </trk>\n</gpx>\n`,
  );
  console.log(`demo-data/${file}.gpx`, Math.floor(end / 2) + 1, "points");
}
