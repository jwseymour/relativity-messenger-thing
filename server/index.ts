import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import {
  DEFAULT_C,
  MAX_BETA,
  appendSample,
  emit,
  positionAt,
  toMetres,
  type Sample,
  type Vec,
  type ClientMessage,
  type PersonInfo,
  type ServerMessage,
  type World,
} from "../core";

const PORT = Number(process.env.PORT ?? 8787);
const STATIC_DIR = resolve(process.env.STATIC_DIR ?? "client/dist");
const COLORS = ["#f2c14e", "#5ad1a0", "#c58af9", "#ff8a7a", "#6ec6ff", "#f78fb3", "#b8e06a", "#ffa94d"];
const MAX_TEXT = 500;
/** How far in the past a client may stamp a message, in seconds. */
const MAX_LAG = 5;

/** Tracker fixes less accurate than this many metres are ignored. */
const WORST_TRACKER_ACCURACY = 100;
/** Longest gap between tracker posts that still sets the catch-up pace, in seconds. */
const LONGEST_GAP = 120;
const ROOM_NAME = /^[\w-]{1,40}$/;
const PERSON_ID = /^[\w-]{6,64}$/;

interface Room {
  epoch: number;
  world: World;
  people: Record<string, PersonInfo>;
  sockets: Map<WebSocket, string>;
  /** Room time of each tracked person's latest position post. */
  trackerPosts: Map<string, number>;
}

const rooms = new Map<string, Room>();

// Rooms are saved to disk so a restart in the middle of a demo doesn't wipe everyone's paths.
const DATA_FILE = resolve(process.env.DATA_FILE ?? "data/rooms.json");
/** Rooms older than this are not restored. */
const KEEP_FOR = 24 * 3600 * 1000;
let unsaved = false;

function loadRooms(): void {
  if (!existsSync(DATA_FILE)) return;
  try {
    const saved = JSON.parse(readFileSync(DATA_FILE, "utf8")) as Record<string, Pick<Room, "epoch" | "world" | "people">>;
    for (const [name, room] of Object.entries(saved)) {
      if (Date.now() - room.epoch > KEEP_FOR) continue;
      rooms.set(name, { ...room, sockets: new Map(), trackerPosts: new Map() });
    }
    console.log(`Restored ${rooms.size} room(s) from ${DATA_FILE}`);
  } catch (err) {
    console.warn(`Could not read ${DATA_FILE}; starting with no rooms.`, err);
  }
}

function saveRooms(): void {
  if (!unsaved) return;
  unsaved = false;
  const out: Record<string, unknown> = {};
  for (const [name, room] of rooms) out[name] = { epoch: room.epoch, world: room.world, people: room.people };
  try {
    mkdirSync(dirname(DATA_FILE), { recursive: true });
    // Write beside the file and rename, so a crash mid-write can't leave half a file.
    writeFileSync(`${DATA_FILE}.tmp`, JSON.stringify(out));
    renameSync(`${DATA_FILE}.tmp`, DATA_FILE);
  } catch (err) {
    console.warn(`Could not save rooms to ${DATA_FILE}`, err);
  }
}

loadRooms();
setInterval(saveRooms, 3000);

function roomTime(room: Room): number {
  return (Date.now() - room.epoch) / 1000;
}

