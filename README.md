# Slow light messenger

A messenger where light travels at 20 mph. Built at CamHack 2026 for the theme "Out of sync".

Every message spreads across Cambridge as a slow ring. By the time it reaches you the sender has moved on, your clocks have drifted apart, and nobody agrees on what order things happened in. All of it follows from one rule: nothing, including information, travels faster than 20 mph.

## Run it

```
npm install
npm run dev        # the app, at http://localhost:5173
npm run server     # the room server (only needed for live rooms), on port 8787
```

`npm run start` builds the app and serves it from the room server on port 8787, which is the single thing to put behind a public HTTPS address so that phones can join. `npm test` runs the tests.

## Three ways in

- **Watch the story.** A guided tour of a scripted ten-minute story with five people. It plays in about two and a half minutes at the default speed. Start here when showing it to someone.
- **Explore on your own.** A simulated Cambridge with three residents. Click the map to travel, send messages, and try the challenges. Time is your own clock, so the world speeds up when you move.
- **Join a live room.** Real people in a shared room. Each person chooses how they are placed:
  - *Tap the map*: no location needed.
  - *Follow my phone*: phone location, while the page is open and the screen is on.
  - *Tracker app*: the OwnTracks app posts your location in the background (see below).
  - *In the audience*: you pick your seat row. Light crosses the room at walking pace and phones flash as a message reaches them.

Every mode has the same three views: what one person sees, the rest frame (everything as it is now), and a space-time diagram. The side panel shows a transcript, or two people's transcripts side by side with the disagreements outlined.

## A five-minute demo

1. Open **Watch the story** on the projector and let it play. The tour covers disagreeing histories, outrunning a message, the space-time view and the twin paradox.
2. Open a live room in audience mode, press **Invite**, and have people scan the QR code and pick their row.
3. Switch the projector to **Rest frame** and send a message. The ring sweeps the room and phones flash row by row.
4. If there is time, play the **Gelato run** challenge in the solo mode: at cycling speed the gelato melts, at sprint speed it survives.

## What you are looking at

| Effect | Where to see it |
| --- | --- |
| Messages arrive late, as rings | Any view; rings are drawn on the map |
| People appear where they were | "You see" view; dashed dots in the rest frame |
| Different people get different orders | Compare histories; "Crossed in flight" on messages |
| Typing arrives slowed or sped up, tinted red or blue | Someone typing while moving away or towards you |
| Moving clocks run slow | Clock in the panel; "Side by side" readout when two people meet |
| You can delay a message but not escape it | Cat in the story; move away from a ring in solo mode |

## How it works

- `core/` is the physics. A person is a path through space and time. A message, or a single keystroke, is an event on a path that spreads outwards at c. `observe(world, person, t)` returns exactly what has reached that person by time t, and every effect above is derived from it. Paths are held just below c so each ring crosses each path exactly once. All of this is worked out in Cambridge's rest frame, which is exact special relativity for everything a person can observe.
- `client/` is the web app (React, MapLibre, canvas). The solo simulation, the scripted story and live rooms all present the same `Scene` to the same views.
- `server/` is the room server. It keeps each room's world, relays positions and messages over WebSocket, enforces the speed limit, and saves rooms to `data/rooms.json` so a restart doesn't lose them.

Only time dilation, the speed limit and the exact Doppler factor are relativity proper. Rings, late arrival and disagreeing orders would also happen with sound.

## Background tracking with OwnTracks

Web pages cannot read location with the screen locked. For all-day tracking, join a room with **Tracker app**, copy the address it shows, and in OwnTracks set the connection mode to HTTP with that address as the URL and monitoring set to Move. The server needs a public HTTPS address for this.

Reports arrive every few seconds at best, so a tracked person's dot runs one report behind them: it travels to each reported position at their real average speed. This keeps everyone's past fixed, which the physics depends on. Anyone who has a person's tracker address can set their position in that room.

## Limits

- Map tiles come from OpenFreeMap and need an internet connection.
- The demo story's place coordinates and the GPX files in `demo-data/` are made up.
- Clients are trusted: the server sends everyone the whole room and each client hides what hasn't reached it yet.

## AI use

Built with Claude Code during the event, which wrote most of the code under direction.
