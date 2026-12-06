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

## Up next

1. **Fix: "Reset on approach" doesn't hold the glidepath** — `in-progress` (QA passed 2026-12-06, awaiting owner's try-this) · S · bug
   Why: a shipped feature that should hand you an easy, stable final instead dives you into the
   ground short of the runway. The Landing Challenge (below) is built on it, so fix it first.
   Seen 2026-12-05, TBM at KGCN runway 03, hands off the controls: started at 95 KIAS / 7,338 ft,
   throttle set to 16 %. Speed crept up every second (95 → 117 kt) and it sank ~1,100 ft/min instead
   of the ~500 ft/min a 3° path needs, so it touched down ~45 s into a 90 s final, short of the
   runway ("Came down away from a runway"). (I chopped the throttle at the very end, too late to matter.)
   QA 2026-12-05 (live site, hands-off): it is **aircraft-specific, not terrain or altitude**. C172 at
   PHNL 08L held 78 kt and ~400 ft/min to the runway, perfect. TBM at PHNL 08L (sea level, flat final)
   failed exactly as at KGCN: 94 → 118 kt, ~1,250 ft/min early, written off short at 800 ft/min.
   So check the TBM's (and the other types') trim terms first; the terrain re-trim is secondary.
   Build: in `resetOnApproach()` (src/main.js ~3426) the computed pitch/throttle don't balance the
   aircraft in the sim's actual flight model. Check each aircraft hands-off: either correct the trim
   math (alpha from the same lift/drag terms `step()` uses, incl. flap lift) or run the sim a few
   hidden physics steps and iterate pitch/throttle until gamma and speed are steady before handing
   over. Also re-trim if the path was steepened for terrain.
   Done when: for all five aircraft at KGCN 03, PHNL 08L and one more area, a hands-off approach
   holds speed within ±5 kt and stays within ±1° of the path until 100 ft above the runway, and
   touches down on the runway; no physics-feel changes outside this reset (this is set-up, not feel).

2. **Touchdown report card** — `parked` · S · owner parked it 2026-12-05 (Horizon Control); do not build until un-parked. Tone when it returns: stars + one word (owner's answer).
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

3. **Engine & world sound** — `ready` · M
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

4. **Photo mode** — `ready` · S
   Why fun: the scenery is the star; let players capture and share it.
   Build: `O` (and a pause-menu button) freezes the sim and hides all UI; drag orbits around the
   aircraft, wheel dollies, `[`/`]` or a slider sets FOV (20–90°), a small light toolbar
   (Save · Hide aircraft · Exit) that itself hides when you press `H`. Save writes a PNG of the
   canvas at native resolution (`preserveDrawingBuffer` only during the capture, or render once
   to a target) named `horizon-<area>-<yyyymmdd-hhmm>.png`. `Esc`/`O` resumes exactly where you were.
   Done when: you can frame a shot of the aircraft over the Grand Canyon from below and save a
   clean PNG with no HUD; resuming continues the flight with no jolt; README Controls updated.

5. **Scenic air start** — `ready` · S
   Why fun: "Air start" today drops you at ~8,500 ft over the departure airport, pointing at
   flat plateau; the canyon is a minute away. The first ten seconds should be the money shot.
   Each area's blurb already describes a hero line ("cross the rim… follow the gorge west").
   Build: one hand-picked air-start pose per area (position, altitude AGL, heading, speed) on its
   hero line: e.g. Grand Canyon just over the South Rim at Grandview Point heading north-west, low
   over the gorge; Hawaiʻi off Diamond Head heading along Waikīkī; Tahoe over Emerald Bay; Teton
   abeam the Grand Teton's east face; Rainier at the summit's shoulder; Moab over Dead Horse Point.
   Store them next to the area's `blurb`. "Air start" uses that pose (keep the airport-based air
   start reachable when a non-default departure airport is picked). Trimmed level at cruise.
   Done when: picking any area + Air start puts the landmark in frame within the first 3 s, the
   aircraft is level and stable hands-off, terrain clearance ≥ 1,000 ft, and the setup preview /
   copy describe it accurately.

