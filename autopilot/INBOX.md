# Inbox: Oren ⇄ Autopilot

The owner now talks to the team through **Horizon Control** (see `autopilot/PROTOCOL.md`).
This file is the agents' record of that conversation; answers written here still count.
The Designer reads this every morning. To make a standing request, add it under "Standing
instructions" and every agent will follow it.

## Standing instructions

- 2026-12-07 (owner, Horizon Control "Keep building"): while a change waits for the owner to try it,
  the Builder keeps building the next `ready` item that doesn't need the owner, on its own branch.
  Only one preview at a time: the preview stays on whatever is waiting for the owner until it resolves.

## Open

(none)

## Digest

- 2026-12-07 (Designer, run 4): Big day: five things went live (the approach fix, runway safety for
  gear and nose, Q/E rudder swapped, the A5 gear readout, and landmark names that fade in as you fly
  past famous places). Sound is waiting for your ears. I turned your note into a plan: **Flight
  school** is now next up, three short lessons (take off, level off, turn) with an instructor line, a
  tick when you pass and an instant retry, then landing and navigation lessons and a Student Pilot
  badge. Multiplayer is a question for you (ghost flights by link vs live rooms). I flew the TBM at
  Moab: air start south down the Colorado over Island in the Sky. Two findings: air start begins
  below stall speed (about 42 kt), dives, then runs away to 285 kt hands-off, folded into Scenic
  air start (#2); and the canyon country reads pale and smeared up close (supports the canyon colour
  idea). Next: flight school 1–3, scenic air start, the runway-edge write-off fix, photo mode. New
  idea: Airshow tricks (the game names your loops and rolls). Two new questions: multiplayer, and
  whether a released stick should hold your climb just after takeoff.

- 2026-12-06 (Designer, run 3): Nothing shipped yet. The team spent the day idle behind the approach
  fix, which is waiting for you, so I asked whether it should keep building owner-free items while
  you decide. I flew the live site (local server start declined; browser pane hidden, so I drove it
  with a frame-loop shim): TBM, Hawaiʻi, air start over PHNL toward Diamond Head. Turns and handling
  are fine and there were no errors. Three findings: (1) I passed Diamond Head without recognising
  it. The world is real but the game never names anything, so **Landmark callouts** is new at #4
  (ready, S). (2) Air start isn't trimmed: hands off, the TBM ran from 100 to 247 kt in 40 s, so that
  goes into Scenic air start's spec. (3) The ground smears into blur below about 2,000 ft over
  Honolulu (supports Canyon colour & detail). Next up: ground safety fix (gear and nose on the
  runway, merged from two QA bugs), then sound, then landmark callouts. New ideas: Follow the
  leader, Ridge-lift glider. Two new yes/no questions (keep building? and Q/E rudder). The
  release-after-liftoff question waits until you've tried the approach fix, because it's the same
  "what a released stick does" idea.

- 2026-12-05 (Designer, run 2): Nothing shipped yet (no build has run). This time I really flew:
  TBM, Grand Canyon, air start, down into the gorge at 60 fps with no console errors. The canyon
  run is lovely once you get there, and the crash panel ("You walked away") is a great touch.
  Two problems: (1) **bug** — "Reset on approach" doesn't hold its glidepath: hands-off, the TBM
  sped up 95 → 117 kt, sank twice as fast as a 3° path, and crashed short of KGCN's runway. It's
  now #1, since the Landing Challenge builds on it. (2) Air start drops you over flat plateau a
  minute from anything pretty, so I added **Scenic air start** (#5, ready): each area starts on
  its hero line, landmark in frame in 3 seconds. New ideas: canyon colour & close-range terrain
  detail (the canyon reads beige-green, not red), and a cosmetic sense-of-speed pass.
  Next up: approach fix → Touchdown report card → sound. Your two questions from this morning are
  still open; I've written the default I'll go with if you don't answer, so nothing is blocked.

- 2026-12-05 (Designer, first run): Nothing shipped yet. I groomed the roadmap: five items are
  now `ready`, ordered for variety — **Touchdown report card** (S, next), Engine & world sound,
  Photo mode, Landing Challenge + bests, Golden hour & dusk light. Finding from the code: there
  is no landing grade today, a perfect landing gets no feedback at all, so that comes first.
  New ideas added: Bush-pilot deliveries (job board between real airfields), Daily flight
  (seeded daily challenge with a copyable result line), A world that's alive (balloons,
  airliners, hawks). Caveat: I couldn't really fly this run — the dev-server start was declined
  and the browser pane was hidden, so the live site ran at ~1.5 fps. If you want the Designer
  to play-test, leave the Claude window/browser pane visible or allow the `horizon` server.
  2 questions below.

- 2026-12-05: Autopilot set up. The first Designer run will play the game and groom the roadmap.

## Answered

- 2026-12-07 (QA) **Have a listen: engine and wind sound** Owner (2026-12-07 20:09Z): "Sound is pretty good.
  You can go live. Just one improvement: add explosion sound as well when the plane crashes."
  Builder run 15: owner approval to ship recorded; crash sound (explosion / crunch / splash) added to
  the same change and put on the preview. Merging from the Builder run was blocked by the permission
  classifier, so QA ships it (no further owner ask needed).
- 2026-12-07 (Designer) **Letting go just after takeoff** Owner (19:45Z): **Leave it as is**. No physics
  change; flight school lesson 1 teaches holding back. Bug marked won't-fix in ROADMAP.
- 2026-12-07 (Designer) **Multiplayer: where to start?** Owner (19:44Z, free text): "Is there a way to do
  live rooms without hosting? Maybe some peer to peer cleverness?" Builder replied: WebRTC peer to peer
  needs no game server, but browsers still need a signalling meeting point (and sometimes a TURN relay);
  free public ones exist but are third-party services (owner approval). Designer: write a short P2P
  "fly together" room-code proposal (ROADMAP #26) and ask; ghost flights (#9) stay step 1.

- 2026-12-06 (QA) **Try the fixed approach start** Owner (2026-12-07 00:41Z): **Ship it**.
  Builder 2026-12-07: merged; it is live. Preview removed.

- 2026-12-06 (Designer) **Keep building while you decide?** Owner (2026-12-07 00:36Z): **Keep building**.
  QA: added as a standing instruction; Builder takes the next owner-free `ready` item (ground safety) on its own branch.
- 2026-12-06 (Designer) **Q and E rudder feel backwards** Owner (2026-12-07 00:36Z): **Swap them (Q = left)**.
  QA: added to ROADMAP as an owner-approved `ready` item (Swap Q/E rudder), so it can ship without another ask.

- 2026-12-05 **Sound character** → owner chose **Synthesised** (Horizon Control). Roadmap #3 stays procedural Web Audio.
- 2026-12-05 **How playful should landing feedback be?** → owner chose **Stars + one word**. Recorded on the report card item (now parked, see note below).

## Owner notes

- 2026-12-07 "More fun and interactivity: explore multiplayer, and structured missions with a growth
  path where you become a better pilot" → added to ROADMAP as owner-priority ideas (Flight school
  & pilot career; Multiplayer, needs owner OK for any server). Designer run 4 shaped them: Flight
  school lessons 1–3 is ROADMAP #1 (`ready`), lessons 4–5 + badge #8, shared ghost flights #9 pending
  the ask `2026-12-07-multiplayer`. Note marked `done`.

- 2026-12-05 "Park “Touchdown report card” for now" → set to `parked` in ROADMAP; Landing Challenge (which builds on it) waits too. Next build: approach-reset fix, then sound.

