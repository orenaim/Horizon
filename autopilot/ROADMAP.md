# Roadmap

Ranked: top is next. Status is one of `ready` (spec'd, Builder may take it), `idea`
(needs the Designer to shape it), `in-progress`, `parked`, `done`. Size: S (≤1 run), M (~2 runs),
L (split it before building).

Seeded on 2026-12-05 from a read of the code: Horizon has no audio, no saved progress,
no time of day, and no goals beyond surviving the landing. Those are the biggest fun gaps.

Groomed 2026-12-05 (Designer). Correction to the seed: there is **no landing grade** today.
`world.onTouchdown` (src/main.js ~4576) only toasts "Hard landing"; a perfect landing gets
silence. So the first slice is to make every touchdown say how you did. The roadmap now
alternates feedback / senses / beauty / goals so no two similar items ship back to back.

Groomed 2026-12-05 (Designer, run 2, after a real fly-test at 60 fps: TBM, Grand Canyon, air
start, a canyon run and a hands-off "Reset on approach"). Changes: the approach-reset bug goes to
the top because it breaks a shipped feature and the Landing Challenge is built on it; new `ready`
item **Scenic air start**; new ideas **Canyon colour & close-range detail** and **Sense of speed**.

Groomed 2026-12-06 (Designer, run 3; flew the live site: TBM, Hawaiʻi, air start over PHNL toward
Diamond Head). The team has been stalled a full day behind one parked fix, so everything near the
top is now buildable without the owner: a small **ground safety** bug fix (gear + nose on the
runway) goes to #2, sound stays #3, and a new cheap discovery item **Landmark callouts** (#4)
answers today's biggest feeling: the world is real but the game never tells you where you are.
Air start is also untrimmed (folded into Scenic air start). New ideas: Follow the leader,
Ridge-lift glider. Runway-excursion bug is ranked in Bugs (M, after ground safety).

Groomed 2026-12-07 (Designer, run 4; flew the live site: TBM, Moab, air start south from KCNY
down the Colorado toward Dead Horse Point). Five things shipped in a day, all fixes and polish plus
landmark callouts; sound waits on the owner's ears. The owner's 2026-12-07 note asked for structured
missions with a growth path, and multiplayer. This groom turns that into concrete slices: **Flight
school, lessons 1–3** is now #1 (owner priority, no owner approval needed, built on what exists),
lessons 4–5 + pilot badge are #8, and multiplayer is put to the owner as a choice (shared ghost
flights with no server vs live rooms that need one). Also: the runway-edge write-off (QA, M) is
promoted to #3, since flight-school students will taxi and swerve; a crash sound follows sound;
new idea **Airshow tricks**. Shipped items moved out of this list (see SHIPPED.md).
Found today: air start spawns at 55 % of takeoff speed (TBM ≈ 42 kt, below the stall,
`world.start()` src/main.js ~3425), so every air start dives a few hundred feet to gain speed and
then keeps accelerating past 270 kt hands-off. Folded into Scenic air start.

## Up next

**Owner direction 2026-12-07 (Horizon Control note):** structured missions / a pilot growth path, and
multiplayer. Slices: #1 and #8 (flight school), #9 (shared ghosts, pending the owner's choice).

