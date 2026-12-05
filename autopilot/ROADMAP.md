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

## Up next

1. **Touchdown report card** — `ready` · S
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

2. **Engine & world sound** — `ready` · M
   Why fun: flight with no sound feels dead; sound is half of "cinematic".
   Build: procedural Web Audio (no new deps, no downloads): one engine voice per class
   (piston: low pulsing harmonic stack tied to RPM; turboprop: whine + prop thrum; jet: filtered
   noise + high spool tone), wind noise (bandpassed noise) rising with airspeed, tyre chirp on
   touchdown, stall horn near the stall, gear/flap motor hum. Cockpit view = muffled/low-passed,
   chase = open. Audio context starts on the "Start flight" click. Pause mutes; a Sound on/off
   toggle in the pause menu, remembered in localStorage.
   Done when: all five aircraft sound distinct and react to throttle within ~0.3 s; no audio
   before the first gesture; no clicks/pops at loop points; framerate unchanged.
   Slice if needed: (a) engine + wind + mute toggle, (b) chirp, stall horn, gear/flap, cockpit muffle.

3. **Photo mode** — `ready` · S
   Why fun: the scenery is the star; let players capture and share it.
   Build: `O` (and a pause-menu button) freezes the sim and hides all UI; drag orbits around the
   aircraft, wheel dollies, `[`/`]` or a slider sets FOV (20–90°), a small light toolbar
   (Save · Hide aircraft · Exit) that itself hides when you press `H`. Save writes a PNG of the
   canvas at native resolution (`preserveDrawingBuffer` only during the capture, or render once
   to a target) named `horizon-<area>-<yyyymmdd-hhmm>.png`. `Esc`/`O` resumes exactly where you were.
   Done when: you can frame a shot of the aircraft over the Grand Canyon from below and save a
   clean PNG with no HUD; resuming continues the flight with no jolt; README Controls updated.

4. **Landing Challenge + personal bests** — `ready` · S (depends on 1)
   Why fun: turns the report card into a goal you replay to beat.
   Build: a "Challenge" toggle next to Runway / Air start in setup. It reuses `resetOnApproach()`
   (3° glidepath, configured) but starts at 3 nm with a light crosswind offset of ±1–2° heading
   so it isn't trivially aligned. Score = the report card's numbers into 0–100 points + stars.
   Best score per runway+aircraft saved in localStorage; setup shows "Best ★★☆ 82" next to the
   runway; the report card shows "New best!" and a `Retry` button (and key `T`) that restarts the
   same approach instantly.
   Done when: a player can fly 3 attempts in a row in under 3 minutes with one key between them,
   and bests survive a reload.

5. **Golden hour & dusk light** — `ready` · M (slice 1 of "time of day")
   Why fun: sunset over Oʻahu or the Grand Canyon is the screenshot people share; pairs with photo mode.
   Build: setup gains a "Light" row: Morning · Midday · Golden hour · Dusk (default = the area's
   current hand-tuned time, which already exists per region as `time:`). Each preset sets sun
   elevation/azimuth, sun colour and intensity, sky gradient, haze colour/density, ocean glitter
   colour and hemisphere fill. Keep it to presets, not a live clock.
   Done when: all four presets look intentional in at least Hawaiʻi and Grand Canyon (screenshots
   in the PR), no shader errors, no framerate drop, the setup's preview reflects the choice.
   Next slice (idea): runway edge/approach lights and town lights for Dusk.

6. **Bush-pilot deliveries** — `idea` · M
   Original goal loop across the 17 real airfields: setup offers a "Job board" of 3 deliveries
   ("Medical supplies, Tusayan → Marble Canyon, 41 nm") with a payout that rewards a smooth
   landing and penalises time over a par. Completing jobs fills a local logbook and unlocks the
   next job tier (bigger airframe, shorter strip, mountain field). Needs 1 + 4 first.

7. **Daily flight** — `idea` · S (after 4)
   One seeded challenge per day (area, aircraft, runway, wind offset from the date), same for
   every player without any server. Result card gets a "Copy result" button producing a short
   text line, e.g. "Horizon 06 Dec · PHNL 08L · ★★★ 94". Nothing is uploaded.

8. **A world that's alive** — `idea` · M
   Discovery and scale: a few ambient actors per area on simple splines — airliners on approach
   to PHNL, hot-air balloons drifting at dawn over Moab, a seaplane on Lake Tahoe, ravens or
   hawks circling canyon rims, whale spouts off the north shore. Low-poly, self-built, culled by
   distance. Makes the empty sky feel like a place.

9. **Sightseeing tours with postcards** — `idea` · M
   Discovery checkpoints at real landmarks per area (e.g. Diamond Head, Nā Pali, Horseshoe Bend);
   fly near one to "collect" a postcard (rendered with photo mode's capture); collection saved
   locally and shown on the setup preview.

10. **Ring races with ghost** — `idea` · L
    Time-trial gates through canyons/valleys; replays your best run as a ghost plane. Split into
    gates+timer first, ghost second.

11. **Emergency scenarios** — `idea` · M
    Engine failure at altitude, glide to the nearest field; scored with the report card.

12. **Smoke trail toggle** — `idea` · S
    Coloured smoke for aerobatics; cheap and joyful. Good filler between M items.

13. **Flight log / pilot profile** — `idea` · S
    Hours flown, landings (with stars), airfields visited, per aircraft; saved locally.

14. **Weather: wind, gusts, low cloud** — `idea` · L · owner approval (physics feel)

## Bugs

- (none filed yet) — 2026-12-05 Designer could not fly-test: the browser pane was hidden, so the
  game ran at ~1.5 fps. Nothing filed from play this run.

## Done

- (see SHIPPED.md)