6. **Landing Challenge + personal bests** — `ready` · S (depends on 1 and 2; blocked while #2 is parked)
   Why fun: turns the report card into a goal you replay to beat.
   Build: a "Challenge" toggle next to Runway / Air start in setup. It reuses `resetOnApproach()`
   (3° glidepath, configured) but starts at 3 nm with a light crosswind offset of ±1–2° heading
   so it isn't trivially aligned. Score = the report card's numbers into 0–100 points + stars.
   Best score per runway+aircraft saved in localStorage; setup shows "Best ★★☆ 82" next to the
   runway; the report card shows "New best!" and a `Retry` button (and key `T`) that restarts the
   same approach instantly.
   Done when: a player can fly 3 attempts in a row in under 3 minutes with one key between them,
   and bests survive a reload.

7. **Golden hour & dusk light** — `ready` · M (slice 1 of "time of day")
   Why fun: sunset over Oʻahu or the Grand Canyon is the screenshot people share; pairs with photo mode.
   Build: setup gains a "Light" row: Morning · Midday · Golden hour · Dusk (default = the area's
   current hand-tuned time, which already exists per region as `time:`). Each preset sets sun
   elevation/azimuth, sun colour and intensity, sky gradient, haze colour/density, ocean glitter
   colour and hemisphere fill. Keep it to presets, not a live clock.
   Done when: all four presets look intentional in at least Hawaiʻi and Grand Canyon (screenshots
   in the PR), no shader errors, no framerate drop, the setup's preview reflects the choice.
   Next slice (idea): runway edge/approach lights and town lights for Dusk.

8. **Bush-pilot deliveries** — `idea` · M
   Original goal loop across the 17 real airfields: setup offers a "Job board" of 3 deliveries
   ("Medical supplies, Tusayan → Marble Canyon, 41 nm") with a payout that rewards a smooth
   landing and penalises time over a par. Completing jobs fills a local logbook and unlocks the
   next job tier (bigger airframe, shorter strip, mountain field). Needs the report card and Landing Challenge first.

9. **Daily flight** — `idea` · S (after Landing Challenge)
   One seeded challenge per day (area, aircraft, runway, wind offset from the date), same for
   every player without any server. Result card gets a "Copy result" button producing a short
   text line, e.g. "Horizon 06 Dec · PHNL 08L · ★★★ 94". Nothing is uploaded.

10. **A world that's alive** — `idea` · M
   Discovery and scale: a few ambient actors per area on simple splines — airliners on approach
   to PHNL, hot-air balloons drifting at dawn over Moab, a seaplane on Lake Tahoe, ravens or
   hawks circling canyon rims, whale spouts off the north shore. Low-poly, self-built, culled by
   distance. Makes the empty sky feel like a place.

11. **Sightseeing tours with postcards** — `idea` · M
   Discovery checkpoints at real landmarks per area (e.g. Diamond Head, Nā Pali, Horseshoe Bend);
   fly near one to "collect" a postcard (rendered with photo mode's capture); collection saved
   locally and shown on the setup preview.

12. **Ring races with ghost** — `idea` · L
    Time-trial gates through canyons/valleys; replays your best run as a ghost plane. Split into
    gates+timer first, ghost second.

13. **Emergency scenarios** — `idea` · M
    Engine failure at altitude, glide to the nearest field; scored with the report card.

14. **Smoke trail toggle** — `idea` · S
    Coloured smoke for aerobatics; cheap and joyful. Good filler between M items.

15. **Flight log / pilot profile** — `idea` · S
    Hours flown, landings (with stars), airfields visited, per aircraft; saved locally.

16. **Canyon colour & close-range detail** — `idea` · M
    Seen 2026-12-05: the Grand Canyon reads beige-green rather than banded red rock, and the
    ground goes smeary below ~1,000 ft AGL. A per-area colour grade on the terrain material
    (lift reds/ochres in canyon country) plus a tiling detail/noise texture that fades in near the
    camera. Scenery-only, no new downloads beyond a small detail texture. Pairs with Golden hour.

17. **Sense of speed** — `idea` · S
    Low and fast through a canyon should feel fast. Subtle FOV widening with speed, faint wingtip
    vapour in high-g pulls, a touch of camera buffet near the ground at high speed, and a canyon-
    wall "whoosh" once sound exists. All cosmetic, capped, and off in cockpit view if it's nauseating.

18. **Weather: wind, gusts, low cloud** — `idea` · L · owner approval (physics feel)

## Bugs

- 2026-12-06 (QA run 5) **Low priority notes, not bugs.** (1) A380 at full throttle reaches ~400 KIAS a
  few hundred feet above the valley at KJAC with no cue at all (`maxSpeed` 550; the real one is limited
  to ~340). Fine for "approachable", but a gentle overspeed cue (wind roar or a HUD tint) would add
  feedback; fold into the sound / sense-of-speed items. (2) Air start at Mount Rainier faces 180 from
  KPLU, so the mountain is out of frame until you turn ~40° left: more support for **Scenic air start**.

- 2026-12-06 (QA run 4) **Rolling off the side of a runway is almost always a write-off.**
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
  approval** (Designer: a quick yes/no ask). S.

- 2026-12-06 (QA run 3) **Pushing the stick forward on the takeoff roll writes the plane off.**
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

- 2026-12-05 (QA) **Letting go of the stick just after liftoff crashes the plane.** C172 at KGCN:
  rotated at 62 kt with W, climbed ~28 ft, released W, and 3 s later hit the runway at 850 ft/min,
  written off ("You walked away", heavy impact 4.3 m/s at 74 kt). At PHNL the same short tap gave a
  4 ft hop and "Hard landing". Cause (src/main.js ~3582): neutral stick commands a 0° pitch
  attitude, and at rotation speed the wing's trim lift is less than the weight, so a released stick
  near the ground is a dive. This is a first-minute trap for new players (and touch players who
  lift a thumb). **Fixing it changes flight feel, so it needs owner approval**: Designer, please ask
  the owner (e.g. "neutral stick holds the current climb/path below ~500 ft AGL" vs "leave it").

- 2026-12-06 (QA) **Pressing G on the ground retracts the gear and writes the plane off.** F-35 at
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