1. **Flight school: lessons 1–3 (takeoff, level off, turns)** — `in-progress` (PR 8, changes requested 2026-12-08 QA run 17: lesson 3 turn directions after an overshoot + roll-out cue timing) · M · goals · **owner priority 2026-12-07**
   Why fun: today a new player gets a runway and no idea what "good" looks like. Short lessons with
   one clear goal, an instructor line and a tick when you nail it are the first rung of the growth
   path the owner asked for, and the frame every later mission (landing, deliveries, challenges) plugs into.
   Build: setup gains a mode switch above 01 · Area: **Free flight · Flight school** (the eyebrow
   "Free flight · Clear skies" becomes the selected mode). Flight school shows a lesson list instead of
   area/departure/aircraft: each lesson is a fixed setup (area, airport/runway or air-start pose,
   aircraft = C172) + a goal checker that reads `world.state` every frame. During a lesson: a short
   instructor line top-centre (same light family as landmark callouts, `.impeccable.md`), a live goal
   readout ("Climb through 500 ft · 320 ft"), and on success a quiet pass card (lesson name, time,
   "Next lesson" / "Fly again" / "Free flight from here"). A crash shows the existing crash panel with
   "Try lesson again" as the first action. Progress (✓ per lesson, best time) in localStorage
   (`horizon.school.v1`, try/catch like sound). Lessons, all at Hawaiʻi PHNL in clear air:
   (1) **Takeoff**: runway start, "Full throttle, hold W gently past 55 kt and keep holding to 500 ft."
       Pass: 500 ft AGL without touching down again. (Instructor copy works around the released-stick
       trap until the owner decides on it.)
   (2) **Climb and level off**: air start trimmed at 1,500 ft. Pass: reach 3,000 ft, then hold
       3,000 ± 150 ft for 15 s (a ring on the altitude readout fills as you hold).
   (3) **Turns**: air start at 3,000 ft heading 080. Pass: turn left to 350 and roll out ±10°, then
       right to 170 ±10°, bank never over 45°, altitude ±300 ft.
   Lessons 2–3 need a trimmed air start: reuse the hidden-physics-steps trim from the approach fix
   (shared with Scenic air start #2; whichever is built first owns the helper).
   Done when: a first-time player can pick Flight school, pass lessons 1–3 in order with keyboard or
   touch, the ticks survive a reload, failing a goal or crashing offers an instant retry, Free flight
   is unchanged, and README Controls/Current scope mention Flight school. Not a flight-feel change.

2. **Scenic air start** — `ready` · S
   Why fun: "Air start" today drops you at ~8,500 ft over the departure airport, pointing at
   flat plateau; the canyon is a minute away. The first ten seconds should be the money shot.
   Each area's blurb already describes a hero line ("cross the rim… follow the gorge west").
   Build: one hand-picked air-start pose per area (position, altitude AGL, heading, speed) on its
   hero line: e.g. Grand Canyon just over the South Rim at Grandview Point heading north-west, low
   over the gorge; Hawaiʻi off Diamond Head heading along Waikīkī; Tahoe over Emerald Bay; Teton
   abeam the Grand Teton's east face; Rainier at the summit's shoulder; Moab over Dead Horse Point.
   Store them next to the area's `blurb`. "Air start" uses that pose (keep the airport-based air
   start reachable when a non-default departure airport is picked). Trimmed level at cruise. Seen 2026-12-06: today's air start is not trimmed either: TBM over PHNL at
   68 % throttle, hands off, ran 100 → 247 kt in 40 s while sinking ~300 ft/min. Hand over at a
   throttle that holds the start speed (iterate a few hidden physics steps, as the approach fix does).
   Seen 2026-12-07 (Moab): `world.start()` sets air-start speed to 55 % of takeoff speed (TBM ≈ 42 kt,
   below the stall), so it dives a few hundred feet, then ran to 278 kt hands-off at 64 % throttle.
   Start at a sensible cruise speed (e.g. ~1.6× takeoff) as well as trimmed. Share the trim helper
   with Flight school #1.
   Done when: picking any area + Air start puts the landmark in frame within the first 3 s, the
   aircraft is level and stable hands-off, terrain clearance ≥ 1,000 ft, and the setup preview /
   copy describe it accurately.

3. **Fix: rolling off the runway edge is a write-off** — `ready` · M · bug (QA 2026-12-06, run 4)
   Why: swerving off the pavement at taxi speed ends the flight (KGCN C172 at 35 kt "Heavy impact",
   KCNY TBM at 45 kt "Came down away from a runway" at 0 ft/min; A5 at KTVL steered off by a roll key).
   Flight-school students will do this constantly. Full analysis in Bugs (QA run 4 entry).
   Build: (a) a rolling aircraft follows terrain down any step at the pavement edge instead of going
   "airborne" and falling (src/main.js ~3820, `CONTACT_BAND`); (b) in `classifyImpact` (src/crash.js
   ~72), a level roll (sink < 200 ft/min, bank < 10°) onto rough ground below ~60 kt is not a write-off:
   the plane decelerates hard, a toast says "Ran off the runway", and the flight continues; above
   60 kt keep today's outcome. Ground contact rules only, not flight feel.
   Done when: the two QA repros (C172 KGCN 03 hold E at 33 kt; TBM KCNY 03 hold Q at 30 kt) roll onto
   the dirt, stop, and can taxi back; an F-35 overrun at 150+ kt is still written off; normal takeoffs
   and landings at three airports unchanged.

