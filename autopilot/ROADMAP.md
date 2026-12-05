# Roadmap

Ranked: top is next. Status is one of `ready` (spec'd, Builder may take it), `idea`
(needs the Designer to shape it), `in-progress`, `parked`, `done`. Size: S (≤1 run), M (~2 runs),
L (split it before building).

Seeded on 2026-12-05 from a read of the code: Horizon has no audio, no saved progress,
no time of day, and no goals beyond graded landings. Those are the biggest fun gaps.

## Up next

1. **Engine & world sound** — `ready` · M
   Why fun: flight with no sound feels dead; sound is half of "cinematic".
   Done when: engine audio (procedural Web Audio is fine) follows throttle/RPM and differs
   between piston, turboprop and jet; wind noise rises with airspeed; tyre chirp on touchdown;
   stall warning horn; a mute toggle in pause. Starts only after a user gesture.

2. **Landing Challenge + personal bests** — `ready` · M
   Why fun: turns the existing landing grade into a goal you replay to beat.
   Done when: a "Challenge" start puts you on a 3 nm final at a chosen runway; touchdown is
   scored (centreline, sink rate, touchdown zone, speed) into 1–3 stars; best score per
   runway+aircraft saved in localStorage and shown in setup; one-key retry.

3. **Golden hour & night** — `ready` · L (split: lighting presets first, runway lights second)
   Why fun: sunset over Oʻahu or the Grand Canyon is the screenshot people share.
   Done when: setup offers Morning / Midday / Golden hour / Dusk; sun, sky, haze, ocean and
   terrain lighting follow it.

4. **Photo mode** — `ready` · S
   Why fun: the scenery is the star; let players capture it.
   Done when: a key pauses and hides all UI, a free camera orbits/dollies, FOV slider, and a
   button saves a PNG.

5. **Sightseeing tours with postcards** — `idea` · M
   Discovery checkpoints at real landmarks per area (e.g. Diamond Head, Na Pali, Horseshoe Bend
   region features); fly near one to "collect" a postcard; collection saved locally.

6. **Ring races with ghost** — `idea` · L
   Time-trial gates through canyons/valleys; replays your best run as a ghost plane.

7. **Emergency scenarios** — `idea` · M
   Engine failure at altitude, glide to the nearest field; scored like a landing challenge.

8. **Weather: wind, gusts, low cloud** — `idea` · L · owner approval (physics feel)

9. **Smoke trail toggle** — `idea` · S
   Coloured smoke for aerobatics; cheap and joyful.

10. **Flight log / pilot profile** — `idea` · S
    Hours flown, landings, airfields visited, per aircraft; saved locally.

## Bugs

- (none filed yet)

## Done

- (see SHIPPED.md)
