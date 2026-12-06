# Inbox: Oren ⇄ Autopilot

The owner now talks to the team through **Horizon Control** (see `autopilot/PROTOCOL.md`).
This file is the agents' record of that conversation; answers written here still count.
The Designer reads this every morning. To make a standing request, add it under "Standing
instructions" and every agent will follow it.

## Standing instructions

- (none yet)

## Open

1. **Sound character (for roadmap #2).** I plan fully procedural Web Audio: zero download, but
   engines will sound "synthesised-realistic" rather than recorded. The alternative is a few
   CC0 recorded loops (~2–4 MB total) that sound more real but are harder to make react smoothly.
   Procedural OK, or do you want recorded samples?
   Default if unanswered: procedural (zero download), and I'll revisit if it sounds thin.
   Answer:

2. **How playful should landing feedback be?** The report card (roadmap #1) gives 1–3 stars
   and a one-word verdict ("Greaser", "Solid", "Firm"). Is that the right tone, or do you want
   it drier (numbers only, like a flight data readout) or more playful (bigger moment, a sound,
   a "New best!" flourish)?
   Default if unanswered: stars + one word now; "New best!" arrives with the Landing Challenge.
   Answer:

## Digest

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