4. **Photo mode** — `ready` · S
   Why fun: the scenery is the star; let players capture and share it.
   Build: `O` (and a pause-menu button) freezes the sim and hides all UI; drag orbits around the
   aircraft, wheel dollies, `[`/`]` or a slider sets FOV (20–90°), a small light toolbar
   (Save · Hide aircraft · Exit) that itself hides when you press `H`. Save writes a PNG of the
   canvas at native resolution (`preserveDrawingBuffer` only during the capture, or render once
   to a target) named `horizon-<area>-<yyyymmdd-hhmm>.png`. `Esc`/`O` resumes exactly where you were.
   Done when: you can frame a shot of the aircraft over the Grand Canyon from below and save a
   clean PNG with no HUD; resuming continues the flight with no jolt; README Controls updated.

5. **Engine & world sound** — `done` (shipped 2026-12-07, QA run 16, with crash sound) · M
   Why fun: flight with no sound feels dead; sound is half of "cinematic".
   Owner chose synthesised sound (2026-12-05).
   Build: procedural Web Audio (no new deps, no downloads): one engine voice per class
   (piston: low pulsing harmonic stack tied to RPM; turboprop: whine + prop thrum; jet: filtered
   noise + high spool tone), wind noise (bandpassed noise) rising with airspeed, tyre chirp on
   touchdown, stall horn near the stall, gear/flap motor hum. Cockpit view = muffled/low-passed,
   chase = open. Audio context starts on the "Start flight" click. Pause mutes; a Sound on/off
   toggle in the pause menu, remembered in localStorage.
   Done when: all five aircraft sound distinct and react to throttle within ~0.3 s; no audio
   before the first gesture; no clicks/pops at loop points; framerate unchanged.
   Slice if needed: (a) engine + wind + mute toggle, (b) chirp, stall horn, gear/flap, cockpit muffle.
   Follow-up idea (QA 2026-12-07, S): a crash cuts the mix to silence; a short crunch/boom before
   the fade would sell the impact. Build after sound ships.

6. **Crash sound** — `done` (shipped 2026-12-07 inside the sound PR 6, QA run 16) · S · senses
   Why: today a crash cuts the mix to silence. A short procedural crunch (noise burst through a falling
   low-pass, plus a low thump; water: a splash) before the fade sells the impact and makes "You walked
   away" land. Build in `src/sound.js` next to the touchdown chirp, triggered where the crash panel opens.
   Done when: every crash kind makes one distinct sound before the existing fade; nothing on Rewind.
   Blocked until Engine & world sound is live.

7. **Golden hour & dusk light** — `ready` · M (slice 1 of "time of day")
   Why fun: sunset over Oʻahu or the Grand Canyon is the screenshot people share; pairs with photo mode.
   Build: setup gains a "Light" row: Morning · Midday · Golden hour · Dusk (default = the area's
   current hand-tuned time, which already exists per region as `time:`). Each preset sets sun
   elevation/azimuth, sun colour and intensity, sky gradient, haze colour/density, ocean glitter
   colour and hemisphere fill. Keep it to presets, not a live clock.
   Done when: all four presets look intentional in at least Hawaiʻi and Grand Canyon (screenshots
   in the PR), no shader errors, no framerate drop, the setup's preview reflects the choice.
   Next slice (idea): runway edge/approach lights and town lights for Dusk.

