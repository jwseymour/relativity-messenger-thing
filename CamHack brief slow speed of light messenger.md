# CamHack brief: slow speed of light messenger

Nov 28, 2026 · @Jack

## Purpose of this document

This brief gives Claude Code the full context on Jack's leading CamHack idea, so it can think about the project from scratch. It records facts and Jack's own views only. Nothing here is a decided design or architecture.

How to read it:

- **Jack's views** are his own decisions, preferences and doubts.
- **Not yet reviewed** (one section) lists ideas that came up in an earlier brainstorm but that Jack hasn't responded to. They are recorded for completeness and carry no weight.
- **Reference facts** are background physics and prior art, not design choices.

## Hackathon context

CamHack's theme is **"Out of sync"**. No idea has been committed to yet, and the decision doesn't need to be made for a while.

- The slow-speed-of-light messaging service is currently Jack's leading idea. He calls it "the most coherent idea" so far.
- A separate simulation/data-driven direction is being brainstormed in another thread.
- Team size and hackathon length: not yet recorded.
- Jack is a second-year (Part IB) Computer Science student at Cambridge.
- AI (Claude Code) is expected to do much of the implementation.

## Jack's original thinking and preferences

Jack's starting point was "reality out of sync": non-Euclidean spaces and visual illusions, which he has liked for a long time. He reads these as "you being out of sync with reality".

- **Setting:** he wants to set it in a Cambridge environment to make it funnier.
- **Format:** he weighed a video game or experience against a product or service. He saw a marketable product or service as less constrained.
- **Tone:** a fun, slightly unhinged idea and a more technical one both appeal. He sees advantages to the technical route.
- **Physics:** he likes rooting the idea in a physics concept, such as orbits, satellite communications or relativity.
- **Single-user value:** he would ideally like something one person can use and get value from, without needing other users.
- **History:** he considered a history/data direction and decided it didn't feel right.

## The idea

The idea is a messaging service where messages travel at a speed of light much slower than the real one, so each person's time drifts out of sync with everyone else's.

- **Jack's original framing:** messages carry timestamps governed by the speed of light and general relativity. A much slower speed of light makes the differences noticeable.
- **Jack's early doubt:** at first he wasn't sure it made sense. He then saw the wider principle, using the laws of physics as the reason things get out of sync, as worth keeping.
- **Setting:** users are placed on a map of Cambridge.
- **Complexity:** at first Jack worried it wouldn't have enough to it. He now says it doesn't need to stay simple. It should be interesting, and since AI will implement it, it can be complex.
- **Demo:** he wants a couple of cool ideas, results or things to show in the demo.

## Features and Jack's view on each

Jack has endorsed most of the features discussed. One is deferred and one he's unsure about. The views below are his responses from the brainstorm.

| Feature | What it is | Jack's view |
| --- | --- | --- |
| Visible wavefronts | Messages spread across the map as expanding rings and arrive when the ring reaches the recipient | Yes. He had already been imagining something similar |
| Different histories | Messages that cross in flight arrive in a different order for each person, so transcripts disagree | Yes. He sees this as inherent in the idea |
| Seen vs. true positions | You see others where they were when their light left them, not where they are now | Yes |
| Doppler effects | A sender moving away or towards you changes how messages arrive, e.g. typing replay speed and red/blue shift | Yes |
| Time dilation / twin paradox | Fast movement slows a user's own clock, so clocks disagree when people meet up again | Yes |
| Chasing / outrunning light | Moving away from an incoming message delays its arrival | Yes |
| Gravity wells | Heavy objects on the map delay messages that pass near them | Fun to add later, not needed at the start |
| Challenges / puzzles | Tasks that use the physics, e.g. coordinating a meet-up under delay | Could be a fun layer that shows understanding of the physics. Puzzles are an option |
| Causal ordering (Lamport / vector clocks) | Ordering messages by cause and effect, a distributed-systems idea | Unsure. He doesn't want an explicit link to his course, or to draw attention to one, but it could be incorporated |

## Demo, data and complexity

Jack's view is that the demo needs dummy data or recorded footage, plus a simulated mode.

- **Demo data:** dummy data, or videos of the team cycling around and using the app, "as well as other things".
- **Simulated version:** he wants a simulated mode for trying things out and doing puzzles.
- **Complexity:** it doesn't need to stay simple. It should be interesting, and AI will implement it.
- **Earlier tension:** he didn't want it so complicated that it couldn't be finished. His later message favours ambition.

## Not yet reviewed by Jack

These ideas came up in an earlier brainstorm, and Jack hasn't responded to them. They're listed for completeness only. Treat them as neither preferred nor rejected.

- Representing the world as users' paths through space and time, with each user's view derived from that.
- A space-time view: the map drawn flat with time on the vertical axis.
- An omniscient view showing everyone's true state.
- Rendering the map visually distorted by the viewer's velocity.
- A speed-of-light setting the user can change, including a room-scale value for live demos at the venue.
- Specific puzzle ideas: meeting at the same time, intercepting a message before someone leaves, outrunning a deadline message, reconstructing the true order from scrambled transcripts, and working out a sender's motion from Doppler.
- Recording GPS tracks of planned cycling routes before the event.
- Whether to make the physics fully Lorentz-correct or only include selected effects.

## Reference facts and prior art

These are background facts from general knowledge, not looked up for this brief. Treat the figures as approximate and verify them before relying on them.

- **Interplanetary delay:** one-way light time between Earth and Mars is roughly 3 to 22 minutes, depending on orbital positions.
- **Prior art:** *A Slower Speed of Light* (MIT Game Lab, 2012) is a first-person game in which the speed of light drops as you play, making relativistic visual effects visible.
- **Distributed systems:** Lamport's 1978 paper "Time, Clocks, and the Ordering of Events in a Distributed System" took inspiration from special relativity. Its happens-before relation corresponds to light-cone causality.
- **GPS:** without correction, satellite clocks drift by roughly 38 microseconds per day relative to the ground, from combined special and general relativistic effects.
- **Shapiro delay:** signals passing near a massive body take measurably longer than in flat space.
- **Time dilation:** γ = 1/√(1 − v²/c²). For example, with c = 5 m/s, moving at 4.5 m/s gives γ ≈ 2.3.

## Open questions

- Team size and hackathon length?
- Platform: web, mobile, or both?
- What value of the slow speed of light, and should it be fixed or adjustable?
- How physically accurate should the model be?
- Single-user value: Jack would ideally like something one person can get value from. How does that fit a messaging service, e.g. through the simulated mode or puzzles?
- How, if at all, should causal ordering feature?
- How should real movement (GPS), recorded data and simulated users relate to each other?
- What is the name of the project?
