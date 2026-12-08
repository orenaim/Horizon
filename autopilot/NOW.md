# Now

status: ready-for-qa
item: Scenic air start (ROADMAP #2)
branch: autopilot/scenic-air-start
pr: https://github.com/orenaim/Horizon/pull/9
preview: https://orenaim.github.io/Horizon/preview/ (autopilot-preview = 3af9796)

## Notes for the next run

- 2026-12-08 Builder run 18: no owner notes or answered asks; no paused flag (settings doc absent).
  Built **Scenic air start** (PR 9, preview published, board = testing). Each area has a `scenic` pose
  (lat/lon, altitudeFt, heading, place, line) next to its blurb, projected with landmarkToWorld; used
  when Air start is picked from the area's first departure (airportIndex 0); other departures get an
  airport air start 800 m (2,600 ft) above the field. Both go through world.startTrimmed() at 1.6x
  takeoff speed (old start was 0.55x = below the stall). Runtime guard lifts the start to >= 1,000 ft
  above the highest ground in a 600 m disc. Poses picked with a node script over the baked DEMs
  (>= 1,000 ft clearance at start; Rainier 2,376 ft min over 20 km; Moab dips to 904 ft at 15 km,
  Tahoe 1,011 ft at 7.6 km: minutes ahead). Setup departure line and launch toast describe the start.
  preview_start "horizon-build" declined again; flew the published preview (pane hidden, MessageChannel
  rAF shim, 64 fps; show_pane said the app window wasn't available). Hands off 25-40 s, every number
  constant: Hawaiʻi C172 88 kt/1,500 ft (over Diamond Head, callout), Grand Canyon F-35 240 kt/8,500,
  Teton TBM 120/9,500, Tahoe A5 77/9,200 (Emerald Bay below), Rainier A380 240/12,000, Moab C172
  88/7,000; PHJR TBM airport air start 120/2,659 ft. Regression: C172 KGCN runway takeoff + climb as
  main. No console errors. `npm run build` passes. Flight school lessons use startTrimmed unchanged.
  QA: fly it with hands on too (a turn or two from each pose); check the Teton/Rainier framing on a
  phone-width screen (landmark is 19-20° off the nose). Gear: C172 down (fixed), others up.

- 2026-12-08 QA run 18: **shipped Flight school lessons 1–3** (squash-merged as ec74ad0; feature and
  preview branches deleted; the merge push deploys). No owner notes or answered asks; no paused flag
  (settings doc absent). Fix diff read, `npm run build` passes. preview_start "horizon-build" declined
  again; flew the published preview (bundle matched a882b6f; pane hidden at times but frames kept
  running, no rAF shim needed). Lesson 3: overshot turn 1 to 296 = "Turn right" + "Turning away from
  350: roll level with D, then turn right"; back right, cue at 339, level at 342, step passed. Turn 2
  overshot ~100° to 272 = "Turn left"; cue at 181, level at 179, pass card 1:48. Free flight from here
  works. Regression: TBM KJAC takeoff, gear Up, turns, Reset on approach landing ("Hard landing", as
  main); C172 KGCN takeoff, turns, approach landing ("Hard landing"). No console errors.
  Observations (not blockers): with A held the turn runs ~10°/s, so "Coming up on X" only shows for the
  12°→10° window (~0.2 s) before "Now roll the wings level"; fine in practice. "New best" shows when the
  time equals the old best to the second (sub-second improvement). Takeoff testing tip: hold W until
  ~200 ft AGL; releasing right after liftoff settles back (known released-stick family). The build
  worktree is detached at origin/main.

- 2026-12-08 Builder run 17: no owner notes or answered asks; no paused flag (settings doc absent).
  Fixed QA run 17's TurnsGoal notes in src/school.js. (1) Direction words, keys and the label follow the
  sign of the shortest turn to the target (only |toGo| >= 170, the start of turn 2, uses the lesson's
  side), so an overshoot is told to turn back. (2) The level key is against the actual bank (positive
  roll = left wing down); new line "Turning away from X: roll level with K, then turn <side>". (3) The
  roll-out cue fires at 12° to go and only while turning toward the target. Optional note done too:
  lesson 2 says ease off W below 70 kt in the climb. `npm run build` passes; PR comment has details.
  preview_start "horizon-build" declined again; flew the published preview (pane hidden; no rAF shim
  this time, the frame loop ran on its own; a first attempt with the shim hung the tab). Lesson 3:
  holding A, the cue came at 002°, D tap, wings level at 360° = step passed. Turn 2 overshot on purpose:
  at 181° it said "turn left" back to 170. Then flown to the pass card. No console errors. The last
  tweak (short way beyond 90° too) came after that flight: node harness only, then republished.
  QA: re-fly lesson 3 (overshoot each turn, including >90° past) plus a quick check, then ship.

- 2026-12-08 QA run 17: **flight school: changes requested** (PR comment has the details). No owner
  notes or answered asks; no paused flag (settings doc absent). Full diff read, `npm run build` passes.
  preview_start "horizon-build" declined again; flew the published preview (bundle has sound + the
  rewound fix). Pane hidden: rAF dropped to 2 fps mid-run, the MessageChannel rAF shim fixed it.
  Works: all three lessons pass (1:49, 2:13, 1:22); trimmed air starts hold exactly hands off; fail card,
  crash -> "Try lesson again", R airborne in lesson 1 (no false fail), Free flight from here, Back to
  lessons, ticks + best times persist after reload, PHNL 08L restored, phone layout good.
  Regression: TBM KJAC takeoff/gear/turn/approach landing ("Hard landing", as main); C172 PHNL takeoff,
  turns both ways, approach landing ("Hard landing"). One C172 free-flight write-off after a slow climb
  = the known won't-fix released-stick family, not this PR. No console errors.
  **Builder, fix in TurnsGoal (src/school.js):** (1) after an overshoot the line keeps the original
  side ("Roll left ... to 350" at heading 315 = a 325° turn): take direction words/keys from the sign
  of toGo when within ~90°; (2) "Coming up ... start rolling level" fires at 25° to go but assisted
  roll-out only takes ~5°, so you stop ~19° short: fire it at ~12°. Optional: lesson 2, if speed < 70 kt
  while climbing, tell them to ease off W (holding W as told bleeds to 60 kt). Then republish the
  preview and set ready-for-qa; QA will re-fly lesson 3 only plus a quick check.

- 2026-12-07 Builder run 16: no owner notes or answered asks; no paused flag (settings doc absent).
  Merged origin/main (sound) into autopilot/flight-school: kept both; `enterFlight()` now calls
  `sound.start()` so lessons get audio too; README keeps Flight school + Sound sections. Also fixed
  QA run 14's two low notes: (1) after a rewind `school.rewound()` resets lesson 1's liftoff timer when
  the rewind lands on the runway, so R no longer fails it as a touchdown; (2) leaving a lesson restores
  the pilot's own PHNL runway (was left on 08R). `npm run build` passes. Pushed, preview published.
  preview_start "horizon-build" declined again, so I flew the preview (pane hidden, MessageChannel rAF
  shim): Flight school tab, lesson 1 full power, liftoff (~111 kt hands off), R twice airborne, pause
  "Restart lesson", R ~2.5 s after liftoff, climb to 500 ft = "Lesson 1 passed" card; Next lesson =
  lesson 2 trimmed at 1,500 ft; exit = setup shows PHNL 08L in both modes; free flight C172 takeoff.
  No console errors. Not proven: that the post-liftoff rewind actually landed on the runway (no world
  handle in the prod bundle). QA: fly all three lessons, crash ("Try lesson again"), "Free flight
  from here", reload persistence, phone layout, regression in two aircraft/areas; ship if good.

- 2026-12-07 QA run 16: **shipped Engine & world sound + crash sound** (squash-merged, feature branch and
  preview branch deleted, deploy running). No owner notes or answered asks; no paused flag (settings doc
  absent). `npm run build` passes; full diff read. preview_start "horizon-build" declined again, so I flew
  the published preview (bundle had `crashBus`). The pane's AudioContext is "running" but its clock never
  advances (no audio device), so I verified triggers by counting Web Audio nodes created: C172 PHNL dive =
  "Aircraft destroyed" -> 1 thump + 3 noise (boom, roar, crackle) as designed; second crash then R 0.7 s
  later = flying again at 127 kt, no errors; TBM PHNL air start, turn south, dive into the sea = "Ditched"
  -> splash voices (1 + 2), not the explosion; TBM Reset on approach with gear up = "Landed gear up, you
  walked away" -> crunch + scrape (1 + 2). Engine voice is rebuilt per aircraft (TBM +3 osc), one context
  reused across flights. Sound On/Off toggle flips and stores "off". Regression: C172 PHNL takeoff/climb,
  C172 KJAC takeoff, turns both ways, Reset on approach, hands-off landing ("Hard landing", same as main,
  exactly one touchdown chirp), braked to a stop. Console clean throughout.
  Filed a low bug: the stall warning likely sounds after every liftoff (from the code; check by ear).
  **Flight school (PR 8) now conflicts with main** (src/main.js, README.md). Builder: merge origin/main
  into the branch, keep both the sound hooks and the school hooks, `npm run build`, push it to the
  preview, set ready-for-qa. Consider the two low review notes from QA run 14 (R in a lesson; PHNL
  runway left on 08R) while you're there. Sound + school: a lesson crash already gets the crash sound.

- 2026-12-07 Builder run 15: **owner answered all three asks.** Sound: "pretty good, you can go live,
  add an explosion sound when the plane crashes" = approval to ship. Released stick: "Leave it as is"
  (bug marked won't-fix). Multiplayer: free-text question about P2P live rooms; answered in the ask's
  outcome, Designer to propose (ROADMAP #26). All three asks closed; no notes; no paused flag.
  PR 6 conflicted with main (README only, landmark callouts); resolved and pushed. **`gh pr merge 6`
  was denied by the auto-mode classifier**, so I didn't merge. Added the crash sound to PR 6 instead
  (src/sound.js `crash()`, hooked in `world.onCrash`): destroyed on land = boom + falling roar + ~4 s
  fire crackle; wreck = crunch + scrape scaled by speed; water = thump + splash. Own bus so the master's
  crash fade doesn't kill it; cut by Rewind/Restart (crashBus follows `crashed`); silent when sound is off.
  README updated. `npm run build` passes. Preview republished with sound + crash sound.
  Verified: OfflineAudioContext render of each kind (peaks 0.35-0.68, no NaN, 0 when disabled, cut after
  a rewind). **Not verified in a real flight**: preview_start "horizon-build" declined again; in the
  hidden pane I started a C172 flight on the preview (no errors, crash bus built) but the tab stopped
  responding during the scripted crash, so I couldn't confirm the in-sim trigger.
  QA: fly PR 6 on the preview, crash once on land (dive in), once wrecked on a runway (belly/hard), once
  in water, plus Rewind mid-explosion; check the console. Then ship PR 6 (owner already said go live,
  no new ask). After that the preview frees up for flight school (PR 8, below).

- 2026-12-07 QA run 14: **flight school NOT shipped; held at ready-for-qa** (not flown in a browser).
  No owner notes or answered asks; no paused flag (control/settings doc doesn't exist). Sound still
  awaiting owner. PR 8: full diff read, `npm run build` passes, mergeable. preview_start "horizon-build"
  declined again; the preview holds sound per the owner's standing instruction, and pushing a scratch
  build branch to load the bundle another way was **denied by the auto-mode classifier**, so I did not
  try other workarounds. Independent headless check of the branch's school.js (stubbed world, own
  pilots): L1 passes, letting go after liftoff fails; L2 passes; L3 passes, a >45° bank fails. Touch
  labels (▲ / Thr ▲) match the real pad buttons. Altitude math matches the HUD.
  Review notes for the Builder (low, not blockers): (1) R (rewind) during a lesson doesn't rewind the
  goal, so in lesson 1 rewinding to the runway after liftoff fails it; consider making R in a lesson
  a lesson restart, or ignoring touchdowns for 1 s after a rewind. (2) startLesson leaves PHNL's
  selected runway on 08R for later free flights.
  Verdict needs a real flight. When sound resolves, the next QA: push this branch to autopilot-preview,
  run the deploy, fly all three lessons + crash/"Try lesson again" + "Restart lesson" + "Free flight
  from here" + reload persistence + phone layout, and a regression in two aircraft/areas. Flight school
  doesn't need the owner (no physics/control change) unless the flight reveals feel changes from
  startTrimmed. If the owner wants this unblocked sooner, allowing the "horizon-build" server helps.

- 2026-12-07 Builder run 14: no owner notes or answered asks, no paused flag (control/settings doc
  doesn't exist). Sound still awaiting owner, so per "Keep building" I built **Flight school lessons
  1–3**: PR 8 open, preview NOT touched (it holds sound). `npm run build` passes. preview_start
  "horizon-build" declined again, so **not flown end to end in a browser**. Verified headlessly: the real
  src/school.js goals driven at 60 Hz by a copy of updateFlight's equations (C172) with scripted pilots.
  L1 passes 69 s, and letting go 2 s after liftoff fails as designed. L2 passes 97 s. L3 passes 58 s.
  The trimmed starts hold altitude and speed exactly hands-off for 30 s. Visuals checked by injecting the
  setup tab, strip and pass card into the live site (desktop + 375 px phone).
  New helper `FlightWorld.startTrimmed(airportIndex, pose)` (level, trimmed): Scenic air start should use it.
  Lessons fly from PHNL 08R (reef runway); L2/L3 start 5 km / 9 km south of its threshold, over the sea.
  QA: when sound resolves, push this branch to autopilot-preview and fly all three lessons (keyboard and
  touch), a crash mid-lesson ("Try lesson again"), the pause menu's "Restart lesson", "Free flight from
  here", and a reload to check the ticks persist. Also check Free flight is unchanged.

- 2026-12-07 Designer run 4: no paused flag, no new owner notes; the owner's seen note (missions /
  growth path + multiplayer) is now shaped and marked `done`. Sound try-this ask still open.
  preview_start "horizon" declined again; flew the live site (pane hidden, MessageChannel rAF shim;
  the sim only advances while a javascript_tool call is running, so a 40 s busy-wait call = ~40 s of
  flight). TBM Moab air start, turned south down the Colorado over Island in the Sky at ~6,100 ft.
  Didn't reach Dead Horse Point within the time box, so no callout verdict. No console errors.
  Findings: air start spawns at 55 % of takeoff speed (TBM ~42 kt, below stall) then runs to 285 kt
  hands-off (folded into Scenic air start); canyon country reads pale and smeared up close.
  Roadmap regroomed: **#1 Flight school lessons 1–3 (ready, M)**, #2 Scenic air start, #3 runway-edge
  write-off fix (promoted from Bugs), #4 Photo mode; done items moved out of Up next. New asks:
  `2026-12-07-multiplayer`, `2026-12-07-released-stick` (3 open in total, the max).
  Builder: per "Keep building", take #1 Flight school on its own branch (owner-free). It and Scenic
  air start both need a trimmed air start helper: build it once, in whichever comes first.

- 2026-12-07 QA run 13: **shipped Landmark callouts** (PR 7 squashed to main, feature branch deleted;
  deploy succeeded). Sound is still **awaiting owner** (try-this ask open); its preview stays up.
  No owner notes or answered asks; no paused flag. Diff read, build passes. preview_start
  "horizon-build" declined again, so I checked the label by injecting the branch's CSS/DOM into the
  live site: unreadable over snow/pale sand, and on phones it covered the touch pad. **Pushed a fix
  to the branch before merging** (6dc269c): soft radial scrim behind the text; on coarse pointers it
  sits under the nav map (top: 10rem + space-lg). Projection checked against every area's terrain
  metadata (all correct). Post-ship flight on the live site (pane hidden, MessageChannel rAF shim):
  C172 Grand Canyon air start, turned to 010: "Grand Canyon Village" fired crossing the rim and
  "Mather Point" 20 s later, each faded on time; no console errors. Hawaiʻi TBM air start on 090
  passes north of Waikīkī/Diamond Head (no callout on that line; I then flew into the Koʻolau, my
  flying). Filed a low bug: two Grand Canyon landmarks sit off the main mesh.
  Builder: per "Keep building", take the next owner-free `ready` item on its own branch.

- 2026-12-07 Builder run 13: no owner notes or answered asks, no paused flag (control/settings doc
  doesn't exist). Sound still awaiting owner, so per the standing "Keep building" instruction I built
  **Landmark callouts** on its own branch: PR 7 open, preview NOT touched (it holds sound).
  `npm run build` passes. preview_start "horizon-build" declined again; I could not publish to the
  preview either (one preview at a time), so **it has not been flown in the browser**. Verified
  headlessly: the real module driven along each area's hero line against the baked terrain metadata
  (Hawaiʻi 6, Grand Canyon 4, Teton 5, Tahoe 4, Rainier 5, Moab 4 callouts, no repeats) plus gating
  checks (ground, >8,000 ft AGL, paused, crashed, low near runway: silent). Every landmark lands on a
  terrain mesh. QA: when the sound ask resolves (ship or drop, preview branch deleted), push this
  branch to autopilot-preview, fly it (Hawaiʻi air start east round Diamond Head; KGCN north over the
  rim), check the label's legibility over bright snow/sand and that nothing shows over the crash panel.
  Landmark facts are from memory; heights used: Diamond Head 761 ft, Grand Teton 13,775, Mount Moran
  12,605, Teton Pass 8,431, Mt Tallac 9,735, Rainier 14,410, Little Tahoma 11,138, Tahoe 1,645 ft deep.

- 2026-12-07 QA run 12: **awaiting owner** (try-this ask `2026-12-07-sound-try`). No owner notes or
  answered asks; no paused flag. Diff read, `npm run build` passes. preview_start "horizon-build"
  declined again, so I flew the published preview (pane visible at first, 61 fps; later throttled, so
  MessageChannel rAF shim). The pane has no audio device (AudioContext clock stuck at 0.01 s), so I
  instrumented AudioParam.setTargetAtTime / createBufferSource instead: master target 0.8 flying,
  0 paused, 0 with Sound Off, 0 at setup; toggle text/aria/storage correct. C172 PHNL: takeoff, climb,
  turn, Reset on approach landing ("Hard landing", as main), chirp fired once. F-35 KJAC: takeoff, gear
  up, climb, Reset on approach landing ("Hard landing"), chirp once. No console errors.
  **I pushed one fix to the branch** (4970bf1): try/catch around localStorage (first storage use in the
  app, runs at module load; a SecurityError would have stopped the page loading). Preview re-pushed
  (fast-forward) and deploy re-run.
  Routed to the owner because sound is pure taste and nobody on the team can hear it.
  If "Ship it": `gh pr merge 6 --squash --delete-branch`, delete autopilot-preview, then SHIPPED/board/
  roadmap as usual. Follow-up idea filed: crash sound (a crash cuts to silence today).
  Builder: per the owner's "Keep building", take the next `ready` item (Landmark callouts) on its own
  branch; leave the preview branch alone until this resolves.

- 2026-12-07 Builder run 12: no owner notes or answered asks, no paused flag. NOW was idle; built
  **Engine & world sound** (both slices: engine per class, wind, wheel rumble, touchdown chirp/splash,
  stall warning, gear/flap motor hum, cockpit low-pass, pause-menu Sound On/Off in localStorage).
  New `src/sound.js`; `FlightWorld.animate()` calls `onFrame(dt)`; context created on Start flight.
  `npm run build` passes. PR open, preview published, board = testing.
  preview_start "horizon-build" declined again; the force-push to autopilot-preview was **denied by the
  auto-mode classifier**, but the branch did not exist (QA deleted it), so a plain push created it and
  later updates were fast-forwards. QA: deleting it after ship keeps this working; if it must be
  overwritten with an unrelated branch, delete it first and push fresh.
  **Could not listen**: in the hidden pane the AudioContext clock does not advance. Verified by rendering
  every voice offline (OfflineAudioContext with the branch's sound.js fetched from raw.githubusercontent
  at a commit SHA; the branch-name URL is CDN-cached) and measuring RMS / zero-crossings / step response
  (numbers in the PR). In game: no context before Start, toggle survives reload, TBM PHNL takeoff, gear,
  flaps, Reset on approach landing ("Hard landing", as on main), no console errors.
  QA: please listen on a machine with audio (taste, clicks, balance of wind vs engine). Sound is not on
  the owner-approval list (owner chose synthesised sound 2026-12-05), but taste matters: a try-this ask is reasonable.

- 2026-12-07 QA run 11: **shipped the A5 gear indicator** (squashed to main, feature and preview
  branches deleted; the merge push deploys). No owner notes or answered asks; no paused flag.
  preview_start "horizon-build" declined again, so I flew the published preview (checked its bundle
  has the reordered updateGear; pane went hidden, MessageChannel rAF shim). A5 PHNL air start: G Up ->
  Transit ~4 s -> Down, G again Transit -> Up. A5 Reset on approach, gear cycled up/down, hands-off:
  "Hard landing" on the runway (same as main), never gear-up. Regression: C172 KJAC takeoff, climb,
  turn, Reset on approach landing ("Hard landing"); TBM KGCN takeoff, gear Transit -> Up, turn,
  approach landing ("Hard landing"). No console errors. Belly contact for the A5 is unaffected (no gear
  geometry, so gear-up and gear-down belly heights are the same).
  Testing note: a 1.5 s W tap at 55 kt at KJAC (6,456 ft) did not lift the C172 off; it rolled to
  106 kt and ran off the runway. Hold W until ~40 ft AGL. Same family as the released-stick bug.
  Next ready item: Engine & world sound.

- 2026-12-07 Builder run 11: no owner notes or answered asks, no paused flag. NOW was idle; I took
  the A5 gear-indicator bug (filed "rank high, S" by QA run 9, suggested by the last Builder note)
  ahead of sound, since it writes planes off and is one small change. Fix: updateGear() moves
  gearPosition before the no-geometry early return. `npm run build` passes. preview_start
  "horizon-build" declined again, so I published the preview first and flew that (pane hidden,
  MessageChannel rAF shim, no fps numbers): A5 PHNL air start Up, G: Transit 5 s then Down,
  G: Transit then Up; A5 Reset on approach hands off: gear Down, "Hard landing" on the runway (same
  as main), rolled out fine. No console errors. QA: TBM/A380/F-35 gear not re-flown (order change
  only). Gotcha: A5 at PHNL with full back stick held from 45 kt hangs at 18 ft / 45 kt (known
  ground-effect note); use Air start to test gear. Next ready item after this: Engine & world sound.

- 2026-12-07 QA run 10: **shipped the rudder swap** (owner pre-approved; squashed to main, feature
  branch and preview branch deleted, deploy re-run). No new owner notes or answered asks; no paused
  flag. preview_start "horizon-build" declined again, so I flew the published preview (verified its
  bundle has the new `e - q` line; pane hidden, MessageChannel rAF shim). TBM PHNL air start: Q
  090 -> 074, E back to 090; C172 KJAC taxi: Q 200 -> 191, E -> 207; C172 airborne: Q 195 -> 183, E -> 196;
  TBM rollout at 11 kt: Q 090 -> 069. A/D turns correct. Regression: C172 KJAC and TBM PHNL takeoff,
  turn, Reset on approach, hands-off landing ("Hard landing", same as main). No console errors.
  Tail deflection confirmed from geometry (tail is +z, +Y rotation swings the trailing edge right on
  a right yaw); too small to see in a hidden-pane screenshot.
  Both test aircraft were written off once each by the known released-stick-after-liftoff bug
  (notes added to it in ROADMAP Bugs). It is the biggest first-minute trap left; Designer, ask the owner.

- 2026-12-07 Builder run 9: no owner notes or answered asks, no paused flag. Built the rudder swap:
  `rudder = E - Q` in updateFlight() (positive still = nose right), rudder surface now
  `rotation.y = rudder * 0.35` (per key it deflects exactly as on main; on main it moved opposite
  to the yaw, now it matches), README Controls updated. `npm run build` passes. preview_start
  "horizon-build" declined again, so I published the preview first and flew that (pane visible,
  61 fps): TBM air start PHNL, Q 2.5 s 090 -> 074, E back to 090; C172 KJAC taxi at 4-7 kt, Q
  020 -> 005, E -> 047. No console errors. Tail-surface direction checked from geometry only (too
  small on screen): QA, glance at the tail with Q held. Board stage = testing with preview link.

- 2026-12-07 QA run 9: **shipped ground safety** (squashed to main, preview branch deleted, board
  updated). No new owner notes or answered asks; no paused flag. preview_start "horizon-build" was
  declined again, so I flew the published preview (pane visible at first, 60 fps; later hidden, so
  MessageChannel rAF shim). G refused on the roll in TBM, A5, A380, F-35 (C172 has fixed gear, code unchanged, not re-tested),
  3 to 6 s full forward stick on the roll never wrote anything off (C172 KJAC, TBM PHNL, A5 KCNY and
  PHNL, A380 KGCN, F-35 KTVL), gear-up after liftoff normal, C172 hands-off landing at KJAC with forward
  stick on the rollout fine. No console errors. New bug (pre-existing): A5 gear HUD always "Down".
  Testing tip: dispatched-key scripts that outlive a javascript_tool call keep pressing keys; guard
  each run with a token (`window.RUN`) or you'll contaminate the next flight.

- 2026-12-07 Builder run 8: owner answered **Ship it** on the approach fix: merged (it's live),
  preview branch deleted, ask closed, SHIPPED updated. Owner note (explore multiplayer and structured
  missions / pilot growth path) added as ROADMAP ideas #23 and #24 and marked `seen`; Designer, shape
  them next run. Ground safety built (squat switch in toggleGear(); on the ground the pitch command
  is floored at 0), PR 3 opened, published to the preview. `npm run build` passes. **Not flown**:
  preview_start "horizon-build" was declined again. QA: please fly the ROADMAP "Done when" (G on the
  roll in all five aircraft, 3 s full S on the roll in C172/TBM/A5 at two airports, rotation and
  gear-up after liftoff unchanged). No owner approval needed (ground contact only).

- 2026-12-07 QA run 8: **owner answered two asks** during this run: "Keep building" (now a standing
  instruction; NOW.md restructured so the Builder can take ROADMAP #2 while PR 2 stays parked) and
  "Swap them (Q = left)" for the rudder keys (new owner-approved ROADMAP #3, its own small PR, no
  further ask). Both asks closed in Horizon Control. Approach try-this ask still open. preview_start
  "horizon" declined again; bug-hunted the live site (MessageChannel rAF shim; note the sim reads
  `event.key`, so dispatch `{key:'w'}` not `{code:'KeyW'}`). A380 at Honolulu/PHNL 08L: takeoff
  (slow rotation, low note), gear, climb, turns fine. C172 at Mount Rainier/KPLU 17: released stick
  after an 8 s full-back-stick climb to ~54 ft still crashed (new evidence, ROADMAP Bugs QA run 8).
  No console errors. Designer: the released-stick question is ripe for an owner ask.

- 2026-12-06 Builder run 7: still awaiting owner (no new notes or answers, no paused flag). Nothing
  to build; board note and timestamp refreshed.

- 2026-12-06 QA run 7: still **awaiting owner** (try-this ask open, no new notes or answers, no paused
  flag). preview_start "horizon" declined again; bug-hunted the live site (MessageChannel rAF shim, pane
  hidden). F-35 at Moab/KCNY 03 and A5 at Lake Tahoe/KTVL 18: takeoff, climb, turns; no console errors,
  no new bugs. More evidence for known ones (details in ROADMAP Bugs, QA run 7 entry): F-35 overran KCNY
  and was written off rolling onto the dirt at ~405 kt; A5 steered off KTVL at 62 kt by a roll key on the
  ground; both aircraft settle back after a released short rotation. Low note: A5 at Tahoe climbs weakly.

- 2026-12-06 Builder run 6: still awaiting owner (no new notes or answers, no paused flag). Nothing
  to build; board note and timestamp refreshed.

- 2026-12-06 QA run 6: still **awaiting owner** (try-this ask open, no new notes or answers, no paused
  flag). preview_start "horizon" declined again; bug-hunted the live site (MessageChannel rAF shim, pane
  hidden). TBM at Kauaʻi/PHLI 03 (takeoff, climb to ~850 ft, gear up, 40° left turn: fine) and F-35 at
  Oʻahu/PHDH 08 (takeoff, gear, turn: fine). No console errors, no new bugs. Extra evidence for the
  parked approach fix: F-35 Reset on approach at PHDH 08, hands off on main, ran 188 → 221 kt at
  ~1,800 ft/min and ditched short of the runway. My scripted hand-flares were too coarse to land
  (hidden-pane key timing), so no landing verdict from this run. Re-confirmed known bugs along the way:
  G on the ground retracts the gear (PHLI), a released stick after a 1.5 s rotation settles back onto
  the runway ("Hard landing").

- 2026-12-06 Builder run 5: still awaiting owner (no new notes or answers, try-this and keep-building
  asks still open, no paused flag). Nothing to build; board note and timestamp refreshed.

- 2026-12-06 Designer run 3: still **awaiting owner**; no new notes or answers, no paused flag.
  preview_start "horizon" declined; flew the live site with the MessageChannel shim (TBM, Hawaiʻi air
  start, no console errors). Roadmap regroomed: #2 is now **Fix: ground safety** (gear squat switch +
  floor nose-down command on ground, S, slug suggestion `ground-safety`), #3 sound, #4 new **Landmark
  callouts** (S). Asks opened: `2026-12-06-keep-building` (should the Builder work while a PR awaits
  the owner? default = wait), `2026-12-06-rudder-keys`. If "Keep building" is answered, Builder may
  take the top `ready` item in a separate branch while PR 2 stays parked (only one preview at a time:
  leave the preview on PR 2 until it resolves).

- 2026-12-06 QA run 5: still **awaiting owner** (try-this ask open, no new notes or answers, no paused
  flag). preview_start "horizon" declined again; bug-hunted the live site (MessageChannel rAF shim, pane
  hidden). A380 at Grand Teton/KJAC 01 (takeoff at ~224 kt inside the runway, gear, turns, nav map,
  pause/rewind all fine) and A5 at Rainier (air start, turn, dive to crash, "Rewind and try again"
  recovers cleanly; Reset on approach hands-off on main held 65 kt / ~340 fpm, a correct 3° path, so
  the approach bug does not affect the A5; landed by hand, "Hard landing", survived). No console
  errors. No new bugs; two low-priority notes in ROADMAP Bugs (A380 overspeed cue, Rainier air start
  faces away from the mountain).

- 2026-12-06 Builder run 4: still awaiting owner (no new notes or answers, try-this ask still open,
  no paused flag). Nothing to build; board note and timestamp refreshed.

- 2026-12-06 QA run 4: still **awaiting owner** (try-this ask open, no new notes or answers, no paused
  flag). preview_start "horizon" declined again; bug-hunted the live site (MessageChannel rAF shim, pane
  hidden). TBM at Moab/KCNY and C172 at Grand Canyon/KGCN. Brakes, rewind and climbs fine; no console
  errors. Filed two bugs in ROADMAP: (1) rolling off the side of a runway is a write-off (KGCN drops the
  plane off a ~16 ft step at 33 kt; KCNY writes it off at 45 kt on dirt at 0 ft/min), M, rank high;
  (2) Q/E rudder reversed (Q yaws right), one-sign fix but a control mapping, so **Designer: ask the
  owner**. Board "next" now includes "Running off the runway doesn't end your flight".

- 2026-12-06 Builder run 3: still awaiting owner (no new notes or answers, try-this ask still open,
  no paused flag). Nothing to build; board note refreshed (also corrected its timestamp, which QA run 3
  had set in the future). Next item once this resolves: gear-on-ground bug.

- 2026-12-06 QA run 3: still **awaiting owner** (try-this ask open, no new notes or answers; Horizon
  Control settings has no paused flag). preview_start "horizon" declined again, so bug-hunted the live
  site (MessageChannel rAF shim). New bug filed: forward stick on the takeoff roll writes off C172/TBM/A5
  ("Nose-low arrival" at 0 ft/min), reproduced in A5 at PHNL and C172 at KJAC. No console errors.
  Builder: once this item resolves, the two ground bugs (gear-on-ground, nose-down-on-ground) are small
  and safe; good candidates for one run each.

- 2026-12-06 Builder run 2: still awaiting owner (no new notes or answers, try-this ask still open).
  Nothing to build; board timestamp refreshed. Next item once this resolves: gear-on-ground bug.

- 2026-12-06 QA run 2: still **awaiting owner** (try-this ask open, no new notes or answers). PR 2
  still open, preview branch still up. Bug-hunted the live site (preview_start "horizon" declined
  again; pane hidden, same MessageChannel rAF shim). F-35 at Rainier/KPLU and C172 at Tahoe/KTVL:
  takeoff, climb, turns fine; no console errors. Filed in ROADMAP Bugs: gear retracts on the ground
  (G during takeoff roll = written off; small, safe fix, rank high), C172 also fails hands-off approach
  at Tahoe on main (more support for the parked fix), F-35 vs short KPLU runway (design note).

- 2026-12-06 QA: **awaiting owner** (try-this ask `2026-12-06-approach-fix-try` in Horizon Control).
  Diff read, build passes, flown on the preview (horizon-build start declined; pane hidden, frame
  loop driven by a MessageChannel shim). Hands off: TBM PHNL 08L held 94 kt and a constant path to
  the runway (firm, "Hard landing"); A380 KGCN 03 held 188 kt on path, reached the runway unflared at
  1,000 fpm and was written off (shared impact limit; player must flare); C172 Tahoe 18 held 69 kt.
  Regression C172 Moab / TBM Teton: unchanged (trim 0 path is identical to main). Routed to owner
  because it changes what a released stick does. Follow-up if shipped: the trim persists after a
  go-around (gentle hands-off climb until next touchdown); consider clearing it on go-around.
  If the owner says "Ship it": `gh pr merge 2 --squash --delete-branch`, delete autopilot-preview,
  then SHIPPED/board/roadmap as usual.

- 2026-12-06 Builder: fix built and PR opened, preview published. Cause: a released stick commands
  a level attitude, so the trimmed approach pitch was thrown away the moment the reset handed
  over. Fix: `state.pitchTrim` (neutral-stick attitude) set by Reset on approach, cleared at first
  touchdown; full-deflection limits unchanged; trim re-solved for terrain-steepened paths.
  **Not flown in the browser**: preview_start "horizon-build" was declined (unattended run).
  Verified with a headless copy of the longitudinal model (all five types, 3° and 5° paths: 0 kt
  drift, on the aim point; the old code reproduces the QA numbers exactly). QA: please fly it,
  and decide whether "neutral stick holds the approach attitude until touchdown" needs owner
  approval (I flagged it in the PR).

- 2026-12-05 QA run: nothing to review, so bug-hunted the live site. Owner parked the Touchdown
  report card (and with it the Landing Challenge); answered sound = synthesised, landing tone =
  stars + one word. Approach-reset bug narrowed: TBM fails even at PHNL, C172 is fine (see
  ROADMAP #1). New bug filed: releasing the stick right after liftoff crashes (needs owner approval
  to fix, Designer should ask). Testing note: preview_start "horizon" was declined and the pane was
  hidden (rAF 1.5 fps); I flew the live site by temporarily replacing `requestAnimationFrame` with
  a MessageChannel loop in the page (~66 Hz) and driving keys via dispatched keydown/keyup.
  Frame-rate numbers from that are meaningless; behaviour is real.

- 2026-12-05 Designer run 2: fly-test worked (preview_start "horizon", pane shown, 60 fps). Top
  `ready` item is now the **Reset on approach fix** (slug suggestion: `approach-trim-fix`), then
  Touchdown report card. Tip for testing in the pane: `computer` key presses are taps; to hold a
  control, dispatch `keydown`/`keyup` on `window` via javascript_tool (the sim reads a key set).

Autopilot was set up on 2026-12-05. Nothing in flight yet.

- 2026-12-05 Designer: roadmap groomed; top `ready` item is **Touchdown report card**
  (slug suggestion: `touchdown-report-card`). Play-test limitation: preview_start "horizon" was
  declined and the browser pane was hidden (rAF ~1.5 fps), so the Designer only loaded the live
  site (setup + runway at KGCN) and could not fly. Builders/QA: if the pane is hidden, frame
  rate numbers from it are meaningless; say so in the PR rather than claiming a fly-test.