8. **Flight school: lessons 4–5 + pilot badge** — `idea` (shape after #1 ships) · M · goals
   (4) **Find your way**: air start over Pearl Harbor; fly to Diamond Head using the nav map; pass when
   its landmark callout fires (reuses Landmark callouts). (5) **Land it**: Reset on approach PHNL 08L;
   pass = a touchdown on the runway that isn't hard or written off. Completing 1–5 awards a **Student
   pilot** badge on the setup screen. Later rungs (not in this slice): Private pilot (crosswind,
   mountain fields), Commercial (TBM, night), each with 3–5 lessons; Landing Challenge, Bush-pilot
   deliveries and Emergency scenarios become the rank's checkrides. Ranks are badges and suggestions;
   default is that nothing in Free flight gets locked (locking aircraft would rework an existing feature,
   owner approval).

9. **Multiplayer, step 1: shared ghost flights** — `idea` · M · **waiting on the owner's choice** (ask `2026-12-07-multiplayer`)
   Why fun: flying with friends without any server. Record your flight (position/attitude at 5 Hz,
   ~6 KB per 5 min, quantised and compressed), "Share flight" copies a link whose `#` fragment holds it
   (never sent to any server); a friend opening it flies alongside your translucent ghost from the same
   start, with your name-free trail. Also the base for Ring races (#20) and Daily flight (#17).
   If the owner prefers live rooms: a small realtime relay (WebSocket or WebRTC with a signalling
   host) is an external service: needs the owner's OK and a separate proposal (cost, hosting, moderation).
   If the owner says "Not now", park it.

10. **Sense of speed** — `idea` · S
    Low and fast through a canyon should feel fast. Subtle FOV widening with speed, faint wingtip
    vapour in high-g pulls, a touch of camera buffet near the ground at high speed, and a canyon-
    wall "whoosh" once sound exists. All cosmetic, capped, and off in cockpit view if it's nauseating.

11. **Canyon colour & close-range detail** — `idea` · M
    Seen 2026-12-05: the Grand Canyon reads beige-green rather than banded red rock, and the
    ground goes smeary below ~1,000 ft AGL. A per-area colour grade on the terrain material
    (lift reds/ochres in canyon country) plus a tiling detail/noise texture that fades in near the
    camera. Scenery-only, no new downloads beyond a small detail texture. Pairs with Golden hour.

12. **Airshow tricks** — `idea` · M · mastery
   Why fun: the sim already flies loops and rolls, but nothing notices. Recognise a handful of
   manoeuvres from the attitude history (loop, aileron roll, barrel roll, Immelmann, split-S,
   knife-edge pass, low pass under 100 ft AGL) and flash the name with a small combo counter, scored
   higher when tight and clean. A "smoke on" key pairs with Smoke trail toggle. Different from
   everything else in the game: playful mastery for people who don't want to land.

13. **Follow the leader** — `idea` · M
   A friendly lead aircraft (same model family, a different livery) flies each area's hero line
   at a sensible speed; you form up on its wing and it calls landmarks over a text "radio" line.
   Teaches flying by imitation, shows off the best route, and makes the sky feel inhabited. Later:
   it lands first and you follow it down. Builds on Landmark callouts and Scenic air start.

14. **Touchdown report card** — `parked` · S · owner parked it 2026-12-05 (Horizon Control); do not build until un-parked. Tone when it returns: stars + one word (owner's answer).
   Why fun: every flight ends in a landing, and right now a great one is met with silence.
   This is the cheapest "I want to try that again" in the game.
   Build: extend the `impact` passed to `onTouchdown` (or read `world.state` at that moment) with
   sink rate (ft/min), distance from the runway centreline (m), distance past the threshold (ft),
   airspeed (KIAS) and bank. If the touchdown is on a runway, show a quiet card (same visual
   family as the crash panel, light, bottom-centre, auto-dismiss after ~6 s, non-blocking) with
   those four numbers and a one-word verdict + 1–3 stars:
   3★ "Greaser" (<200 fpm, <3 m off centre, in the touchdown zone 500–2,000 ft past threshold),
   2★ "Solid", 1★ "Firm" (anything else that isn't hard), and keep "Hard landing" for hard.
   Touchdowns off a runway (fields, water for the A5) show only sink rate and "Off-airport".
   Ignore bounces: only the first touchdown after ≥10 s airborne counts.
   Done when: landing any aircraft on any runway shows the card with correct numbers; thresholds
   live in one constant per aircraft class (light / turboprop / jet / A380 can be gentler);
   no card on the takeoff roll; README "Current scope" mentions graded landings accurately.

15. **Landing Challenge + personal bests** — `ready` · S (depends on the report card, #14; blocked while it is parked)
   Why fun: turns the report card into a goal you replay to beat.
   Build: a "Challenge" toggle next to Runway / Air start in setup. It reuses `resetOnApproach()`
   (3° glidepath, configured) but starts at 3 nm with a light crosswind offset of ±1–2° heading
   so it isn't trivially aligned. Score = the report card's numbers into 0–100 points + stars.
   Best score per runway+aircraft saved in localStorage; setup shows "Best ★★☆ 82" next to the
   runway; the report card shows "New best!" and a `Retry` button (and key `T`) that restarts the
   same approach instantly.
   Done when: a player can fly 3 attempts in a row in under 3 minutes with one key between them,
   and bests survive a reload.

16. **Bush-pilot deliveries** — `idea` · M
   Original goal loop across the 17 real airfields: setup offers a "Job board" of 3 deliveries
   ("Medical supplies, Tusayan → Marble Canyon, 41 nm") with a payout that rewards a smooth
   landing and penalises time over a par. Completing jobs fills a local logbook and unlocks the
   next job tier (bigger airframe, shorter strip, mountain field). Needs the report card and Landing Challenge first.

17. **Daily flight** — `idea` · S (after Landing Challenge)
   One seeded challenge per day (area, aircraft, runway, wind offset from the date), same for
   every player without any server. Result card gets a "Copy result" button producing a short
   text line, e.g. "Horizon 06 Dec · PHNL 08L · ★★★ 94". Nothing is uploaded.

18. **A world that's alive** — `idea` · M
   Discovery and scale: a few ambient actors per area on simple splines — airliners on approach
   to PHNL, hot-air balloons drifting at dawn over Moab, a seaplane on Lake Tahoe, ravens or
   hawks circling canyon rims, whale spouts off the north shore. Low-poly, self-built, culled by
   distance. Makes the empty sky feel like a place.

19. **Sightseeing tours with postcards** — `idea` · M
   Discovery checkpoints at real landmarks per area (e.g. Diamond Head, Nā Pali, Horseshoe Bend);
   fly near one to "collect" a postcard (rendered with photo mode's capture); collection saved
   locally and shown on the setup preview.

20. **Ring races with ghost** — `idea` · L
    Time-trial gates through canyons/valleys; replays your best run as a ghost plane. Split into
    gates+timer first, ghost second.

21. **Emergency scenarios** — `idea` · M
    Engine failure at altitude, glide to the nearest field; scored with the report card.

22. **Smoke trail toggle** — `idea` · S
    Coloured smoke for aerobatics; cheap and joyful. Good filler between M items.

23. **Flight log / pilot profile** — `idea` · S
    Hours flown, landings (with stars), airfields visited, per aircraft; saved locally.

24. **Weather: wind, gusts, low cloud** — `idea` · L · owner approval (physics feel)

25. **Ridge-lift glider** — `idea` · L · owner approval (new aircraft, flight feel)
   A sailplane towed to 3,000 ft AGL, then engine-less: wind blowing onto the Teton east face or
   the Rainier crest gives lift you can feel on a vario tone. Pure, quiet, very different from
   everything else in the game. Needs a wind model, so it comes after Weather.

26. **Multiplayer (owner asked to explore, 2026-12-07)** — `idea` · L · owner approval (external service)
   Owner 2026-12-07 asked: live rooms without hosting, via peer to peer? Designer: propose WebRTC P2P rooms
   (share a room code, no accounts) using a free public signalling/STUN service, note the TURN-relay caveat
   for strict networks, and ask the owner to approve that third-party service.
   Owner asked what multiplayer would look like. Any real multiplayer needs a server or relay,
   which is an external service and needs the owner's OK. Designer: write a short proposal
   (e.g. ghost replays shared by link with no server first; then a small realtime "fly together"
   room) and put the choice to the owner as an ask.

## Bugs

- 2026-12-07 (QA run 16, low, S, check by ear): the stall warning probably sounds on every takeoff.
  `sound.update()` warns when airborne below 1.08 x `AIRCRAFT.takeoff` (the rotation speed), so it
  plays from liftoff until the aircraft passes 59 kt (C172), 81 kt (TBM) or 162 kt (A380/F-35), and
  through any slow full-back-stick climb (C172 climbing at 56-58 kt with full W held). Couldn't hear
  it (the browser pane has no audio clock), so this is from the code. If it is annoying, warn below
  ~1.0 x takeoff speed only, or not within 5 s of liftoff.

- 2026-12-07 (QA, low): Grand Canyon landmarks **Grandview Point** and **Desert View Watchtower** lie outside
  the main canyon terrain mesh (only the far mesh covers them). If the height lookup there returns the
  wrong ground, their callouts may never fire. Check in-game; if silent, project them against the far mesh
  or drop them. S.

- 2026-12-07 (QA run 9) **A5 gear indicator always reads "Down" (rank high, S).** `done` (shipped 2026-12-07, QA run 11). The A5 model has no
  gear assemblies, so `updateGear()` (src/main.js ~3310) returns early and `gearPosition` stays 1:
  the HUD shows "Down" forever, while G in the air really toggles `state.gear`. Flown at PHNL and
  KCNY: G after liftoff, HUD still "Down", next touchdown = "Landed gear up", written off. A player
  has no way to tell. Fix: when a model has no gear geometry, still animate `gearPosition` toward the
  target (move the early return after the position update), so the HUD shows Transit/Up; optionally
  hide or skip the gear on the amphibian. Done when: A5 G in the air shows Transit then Up, G again
  shows Down, and a gear-down A5 landing is never "Landed gear up". Pre-existing on main, not new.
  Also seen (known): A5 at Moab (4,560 ft) with full back stick held from 52 kt hangs in ground effect
  at ~48 kt for 20 s; easing the stick lets it climb. The C172 settles back and is written off if the
  stick is released at ~60 ft after liftoff (the known released-stick bug), TBM same at PHNL.

- 2026-12-07 (QA run 8) **Released-stick crash is not just a short tap.** C172 at KPLU 17 (Mount
  Rainier): rotated at 56 kt and held **full** back stick for 8 s (climbing only ~550 ft/min at a
  steady 57 kt, reached ~54 ft AGL), then released: back on the runway within ~4 s, "Airframe written
  off" at 850 ft/min / 65 kt. A 3 s pull to ~9 ft did the same (850 ft/min). So a new player who lets
  go anywhere in the first ~50 ft loses the plane. Strengthens the case for the released-stick
  owner question (bug below, needs owner approval); Designer, please put it to the owner.
  Also (low): A380 at PHNL 08L needs a long pull to rotate: 4 s of full W from 156 → 192 kt did not
  lift the nose; it finally flew at ~294 kt after another ~1.5 s of W, then accelerated to 340 kt at
  ~500 ft with 47 % throttle. Takeoff feel, owner-approval territory; fold into the same question.
  No console errors; A380 climb, gear-up and gentle turns otherwise fine.


- 2026-12-06 (QA run 7) **More evidence for known bugs, and a low note.** (1) Runway-edge write-off:
  F-35 at KCNY 03 (Moab) with a 2 s rotation at ~190 kt settled back (released-stick issue) and kept
  rolling past the end of the pavement, written off at 405 kt, "Heavy impact at 7 m/s" at 100 ft/min
  (closing speed from the terrain slope at high ground speed). A5 at KTVL 18 (Tahoe): holding A (roll)
  on the ground at ~60 kt steers the nosewheel 36° off the runway in ~1.5 s, written off "Came down
  away from a runway" at 0 m/s, 63 kt. Players steering with the roll keys on the ground will meet
  this. (2) Low: the A5 at KTVL (6,267 ft) takes ~21 s to reach 60 kt and, with pulsed back stick,
  gains only ~120 ft in 25 s before speed decays to 53 kt. Probably density altitude by design; the
  Designer may want the A5 to feel less marginal there.

- 2026-12-06 (QA run 6) **More evidence for the parked approach fix, and a low note.** (1) F-35 at
  PHDH 08 (Dillingham), Reset on approach on main, hands off: 188 → 221 kt, ~1,800 ft/min (≈4.6°
  path), "Ditched off the airport" short of the runway. (2) Low: a TBM on the takeoff roll with the stick
  neutral never lifts off; it reaches ~200 kt and is written off past the runway end ("Came down away
  from a runway"). Same root as the release-after-liftoff question (neutral stick = level attitude);
  fold into that owner question rather than fixing separately.

- 2026-12-06 (QA run 5) **Low priority notes, not bugs.** (1) A380 at full throttle reaches ~400 KIAS a
  few hundred feet above the valley at KJAC with no cue at all (`maxSpeed` 550; the real one is limited
  to ~340). Fine for "approachable", but a gentle overspeed cue (wind roar or a HUD tint) would add
  feedback; fold into the sound / sense-of-speed items. (2) Air start at Mount Rainier faces 180 from
  KPLU, so the mountain is out of frame until you turn ~40° left: more support for **Scenic air start**.

- 2026-12-06 (QA run 4) [promoted to Up next #3, 2026-12-07] **Rolling off the side of a runway is almost always a write-off.**
  C172 at KGCN 03 (Grand Canyon): taxi at ~33 kt, hold E: the nosewheel turns 80° in 3.5 s, the
  plane leaves the pavement and drops ~16 ft (6,609 → 6,593 ft) onto the ground beside it:
  "Heavy impact at 7 m/s, 1,600 ft/min", written off at 35 kt. TBM at KCNY 03 (Moab): hold Q at
  ~30 kt, 95° turn in 4 s, rolls onto the dirt at 45 kt: "Came down away from a runway" at
  0 m/s / 0 ft/min, written off. Two causes: (1) the ground beside the KGCN runway is lower than
  the drawn pavement by more than `CONTACT_BAND` per frame, so a rolling aircraft goes "airborne"
  at the edge and falls (src/main.js ~3820); (2) `classifyImpact` (src/crash.js ~72) writes off any
  rough-surface contact above 45 kt even at zero sink, and it runs every frame while rolling.
  Also the nosewheel is very sharp at 30+ kt (a near-90° swerve from a 4 s tap), so it's easy to do.
  Suggested fix: a rolling aircraft follows terrain down any step (it's already on its wheels), and
  a level roll onto dirt below ~60 kt just slows the plane hard ("Ran off the runway") instead of
  ending the flight. Ground handling/crash rules, not flight feel. M, rank high: a first-minute trap
  for anyone taxiing or swerving on the takeoff roll. Related: the F-35 overrun note below.

- 2026-12-06 (QA run 4) **Q and E rudder are reversed.** Q yaws the nose right and E left, in the air
  and on the ground (C172 and TBM; HUD heading 039 → 058 holding Q in the air, 041 → 321 holding E
  on the ground; D/right roll correctly turns right). `rudder = (q ? 1 : 0) - (e ? 1 : 0)` and
  heading += rudder (src/main.js ~3527, ~3698), so +1 is a right turn. Every other left/right pair is
  left-hand key = left (A/D), and Q sits left of E, so players expect Q = left rudder. Fix is one sign
  (and check the rudder surface animation still matches). **Control mapping, so it needs owner
  approval** (Designer: a quick yes/no ask). S. Asked 2026-12-06 in Horizon Control (`2026-12-06-rudder-keys`). **Owner approved the swap 2026-12-07: now Up next #3.**

- 2026-12-06 (QA run 3) [promoted to Up next #2, ground safety] **Pushing the stick forward on the takeoff roll writes the plane off.**
  A5 at PHNL 08L and C172 at KJAC (Grand Teton): full throttle, then hold S (nose down) for 1.5 s at
  ~39 kt. The nose pitches through the runway: "You walked away. Nose-low arrival", impact 0 m/s,
  descent 0 ft/min. Cause (src/main.js ~3583): on the ground `pitchCommand = targetPitch * groundLimit`
  is allowed to go negative, and C172/TBM/A5 have no `groundPitch`, so the limit is `maxPitch` 0.32 rad
  (18°); `classifyImpact` (src/crash.js ~69) calls anything below -13° a nose-low arrival, and the
  "below 12 kt" leniency doesn't cover a takeoff roll. A380 (8°) and F-35 (11°) can't reach -13°, so
  they are safe. Players instinctively push forward to keep the nose down on the roll (and touch
  players drag the stick), so this is a first-minute trap. Fix: on the ground, floor the pitch command
  at 0 (the nosewheel is on the runway; nose-up rotation unchanged). Air handling unchanged, so this is
  a ground-contact fix, not a feel change. S, rank high, alongside the gear-on-ground fix (same area).

- 2026-12-05 (QA) `won't fix: owner chose "Leave it as is" 2026-12-07` **Letting go of the stick just after liftoff crashes the plane.** C172 at KGCN:
  rotated at 62 kt with W, climbed ~28 ft, released W, and 3 s later hit the runway at 850 ft/min,
  written off ("You walked away", heavy impact 4.3 m/s at 74 kt). At PHNL the same short tap gave a
  4 ft hop and "Hard landing". Cause (src/main.js ~3582): neutral stick commands a 0° pitch
  attitude, and at rotation speed the wing's trim lift is less than the weight, so a released stick
  near the ground is a dive. This is a first-minute trap for new players (and touch players who
  lift a thumb). **Fixing it changes flight feel, so it needs owner approval**: Designer, please ask
  the owner (e.g. "neutral stick holds the current climb/path below ~500 ft AGL" vs "leave it").
  QA run 10 (2026-12-07): still the #1 thing that ruins test flights. C172 KJAC: W held to liftoff at
  57 kt then released, back on the runway in ~3 s, written off. TBM PHNL: W for 7 s to ~95 ft, released
  (gear up), sank to the runway at 123 kt, written off. Designer: this deserves the owner ask soon.

- 2026-12-06 (QA) [promoted to Up next #2, ground safety] **Pressing G on the ground retracts the gear and writes the plane off.** F-35 at
  KPLU 17 (Mount Rainier): pressed G during the takeoff roll at ~180 kt, before liftoff. The gear
  went to "Transit", the jet settled onto its belly: "Landed gear up", written off. `toggleGear()`
  (src/main.js ~3144) has no on-ground check, and the touch Gear button shares it. A player who
  taps G a moment early (or a touch player brushing the button) loses the flight. Fix: ignore gear-up
  while any wheel is on the ground and toast "Gear stays down on the ground" (a squat switch, like the
  real thing). Gear-down is always allowed. Small, safe; does not change flight feel. S, rank high.
- 2026-12-06 (QA) **More evidence for Up next #1, on the live build:** C172 at KTVL 18 (Lake Tahoe,
  6,270 ft), Reset on approach, hands off: 69 kt crept to 78 kt and held ~420 ft/min, touched down
  short of the runway at 400 ft/min and was written off ("Came down away from a runway"). So the bug
  is not TBM-only: at high-elevation fields the C172 fails too. (The fix waiting for the owner held
  69 kt at this same runway.)
- 2026-12-06 (QA) **F-35 at KPLU (Mount Rainier's default departure) barely fits the runway.**
  Full throttle and full back stick from 145 kt: liftoff at ~194 kt near the far end of Thun Field.
  A late rotation runs off the end ("Came down away from a runway", 0 m/s impact, written off).
  Not a bug in the sim, but the default departure for a jet should be a long runway; Designer: consider
  defaulting jets/A380 to the area's longest runway (KTCM/KSEA-class field if baked), or a toast
  "Short runway: rotate by 150 kt". Also, on the ground with zero impact speed, running off the paved
  end into grass is a write-off; a design question whether a slow overrun should just stop the plane.
- Re-confirmed 2026-12-06 in the F-35 and C172: releasing the stick just after liftoff sinks the
  aircraft back onto the runway (the bug below). Still needs the owner's call on flight feel.

- 2026-12-05 "Reset on approach" doesn't hold the glidepath (TBM, KGCN 03): promoted to Up next #1.
- Watch: Free-flight air start is fine but uninspiring (flat plateau ahead): see Scenic air start.

## Done

- (see SHIPPED.md)