function getRoom(name: string, c: number | undefined): Room {
  let room = rooms.get(name);
  if (!room) {
    const speed = typeof c === "number" && c >= 0.2 && c <= 300 ? c : DEFAULT_C;
    room = {
      epoch: Date.now(),
      world: { c: speed, lines: {}, events: [] },
      people: {},
      sockets: new Map(),
      trackerPosts: new Map(),
    };
    rooms.set(name, room);
  }
  return room;
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

function broadcast(room: Room, message: ServerMessage): void {
  // Everything that changes a room is broadcast, so this is also where saving is triggered.
  unsaved = true;
  const text = JSON.stringify(message);
  for (const socket of room.sockets.keys()) {
    if (socket.readyState === socket.OPEN) socket.send(text);
  }
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".map": "application/json",
};

function addPerson(room: Room, id: string, name: string): void {
  const person = {
    name: name.trim().slice(0, 24) || "Someone",
    color: room.people[id]?.color ?? COLORS[Object.keys(room.people).length % COLORS.length]!,
  };
  room.people[id] = person;
  broadcast(room, { type: "person", id, person });
}

/**
 * Move a tracked person towards a newly reported position. Tracker apps post
 * every few seconds at best, so rather than rewrite where the person has
 * already been seen, their dot sets off from where it is now and arrives
 * about one posting interval later. The past of a path never changes.
 */
function follow(room: Room, id: string, fix: Vec): void {
  const now = roomTime(room);
  const line = (room.world.lines[id] ??= { id, samples: [] });
  const previous = room.trackerPosts.get(id);
  room.trackerPosts.set(id, now);
  if (line.samples.length === 0) {
    const first = { t: now, ...fix };
    line.samples.push(first);
    broadcast(room, { type: "sample", id, sample: first });
    return;
  }
  const here = positionAt(line, now);
  while (line.samples.length > 0 && line.samples[line.samples.length - 1]!.t >= now) line.samples.pop();
  const added: Sample[] = [{ t: now, ...here }];
  const dist = Math.hypot(fix.x - here.x, fix.y - here.y);
  if (dist > 1) {
    const gap = Math.min(LONGEST_GAP, Math.max(1, now - (previous ?? now - 10)));
    const speed = Math.min(MAX_BETA * room.world.c, dist / gap);
    added.push({ t: now + dist / speed, ...fix });
  }
  line.samples.push(...added);
  broadcast(room, { type: "replan", id, samples: added });
}

/** Receives position posts from a background tracker app (OwnTracks in HTTP mode). */
function track(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const reply = (status: number, body = "[]") => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  };
  if (req.method !== "POST") return reply(405, '{"error":"POST only"}');
  const roomName = url.searchParams.get("room") ?? "";
  const id = url.searchParams.get("id") ?? "";
  if (!ROOM_NAME.test(roomName) || !PERSON_ID.test(id)) return reply(400, '{"error":"bad room or id"}');
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 16 * 1024) req.destroy();
  });
  req.on("end", () => {
    // The app also posts other things here (status, waypoints, empty bodies). Accept and ignore them.
    if (!body.trim()) return reply(200);
    let msg: { _type?: unknown; lat?: unknown; lon?: unknown; acc?: unknown; tid?: unknown };
    try {
      msg = JSON.parse(body);
    } catch {
      return reply(400, '{"error":"not JSON"}');
    }
    if (msg?._type !== "location") return reply(200);
    const { lat, lon, acc } = msg;
    if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      return reply(400, '{"error":"bad position"}');
    }
    if (typeof acc === "number" && acc > WORST_TRACKER_ACCURACY) return reply(200);
    const room = getRoom(roomName, undefined);
    if (!room.people[id]) {
      addPerson(room, id, url.searchParams.get("u") ?? (typeof msg.tid === "string" ? msg.tid : "Tracker"));
    }
    follow(room, id, toMetres(lat, lon));
    reply(200);
  });
}

// Serves the built client, so one process is enough when deployed.
const http = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/track") return track(req, res, url);
  const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0]!)).replace(/^(\.\.[/\\])+/, "");
  let file = join(STATIC_DIR, path);
  if (!file.startsWith(STATIC_DIR) || !existsSync(file) || statSync(file).isDirectory()) {
    file = join(STATIC_DIR, "index.html");
  }
  if (!existsSync(file)) {
    res.writeHead(404).end("Client not built. Run `npm run build`, or use `npm run dev`.");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});

const wss = new WebSocketServer({ server: http, path: "/ws", maxPayload: 16 * 1024 });

wss.on("connection", (socket) => {
  let room: Room | null = null;
  let id = "";

  socket.on("message", (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.type === "join") {
      if (room) return;
      if (typeof msg.room !== "string" || typeof msg.id !== "string" || typeof msg.name !== "string") return;
      if (!ROOM_NAME.test(msg.room) || !PERSON_ID.test(msg.id)) return;
      room = getRoom(msg.room, msg.c);
      id = msg.id;
      room.sockets.set(socket, id);
      // Someone already known to the room (say, from their tracker app) keeps their name.
      if (!room.people[id]) addPerson(room, id, msg.name);
      send(socket, {
        type: "welcome",
        epoch: room.epoch,
        now: roomTime(room),
        world: room.world,
        people: room.people,
      });
      return;
    }
    if (!room) return;
    if (msg.type === "ping") {
      send(socket, { type: "pong", sent: msg.sent, now: roomTime(room) });
    } else if (msg.type === "position") {
      if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
      const line = (room.world.lines[id] ??= { id, samples: [] });
      const stored = appendSample(line, { t: roomTime(room), x: msg.x, y: msg.y }, room.world.c);
      if (stored) broadcast(room, { type: "sample", id, sample: stored });
    } else if (msg.type === "message" || msg.type === "typing") {
      const line = room.world.lines[id];
      if (!line || typeof msg.text !== "string" || !Number.isFinite(msg.t)) return;
      const text = msg.type === "message" ? msg.text.trim().slice(0, MAX_TEXT) : msg.text.slice(0, MAX_TEXT);
      if (msg.type === "message" && !text) return;
      const now = roomTime(room);
      const t = Math.max(line.samples[0]!.t, Math.min(now, Math.max(now - MAX_LAG, msg.t)));
      const kind = msg.type === "message" ? "message" : "key";
      broadcast(room, { type: "event", event: emit(room.world, id, t, kind, text) });
    }
  });

  socket.on("close", () => room?.sockets.delete(socket));
});

http.listen(PORT, () => console.log(`Room server listening on http://localhost:${PORT}`));
