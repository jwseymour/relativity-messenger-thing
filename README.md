# Slow light messenger

A messenger where light travels at 20 mph. Built at CamHack 2026 for the theme "Out of sync".

Every message spreads across Cambridge as a slow ring. By the time it reaches you the sender has moved on, your clocks have drifted apart, and nobody agrees on what order things happened in. All of it follows from one rule: nothing, including information, travels faster than 20 mph.

![Landing page with three ways in](docs/screenshots/01-landing.jpg)

## Contents

- [Quick start](#quick-start)
- [A tour in screenshots](#a-tour-in-screenshots)
- [The three modes](#the-three-modes)
- [Giving a demo](#giving-a-demo)
- [Getting phones connected](#getting-phones-connected)
- [How it works](#how-it-works)
- [Project layout](#project-layout)
- [What is and isn't tested](#what-is-and-isnt-tested)
- [Ideas not built yet](#ideas-not-built-yet)

## Quick start

You need Node 20 (developed on 20.11).

```
npm install
npm run dev        # the app, at http://localhost:5173
npm run server     # the room server, on port 8787 (only needed for live rooms)
```

Open http://localhost:5173 and choose **Watch the story**. The story and the solo mode run entirely in the browser; only live rooms need the room server.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server for the app, with live reload. Forwards `/ws` to the room server. |
| `npm run server` | The room server on port 8787. Also serves the built app from `client/dist` if it exists. |
| `npm run start` | Builds the app, then runs the room server serving it. One process, one port. |
| `npm test` | Runs the tests (physics core and the demo story). |
| `npm run typecheck` | Type-checks everything. |
| `npm run demo-data` | Regenerates the made-up GPX rides in `demo-data/`. |

Links can open straight into a mode, which is handy for demos and screenshots:

- `/?demo` opens the story. `/?demo=305` opens it 305 seconds in, and `/?demo=305&pause` holds it there.
- `/?solo` opens the solo mode.
- `/?room=NAME&mode=seat` opens the join form for a room in audience mode. The Invite button in a room produces this link as a QR code.

## A tour in screenshots

These are all from the scripted story, which is made-up data: five people (Ada, Ben, Cat, Dev and Eve) with invented routes and messages.

**Messages are rings.** Ada (centre) and Dev (west) each invite everyone to lunch, two seconds apart. Ben has just set off on his bike and Cat is riding east. This is the rest-frame view: everyone where they really are right now. Dashed dots show where the person we are following (Ada) currently sees them.

![Rings spreading from four people on a map of Cambridge](docs/screenshots/02-rings.jpg)

**Each person only has the light that has reached them.** The same story from Eve's position. She has heard Dev but not Ada. Everyone appears where they were when their light left: Cat is shown where she was 247 seconds ago.

![Eve's view, with everyone labelled by how old their light is](docs/screenshots/03-one-persons-view.jpg)

**People disagree about the order of events.** Eve heard Dev's invitation first; Ben heard Ada's first. The comparison outlines the messages that sit in a different place in each history. Neither is wrong.

![Two transcripts side by side with the out-of-place messages outlined](docs/screenshots/04-compare-histories.jpg)

**You can delay a message but not escape it.** Cat rides east at 18 mph while Dev's essay reminder (one of the large purple rings) chases her at 20. Note the two clocks at the top left: Cat's own clock is already more than two minutes behind Cambridge's.

![Cat ahead of a ring that is slowly catching her](docs/screenshots/05-outrunning.jpg)

**The same story in space-time.** The ground is flat and time runs upwards. Upright lines are people standing still; leaning lines are Ben and Cat moving. Each thin line is a message travelling from sender to receiver, always at 45°.

![Space-time diagram with five paths and message rays between them](docs/screenshots/06-space-time.jpg)

**Motion is seen sped up or slowed down.** Ada only sees Ben turn round three minutes after he did. His whole ride home then reaches her in half a minute. The blue halo on Ben marks a clock seen running fast; Cat's red halo marks one seen running slow.

![Ada's view with a blue halo on Ben and a red halo on Cat](docs/screenshots/07-blue-shift.jpg)

**Moving clocks run slow.** Ben is back beside Ada. The panel compares their clocks: his is 3 minutes 19 seconds behind. Ben is still typing his reply.

![Side by side readout showing Ben's clock 3 min 19 s behind Ada's](docs/screenshots/08-twin-paradox.jpg)

**Solo mode.** You cycle around a simulated Cambridge with three residents. The white ring is your own message spreading. The panel has travel speeds, time controls and two challenges.

![Solo mode with the control panel, a message ring and two residents](docs/screenshots/09-solo.jpg)

## The three modes

### Watch the story

A guided tour of a scripted ten-minute story. It plays in about two and a half minutes at the default 4× speed. Each of its nine chapters chooses whose eyes to look through, which view to show and which side tab to open. The timeline is clickable, and Previous and Next jump between chapters. Changing anything by hand (whose eyes, the view, the tab) drops into free roam, with a **Resume tour** button to go back. You can also send messages as whichever person you are following.

### Explore on your own

A one-player Cambridge with three scripted residents: a Porter who paces King's Parade, a Supervisor at the Computer Lab and a Cyclist riding back and forth across town. They send the odd message and reply to yours, typing their replies out so you can watch the typing arrive.

- Click the map to travel there at the chosen speed.
- Time is your own clock, so when you move fast the rest of Cambridge visibly runs ahead of you.
- **Gelato run**: carry a gelato about 1.9 km to the Computer Lab before it melts, which takes 4 minutes on your clock. At cycling speed it melts; at sprint speed your clock slows enough for it to survive.
- **Catch the cyclist**: get within 25 m of someone you can only ever see in the past.
- **Add a recorded ride** loads a GPX file as another person. Two made-up ones are in `demo-data/`.

### Join a live room

Real people in a shared room, which needs the room server. Each person picks how they are placed:

| Option | How it places you | Good for |
| --- | --- | --- |
| Tap the map | Your dot travels to wherever you tap. No location needed. | Trying it on laptops |
| Follow my phone | The phone's location, while the page is open and the screen is on | A planned ride with the phone on the handlebars |
| Tracker app | The OwnTracks app posts your location in the background | All-day tracking with the screen off |
| In the audience | You pick your seat row and stay put | A live demo in a lecture room |

Audience rooms use a speed of light of 3 mph and show a plan of the room, not a street map. Phones flash, chime and buzz when a message reaches them.

### The views, in every mode

- **You see** (or "Ada sees"): only light that has arrived. People are drawn where they were, labelled with how old that light is, with a red or blue halo if their clock is seen running slow or fast.
- **Rest frame**: everything as it is right now, including rings that haven't reached you. This is the view for a projector.
- **Space-time**: the rest frame with time as the vertical axis. Drag to turn it.

The side panel shows a transcript in arrival order, or two people's transcripts side by side. A message is marked "Crossed in flight" when neither sender had seen the other's message at the time of sending.

## Giving a demo

1. Open **Watch the story** on the projector and let it play, or step through with Next. It covers disagreeing histories, outrunning a message, the space-time view and the twin paradox.
2. Open a live room in audience mode and press **Invite**. People scan the QR code and pick their row. This needs a public address; see the next section.
3. Switch the projector to **Rest frame** and send a message. The ring sweeps the room and phones flash row by row.
4. If there is time, play the **Gelato run** in solo mode.

## Getting phones connected

Phones need to reach the room server over HTTPS (browsers only share location with secure pages). `npm run start` serves everything from port 8787, so that one port is all that needs exposing.

- **Quickest:** a tunnel from your laptop, for example `ssh -R 80:localhost:8787 nokey@localhost.run`, which prints a public address. It needs nothing installed, but in testing it dropped after a while and gave a new address each time. A Cloudflare quick tunnel should be sturdier (normally `cloudflared tunnel --url http://localhost:8787`), though that hasn't been tried with this project.
- **Lasting:** deploy to any host that runs a long-lived Node process (Render, Fly, Railway and the like) with `npm run start` as the start command. The server keeps rooms in memory in a single process, so it is not suited to serverless hosting without first moving rooms into a shared store.

Settings, as environment variables: `PORT` (default 8787), `STATIC_DIR` (default `client/dist`) and `DATA_FILE` (default `data/rooms.json`).

### Background tracking with OwnTracks

Web pages cannot read location with the screen locked. For tracking with the phone in a pocket:

1. Join a room with **Tracker app** selected. The waiting screen shows a personal address ending in `/track?room=…&id=…`.
2. In the OwnTracks app, set the connection mode to HTTP, paste that address as the URL, and set monitoring to Move.
3. Your dot appears after the app's first report. The web page is then only needed for reading and sending messages.

The app reports every few seconds at best, so a tracked person's dot runs one report behind them: it travels to each reported position at their real average speed. This keeps everyone's past fixed, which the physics depends on. Anyone who has a person's tracker address can set their position in that room, so treat it like a password.

## How it works

### The model

- A **person** is a path through space and time: a list of timed positions, straight between samples.
- An **event** is something emitted from a path that spreads outwards at c. Chat messages are events, and so is every keystroke.
- An event **arrives** at a person when its ring crosses their path.
- `observe(world, person, t)` returns everything that has reached that person by time t: the events in arrival order, where and when they currently see each other person, and how fast they see that person's clock running. It never returns anything else.

Every effect in the app is read off that one function:

| Effect | How it falls out |
| --- | --- |
| Late arrival, rings | Arrival time is when the ring reaches the path |
| Seeing people in the past | The point on their path whose light is arriving now |
| Different orders for different people | Each person sorts by their own arrival times |
| Typing sped up or slowed down | Keystrokes are separate events, so their spacing on arrival changes with motion |
| Moving clocks run slow | A person's own clock advances by √(1 − v²/c²) per second of map time |
| Outrunning a message | The ring closes on a fleeing path at c − v |
| "Crossed in flight" | Each message records what its sender had already received |

Paths are held just below c (99%), so each ring crosses each path exactly once. A position reading that would need a higher speed is held back and the dot catches up later.

Everything is worked out in Cambridge's rest frame. That is exact special relativity for everything a person can observe; a change of frame would only be needed to draw the map as distorted by the viewer's speed, which isn't done. Only time dilation, the speed limit and the exact Doppler factor are relativity proper: rings, late arrival and disagreeing orders would also happen with sound.

### Live rooms

The server owns each room's world. Clients send raw positions and messages; the server stamps positions with the time, enforces the speed limit and broadcasts the result. It sends every client the whole room, and each client runs `observe` to hide what hasn't reached its user yet, so clients are trusted. Everyone views the room 1.2 seconds late, so positions between readings can be drawn smoothly. Rooms are saved to `data/rooms.json` a few seconds after any change and restored on start.

### Time in each mode

- **Solo:** real time drives your own clock, so map time advances faster while you move. This is the mode where time dilation is felt, not just displayed.
- **Story:** plays in map time at the chosen speed.
- **Live rooms:** map time is real time. Each person's slowed clock is shown and stamped on their messages, but a shared live room cannot make reality run at different rates for different people.

## Project layout

```
core/               Physics. No dependencies, used by both client and server.
  worldline.ts        Paths: position, velocity, own clock, the speed limit
  lightcone.ts        When a ring reaches a path; where one person sees another
  observe.ts          observe(): everything one person can know at one moment
  events.ts           Emitting an event from a path
  causal.ts           Which messages could have influenced which ("crossed in flight")
  gpx.ts              Reading GPX tracks into paths
  geo.ts              Latitude and longitude to map metres
  protocol.ts         Message types between client and room server
  core.test.ts        Tests, including the twin, Doppler, outrun and gelato numbers
client/src/         The web app (React, MapLibre, canvas)
  App.tsx             Landing page and join form
  Demo.tsx, story.ts  The guided tour, and the scripted story it plays
  Solo.tsx, sim.ts    Solo mode, and its simulation and scripted residents
  puzzles.ts          The solo challenges
  Live.tsx, session.ts  Live rooms, and the connection to the room server
  scene.ts            What all three modes present to the views
  draw.ts             Draws a scene (rings, people, trails, labels) onto a canvas
  MapView.tsx         A scene over a street map
  PlanView.tsx        A scene on a bare room plan (audience mode)
  SpaceTime.tsx       The space-time diagram
  Chat.tsx, Compare.tsx, Side.tsx   Transcripts and the side panel
  ui.tsx, useTicker.ts              Shared controls and the frame loop
server/index.ts     Room server: WebSocket rooms, the tracker endpoint, saving rooms
demo-data/          Two made-up GPX rides
scripts/            Generates the GPX rides from the story
docs/screenshots/   The images in this file
```

To change the story, edit `SCRIPT` and `CHAPTERS` in `client/src/story.ts`. Lines can be sent at a fixed time or a set delay after their sender receives another line. `client/src/story.test.ts` checks the beats the tour relies on, so run `npm test` afterwards. To add a solo resident, add to `characters` and `lines` in `createSim` in `client/src/sim.ts`. To add a challenge, add an entry to `PUZZLES` in `client/src/puzzles.ts`.

## What is and isn't tested

Tested:

- The physics core and the story have automated tests (`npm test`, 20 tests).
- The story, solo mode, live rooms between two browser tabs and audience mode were all exercised by hand in a desktop browser.
- The tracker endpoint was exercised with scripted posts in the OwnTracks format.

Not yet tested:

- Anything on a real phone: phone location, the OwnTracks app itself, QR joining, and the flash and chime on arrival.
- The phone-sized layout, which has only been seen at desktop width.
- Loading a GPX file through the browser (the parser itself is tested).
- Rooms with more than a handful of people.

Other limits:

- Map tiles come from OpenFreeMap and need an internet connection.
- Place coordinates are approximate, and all routes and messages in the story are invented.
- There are no accounts. A room name is all that is needed to join a room.

## Ideas not built yet

- Residents driven by a language model, each given only what has reached them.
- Gravity wells: heavy landmarks that slow nearby light and clocks.
- A map drawn as distorted by the viewer's speed.
- More challenges, such as meeting someone at an agreed time under delay.
- A native app for background location without OwnTracks.

## AI use

Built with Claude Code during the event, which wrote most of the code under direction.
