# Horizon

An approachable browser flight-simulator prototype over real US terrain, flying
Oʻahu, Kauaʻi, the Grand Canyon, Lake Tahoe, the Tetons, Canyonlands and
Mount Rainier.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Controls

- `W` / `S`: pitch
- `A` / `D`: roll
- `Q` / `E`: rudder left / right
- `↑` / `↓`: throttle
- `F` / `V`: extend or retract flaps
- `G`: landing gear (it stays down while the wheels are on the ground)
- `B`: speedbrake in the air, wheel brakes on the ground (airbrakes on the glider)
- `T`: release the tow (glider)
- Helicopter: `W` / `S` forward and back, `A` / `D` slide left and right, `Q` / `E` turn, `↑` / `↓` collective (climb and descend); no flaps or brakes
- `C`: cockpit/chase camera
- `L`: landing light on or off (dusk and night only)
- Drag: look around (chase orbits the aircraft, cockpit turns your head)
- Cockpit view: hold `←` / `→` to glance left or right, `U` to glance up, `I` to look down at the instruments, `N` to look at the nearest runway (release to come back), `X` to centre the view; a gamepad's right stick looks around. `Page Up` / `Page Down` and `Home` / `End` move the seat up, down, forward and back (remembered on this device)
- Altimeter setting (C172): `[` / `]` turn the Kollsman knob (the dial and the PFD baro readout follow)
- `P` or `Esc`: pause
- `R`: rewind five seconds
- Sound: on/off in the pause menu (remembered between visits)
- `K`: pre-flight checklist (3-6 items per aircraft, each ticked from the real state); also in the pause menu
- `Enter`: next step of the optional cold start (Pause menu "Start-up · Skip / Cold start", Skip by default)
- Camera feel: pause menu, off by default. Adds a little head sway with G-load, a touchdown bump, engine buzz, storm buffeting, and a touch of speed in the chase view's lens. Camera only; it never changes the flight

Flight school lessons use the same controls; on a touch device the instructor
names the on-screen buttons instead of keys.

### Touch

On a touch device the keyboard legend is replaced by on-screen controls: a pitch
and roll pad on the left, and throttle, flaps, gear and brakes on the right.
Rudder has no button of its own; on the ground the roll input also steers the
nosewheel, which is what it is needed for.

**Tilt device** swaps the left-hand pad for the device's own orientation sensor.
The angle you are holding the device at when you enable it becomes level, so it
works lying flat on a table or propped up on your lap; **Set level** re-zeroes it
from wherever you are now, and rotating the device re-zeroes it automatically.
Tilting roughly 28° from neutral in either axis is full deflection. iOS asks for
motion-sensor permission the first time, which is why the button has to be
tapped rather than gyro being on by default.

## Current scope

The playable prototype includes five aircraft, from a Cessna 172 to an F-35A,
seven flyable areas — Hawaiʻi, the Grand Canyon, Lake Tahoe, Grand Teton, Moab,
Mount Rainier and San Francisco Bay — with twenty-one airfields between them and every paved runway
selectable
as a departure, runway and airborne starts, selectable fuel loads with
per-aircraft capacities and consumption, simplified assisted flight physics,
graded landings and crashes, cockpit and chase views, live telemetry, pause,
rewind, runway reset, and synthesised sound. Famous places are named as you fly past them: each
area lists eight to eleven landmarks in `src/landmarks.js`, and each one is
called out once per flight, below 8,000 ft and never low near a runway.

**Air start** drops you straight onto each area's hero line, trimmed for level
cruise so it holds height and speed hands off: off Waikīkī heading for Diamond
Head, over the South Rim at Grandview Point, up Jackson Hole beside the Grand
Teton, across Lake Tahoe toward Emerald Bay, past Mount Rainier's summit, and
above the Colorado at Dead Horse Point. Pick any other departure and Air start
puts you 2,600 ft above that airport instead. Poses live next to each area's
`blurb` in `src/main.js` (`scenic`); each was checked against the baked
elevation model for at least 1,000 ft of clearance.

**Flight school** (the second tab above the setup title) teaches the basics in
eight short lessons, all in the Cessna 172: (1) takeoff to 500 ft, (2) climb to
3,000 ft and hold it for 15 seconds, (3) a left turn to 350 and a right turn to
170, rolling level after each, (4) find your way: from Pearl Harbor, use the
Nav map to fly to Diamond Head and pass when its landmark callout appears,
(5) land it: a three-degree approach to Honolulu 08L with a light cue for
glidepath, speed and the flare, passing on a safe touchdown on the runway,
(6) go around: on short final the instructor calls "Runway not clear", and the
answer is full power and a climb to 1,000 ft above the ground, (7) crosswind:
the same approach in a gentle steady wind (lesson-only), landing near the
centreline, and (8) the checkride: take off from Kalaeloa, fly to Honolulu and
land with no cues. Passing the checkride awards the Student Pilot wings, shown
on the setup screen. An instructor line under the top bar says what to do next
and a small ring fills as you close on the goal. Pass and you get your time
with Next lesson / Fly again / Free flight from here; miss (touching back
down, a bank past 45°, a hard landing) and you get the reason and an instant
retry, and a crash offers "Try lesson again" first. Ticks, best times and the
wings are kept in this browser (`horizon.school.v1`). Lessons 2 to 4 start
trimmed for level flight, so hands off the aircraft holds its height and speed;
lessons 5 to 7 start on final. The landing cue and the wind exist only inside
lessons: free flight is unchanged and nothing is locked. Lesson definitions and
goal checks live in `src/school.js`.

**Missions** (the third tab) are flights with a reason to go somewhere: a few
dozen across Hawaiʻi, the Grand Canyon, Grand Teton, Tahoe, Rainier, Moab and
San Francisco Bay.
Each card shows the pitch, area, aircraft, light setting and your best stars.
Choosing one brings its area in, and the mission sets its own aircraft and
time of day (a dusk delivery, two golden-hour flights, a TBM tour and
delivery, and an Icon A5 bush strip among them).

- **Sightseeing tours** chain four of the area's landmarks. The instructor strip
  gives the next stop, its distance and bearing, and the Nav map draws a ring
  at the stop with a dashed line from you. Pass within 1.5 km, in order. Stars:
  finish (1), finish within par time (2), never spend more than a moment under
  500 ft above the ground (3).
- **Deliveries** start on a runway, say what the job is over the radio, and
  end with a landing at another airfield (in the same area) on the named
  runway. Stars: landed safely (1), good landing — first 3,000 ft, near the
  centreline, under 300 ft/min (2), within par time (3). A landing at the
  wrong field, or a hard one, is a retry rather than a star. The final-approach
  cue from lesson 5 appears within 6 km of the destination.
- **Emergency training** (`type: "engineout"`, listed under its own heading on the
  Missions screen) puts you at 700 to 4,000 ft above the ground on a scripted
  scenario. At a moment the game picks inside the mission's window (seeded when a
  daily flight uses one) the engine quits: the sound winds down through the usual
  engine-off path, the propeller windmills, the fuel gauge goes red and an "Engine
  failure" caption appears. The goal is to pick a landing site and put the aircraft
  down. Eight scenarios on the C172 and the TBM cover a runway in reach, only
  fields, a runway you can only just make, rough country, and a low "turn back"
  trap right after takeoff; a glider variant is always engine-out and asks for a
  spot landing. The coaching line gives best-glide speed (80 kt C172, 105 kt TBM,
  55 kt glider, taken from each aircraft's own drag model, so they differ from the
  real aircraft's handbook numbers). With **Landing assist** on, the strip also
  names the nearest reachable site and its distance (glide range is height times the
  glide ratio, with a 20% margin), the Nav map marks it, and a speed chip shows
  fast, good or slow against best glide. Stars: walked away (1), came down on a
  runway or flat open ground (2), touchdown under 300 ft/min (3). A crash shows the
  usual crash panel with its cause.

Finishing shows a result card in the flight-school style: stars with what earned
them, your time and best, and Next mission / Fly again / Free flight from here.
Crashing or missing offers the instant retry ("Try mission again" first). The
flight log on the Missions screen lists every mission flown with its stars and
best time, kept in this browser (`horizon.missions.v1`). Nothing is locked and
free flight and Flight school are unchanged. Missions are plain data at the top
of `src/missions.js`: add an object and it appears in the list.

### Sound

Every sound is generated in the browser with the Web Audio API (`src/sound.js`),
so there are no audio files to download or license. Each aircraft class has its
own engine voice that follows the throttle with that engine's spool lag: a
pulsing harmonic stack for the C172 and A5 pistons, turbine whine over propeller
thrum for the TBM, and filtered-noise roar with a spool tone for the A380 and
F-35 (whose afterburner adds a deep rumble above 85 % throttle). Wind rises with
airspeed, the wheels rumble on the runway, touchdowns chirp (or splash on water),
a stall warning sounds within about 8 % of the stall, and the gear and flap
motors hum while they move. A crash sounds like what you see: an explosion when
the aircraft is destroyed, a crunch and scrape when it is wrecked in one piece,
and a heavy splash on water; Rewind and Restart cut it short. The cockpit view hears it all through a low-pass.
Audio starts on the **Start flight** click, never before, and is silent while
paused, once a crash has played out, in a background tab and back at flight setup.

The simulation uses a consistent physical scale of one Three.js world unit per ten metres. Terrain dimensions, elevations, aircraft, runways, movement speed, cameras, ground clearance, and altitude telemetry all use this convention.

The world code deliberately has no Cesium dependency.

### Areas

Setup starts with the area, and the rest of the form — departure, aircraft,
fuel — follows from it. All six areas on the list are flyable. The machinery for
an area that is not still exists — it swaps the copy and the preview, disables
the departure picker, and washes the preview out rather than leaving it circling
Oʻahu under someone else's name — because the next one added will need it before
its scenery is baked.

**Each area is its own world.** The Colorado Plateau is four thousand kilometres
from Oʻahu, far enough that a shared frame would spend the precision a float32
position attribute has to spare, and there is nothing to fly between them
anyway. So every area is centred on its own origin and only one is resident at a
time: choosing one tears down the previous area's terrain, imagery, airfields
and navigation map before building the new set. That is also what lets an area
decide whether it has a sea at all.

Every area on the list is inside the coverage of the same public-domain USGS
sources the Hawaiʻi pipeline already uses, so adding one is a data job rather
than a plumbing job: bake its DEM, orthoimagery and airfields with the scripts
in `scripts/`, then fill in `terrains`, `airports`, `airfields`, an `orbit` for
the setup camera and an `air` palette on its entry in `REGIONS`, and set
`built: true`.

#### Areas without a coast

Hawaiʻi ends at a coastline and the ocean shader takes over. The Grand Canyon
ends in mid-desert, and from the runway at Tusayan the southern edge of the
survey is only ten kilometres away — close enough to watch the world stop. Three
things differ for an area with `sea: false`:

- The ocean plane, the shore-distance field and the shore apron are all skipped.
- **A second, coarser terrain mesh carries the ground to the horizon.** The
  first attempt was a skirt — the boundary ring scaled outward at unchanged
  heights — and every version of it looked like what it was. Real ground is both
  simpler and better: a 220 × 220 km mesh at 500 m samples, reaching a hundred
  and ten kilometres out, which the haze closes over long before it ends. It
  costs under a megabyte, because the 3DEP image service resamples on request
  rather than making you download sixteen more one-degree tiles. Areas tagged
  `far: true` are drawn but never flown: the navigation map ignores them, and
  `sampleTerrain` prefers the fine mesh wherever it has an opinion.
- Sky, haze and cumulus base come from the area. Cloud altitude matters more
  than it sounds: the field is tuned for a sea-level island, and left alone it
  sits *inside* a canyon whose rim is already two kilometres up.

#### Mosaic seams

NAIP is flown per state, so an area straddling a state line gets two exposures
butted together. Lake Tahoe and Grand Teton both do: the California/Nevada line
runs down the middle of one, the Wyoming/Idaho line eight kilometres in from the
edge of the other. Moab and Mount Rainier need none of it — their boxes sit
wholly inside one state, so each mosaic is a single exposure and the area simply
declares no seam.

Nothing about the step can be assumed. Nevada is *brighter* than California;
Idaho is *darker* than Wyoming. Nor can it be taken from block means, because
the land genuinely differs across a border — measuring Tahoe in 2.6 km blocks
reports anything from 25 to 70 levels depending on where the blocks fall, most
of it the Carson Range rather than the camera. So the runtime reads it as a
discontinuity instead: for each row of the mosaic, the median of a short run
either side of the line, then the median of those differences. Short runs keep
the land comparable and the medians reject the rows where it is not. An area
declares only *where* its line is; `measureSeamOffset` reads *how big* off the
photograph at load, which is a few hundred thousand pixels of one canvas.

Two things about the correction. It is a **subtraction, not a gain**: the two
sides differ in mean by thirty-odd levels while their standard deviations match
within ten percent, so the exposure is offset rather than scaled, and a gain
matching the means would flatten one side's contrast by a third. And **both
sides move**, each in proportion to how much of the frame the other covers. A
seam near the middle splits the correction roughly evenly; Grand Teton's, with
86% of the box on the Wyoming side, brightens Idaho most of the way and barely
touches Wyoming. Correcting only one side would have dragged the whole scene to
whichever exposure happened to be on the smaller side of the line.

It is applied in the shader, feathered over 600 m, in gamma space because that
is where the offset was measured — and to the airfield insets too, which lie
wholly on one side and so have no step of their own to read.

What is left afterwards at Grand Teton is not an error: farmland in Teton Valley
stops at the state line because land use does, and no exposure correction should
remove that.

Not handled: horizontal seams. The Grand Canyon's far mosaic has one at the Utah
line along its northern edge, which sits beyond the fog.

An inland area can still have water. Lake Tahoe is not a sea — it sits at
1,897 m — so it gets no ocean plane, and it is not photographed either: NAIP is
flown per state and per swath, and the lake arrives as vertical scan banding, a
hard exposure step down the California/Nevada line through the middle of it, and
a scatter of glare blooms, all draped on a perfectly flat surface with nothing to
distract from any of it. The survey is what identifies the water instead — a lake
is the one part of a mountain DEM that is exactly level — so fragments within a
couple of metres of `waterLevelM` are shaded as a calm alpine surface rather than
textured. Grand Teton gets the same treatment for Jackson Lake.

Take that elevation from the survey and not from the map. 3DEP reports Tahoe at
1897.89 m across sixty-five thousand samples, and being one metre out is enough
to put the shallow-water ramp across the whole lake. Jackson Lake is worse: the
map says 2064 m at full pool, the survey says a dead-flat 2055.5 m over
seventy-six square kilometres, because the reservoir was drawn down when it was
flown. Eight and a half metres out would have missed the lake entirely.

Two grids meeting need care in both directions. Triangles of the coarse mesh
whose corners all fall inside the fine one are dropped, which leaves the survivors
overlapping by up to a cell rather than leaving a half-kilometre crack of open
sky; a polygon offset settles which is drawn in the overlap. And because a 500 m
sample cannot follow the Kaibab escarpment, the two disagreed about the ground by
up to three hundred metres at the boundary, so the overlap floated above the fine
mesh as a grey shelf. Coarse vertices inside the fine mesh's box therefore take
the fine mesh's height, which puts the seam on one surface.

### San Francisco Bay

The seventh area: the Golden Gate, Alcatraz, the Bay Bridge and a Financial
District skyline, from the Marin Headlands to Mount Diablo. It is a sea area like
Hawaiʻi (ocean plane, shore distance, seabed), with a far mesh of Northern
California around a 70 × 100 km detail mesh at 88 m. Airports: KSFO (four
runways), KOAK, KSQL and Gnoss Field (KDVO); hospital pads for rescues.

The set pieces are not in the elevation data. `scripts/build-bay-scenery.mjs`
bakes OpenStreetMap bridge lines, Alcatraz and about 700 downtown footprints to
`public/scenery/sf-bay-scenery.json` (about 0.2 MB), and `src/bay-scenery.js`
builds the Alcatraz and skyline footprints, with hand-modelled Transamerica,
Coit and Sutro towers. The Golden Gate and both Bay Bridge spans now use the
[detailed landmark bridge models](docs/bridges/README.md), with mapped tower
centres, distinct tower architecture, cables, deck trusses and two geometry
levels for close passes and distant views. The skyline thins with Graphics quality,
tallest blocks first. Rebuild with
`node scripts/build-area-terrain.mjs sf-bay`, `node scripts/build-airports.mjs sf-bay`,
`node scripts/build-imagery.mjs sf-bay` (set `RESUME=1` to skip images already
baked after a service timeout) and `node scripts/build-bay-scenery.mjs`.
Data: USGS 3DEP, NAIP, OurAirports and © OpenStreetMap contributors. The area adds
about 20 MB (DEM 4.4, airports 0.9, imagery 15, scenery 0.2), loaded only when the
area is chosen. 
**Karl, the fog.** San Francisco has a sixth weather, **Fog**, offered only in
its own area (a preset with `areas: ["sf-bay"]`; anywhere else it is Clear). It
is the same cloud-deck machinery as Overcast: six thin stratus layers just above
the water, tops at about 170 m so the 227 m bridge towers and the Marin hills
stand clear, with a `bank` that masks the deck to a circle off the Gate so there
is clear air inland. The tops take the colour of the low sun, gold at golden
hour. Six SF missions use the existing model: *Golden Gate to the Rock* (a tour
in the fog at golden hour), *Mount Tam to Mount Diablo*, *Parcel to Gnoss
Field*, a *Night arrival into San Francisco*, a helicopter rescue off Alcatraz
and a *Follow the leader* across the Gate. The Sutro Tower, Lands End labyrinth
and Hawk Hill discoveries are in the Atlas.

### New York Harbor

The eighth area: Lower Manhattan and Midtown, the Hudson and East River, Brooklyn
and Queens, Staten Island, Jersey City and the Verrazzano Narrows, in a 51 × 50 km
detail mesh at 70 m with a far mesh of the Mid-Atlantic coast. A sea area like San
Francisco. The ground is flat, so the look comes from buildings, bridges and water;
3DEP reads 0 to 2 m over tidal flats and marsh, which the sea plane would swallow,
so the terrain bake lifts everything above the waterline by 1.5 m (`landLift` in
`scripts/build-area-terrain.mjs`). Airports: KJFK (four runways, water approaches),
KLGA, KEWR and KTEB; the Downtown Manhattan and East 34th Street heliports and three
hospital pads are helipads, so a helicopter can start on or fly to them.

**Buildings.** About 112,000 OpenStreetMap footprints under 60 m, baked with
`node scripts/build-osm-land.mjs new-york all` (`MIN_AREA=40 RESUME=1`) as rectangles
with real heights where OSM has them, streamed in 1 km tiles by `src/buildings.js`
within the Graphics reach (High 4 km, Medium 2.8 km, Low 1.5 km with part of the
small fill dropped). Everything 60 m and over (1,600 towers, tallest 472 m) is the
skyline's job: `scripts/build-ny-scenery.mjs` bakes those footprints and the bridge
axes to `public/scenery/new-york-scenery.json`, and `src/new-york-scenery.js`
extrudes them as two merged meshes with a window facade whose panes are lit at night.
It also builds the six bridges (Brooklyn, Manhattan, Williamsburg, Queensboro,
George Washington, Verrazzano) from the real axes with published span and height
figures, using the [landmark bridge models](docs/bridges/README.md). Other landmarks include the
Empire State, Chrysler and One World Trade crowns, the Unisphere, the Little Red
and Robbins Reef lighthouses, Yankee Stadium and the Intrepid.

**[Statue of Liberty](docs/new-york/liberty.jpg).** The [sculpture](docs/new-york/liberty-detail.jpg),
pedestal and [Fort Wood](docs/new-york/liberty-aerial.jpg) share a pair of
[credited models](public/models/CREDITS.md). The 5,196-triangle model loads
with New York. Within 3.5 km, `src/liberty.js` starts loading the textured
143,616-triangle model for passes inside 1.8 km. The monument retains the
1.5× scale for visibility from the Hudson. At [dusk](docs/new-york/liberty-dusk.jpg)
the floodlights come on and the flame brightens. The rest of Liberty Island,
Central Park and Governors Island use the orthophoto.

**Flying it.** Scenic air start over the Statue of Liberty heading up the Hudson;
six missions (Hudson River tour, Skyscraper tour, KTEB to KJFK delivery, night
arrival into LaGuardia, helicopter transfer from the Downtown heliport to
NewYork-Presbyterian, and a Follow the leader line up the Hudson). The Atlas has
three hidden discoveries: the Unisphere, the Little Red Lighthouse and Robbins Reef
Light.

**Helicopter spool-up.** After a cold start the rotor idles at 50%. Pulling
collective now spools it to flight speed at a steady 9% per second (about five
seconds) before the machine will lift, and the rotor sound follows the rising speed.

**Size** (loaded only when the area is chosen, gzipped where the host compresses):
terrain 2.0 MB, airports 0.28 MB, roads and buildings 1.5 MB, scenery 0.08 MB, and
orthoimagery 16.6 MB of JPEG (the ground at 12 m per pixel and four airfield insets),
about 20.5 MB in all. Data: USGS 3DEP, NAIP, OurAirports and © OpenStreetMap
contributors (ODbL 1.0).

### New York polish

- **City ground.** The 12 m orthophoto turns to a grey wash at a few hundred metres, so
  the ground shader (`src/ground-detail.js`) has an *urban* mode (New York and San
  Francisco): over built-up pixels it lays a block grid of dark asphalt streets and
  individually toned lots (grey, tan, slate), lightly sooted, fading out beyond about
  2 km, turned to Manhattan's 29 degree grid in New York. Parks stay as photographed.
  Street trees are denser (profile density 0.9). Before and after: `docs/ny-polish/`.
- **Midtown frame rate.** Far buildings (beyond 40% of the Graphics reach, with a
  hysteresis band) are rebuilt as a thinner, flat-roofed set; the skyline towers use a
  Lambert material with lit windows (was standard PBR); the four airports' meshes are
  hidden beyond 13 km (their lights stay on). New York only. Measured on this Mac (High,
  2000 x 1120 px, 3 s medians, two passes, main vs this branch): Midtown 1,300 ft
  60.3 to 61.2, Downtown 58.5 to 60.9, Midtown 500 ft 55.4 to 57.4, Midtown night 62.0
  to 62.2, Uptown 64.4 to 65. This machine was already near 60 in Midtown; the M1 drop
  QA saw (45 to 55) did not reproduce, so the gain is a modest 1 to 2.5 fps, with most
  of the cost at 500 ft in the ground and near-building fill rather than in geometry.
- **Daily Flight.** From 2026-12-19 the area comes from a seeded shuffle that deals every
  area once per cycle of N days, never the same area on consecutive days (a cycle will
  not open with the area the last one closed on). Over 120 dates each of the 8 areas gets
  15. Dates before that keep the old draw, so flights already flown and streaks are
  untouched; the same date still gives the same flight for everyone. Glider flights
  only occur in areas with soaring; in the others that day's roll becomes a tour or
  delivery.
- **Helicopter night panel.** The Utility Helicopter's dash carries five live backlit
  dials (airspeed, altitude, rotor %, torque %, vertical speed) using the same
  spring-damped gauges as the Cessna, dimmed and warmed at night.
- **Tahoe at dawn.** New mission *Dawn above the mist* (Morning light, Valley fog).

## Scenery data

All three datasets are built offline into `public/` and loaded as static files at
runtime. Each build script is independent and safe to re-run.

| Command | Source | Licence | Output |
| --- | --- | --- | --- |
| `npm run terrain:build` | USGS 3DEP seamless 1/3 arc-second DEM | Public domain | `public/terrain/` |
| `npm run terrain:grandcanyon` | USGS 3DEP seamless 1/3 arc-second DEM | Public domain | `public/terrain/` |
| `npm run terrain:area <id>` | USGS 3DEP elevation image service | Public domain | `public/terrain/` |
| `npm run airports:build` | OurAirports runways · OpenStreetMap structures | Public domain · ODbL 1.0 | `public/airports/` |
| `node scripts/build-osm-land.mjs <area> [roads\|buildings\|rivers\|all]` | OpenStreetMap roads, railways, rivers and building footprints (via Overpass) | ODbL 1.0 | `public/land/` |
| `npm run imagery:build` | USGS NAIP Plus orthoimagery via The National Map | Public domain | `public/imagery/` |

`terrain:build` needs four source GeoTIFFs in `data/raw/`: two for Oʻahu and two
for Kauaʻi, which crosses 22° N. `terrain:grandcanyon` needs two more, either
side of 36° N. Raw elevation tiles are ignored by git and can be downloaded
directly from the official USGS staged products:

```bash
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n22w158/USGS_13_n22w158.tif -o data/raw/usgs-n22w158.tif
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n22w159/USGS_13_n22w159.tif -o data/raw/usgs-n22w159.tif
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n22w160/USGS_13_n22w160.tif -o data/raw/usgs-n22w160.tif
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n23w160/USGS_13_n23w160.tif -o data/raw/usgs-n23w160.tif
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n36w113/USGS_13_n36w113.tif -o data/raw/usgs-n36w113.tif
curl -L https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n37w113/USGS_13_n37w113.tif -o data/raw/usgs-n37w113.tif
```

The Colorado Plateau tiles are around 400 MB each, against 40–60 MB for the
Hawaiʻi ones: an island tile is mostly ocean, and ocean compresses to nothing.

Four of the six areas come from `terrain:area`, which needs nothing in
`data/raw/`; new ones belong there rather than in a tile reader — it holds one config block per area and builds both that
area's meshes. Four one-degree tiles for a box like Tahoe's would be 1.6 GB of
download, every byte of it resampled straight back down to eighty metres; the
3DEP *image service* does that resampling server-side, so the same ground — both
the detail mesh and its far mesh — arrives in two requests totalling about
thirty megabytes. The catch is the same one the imagery builder hit: the request
has to be made on a pixel grid whose aspect matches the box measured in degrees,
or the service quietly widens the box until it fits. Both builders now ask for
the response metadata first and fail if the extent came back rewritten.

The airport and imagery builders take an optional area id — `node
scripts/build-airports.mjs grand-canyon` — to rebuild one area without touching
the others' committed data.

Within Hawaiʻi, Oʻahu is the projection origin and Kauaʻi is a separate mesh
centred 175.2 km northwest of it, so both islands retain roughly 140 m terrain
samples without filling the inter-island ocean with a million-vertex rectangle.
The Grand Canyon is a 70 × 62 km mesh on its own origin at roughly 91 m samples
— finer than the islands, because a canyon is all edges and the rims go to mush
at 140 m. It is also read three times finer than that and box averaged down,
since a straight bilinear decimation point-samples those edges into a staircase.
`terrain:grandcanyon` writes a second, coarse mesh alongside it: see *Areas
without a coast* for why, and note it comes from the 3DEP image service rather
than the raw tiles, so that step needs the network. The airport and imagery builders fetch their source data over the
network.

### Airports

Runway geometry comes from surveyed threshold coordinates, so the paved runways
at PHNL, PHJR, PHDH, PHLI, PHPA, KGCN, KTVL, KTRK, KMEV, KCXP, KJAC, KDIJ, KCNY,
UT53, KPLU, 55S and 39P sit at their true positions, lengths, widths, and
headings. A runway OurAirports carries
without any threshold coordinates — usually an unpaved glider strip, such as
Minden's 12G/30G — is dropped rather than placed at a guess: projecting a
missing coordinate puts it a thousand kilometres off the airfield, which then
drags the imagery inset's bounding box out with it. Each surface is painted at build time
into a single canvas texture at two pixels per metre — threshold bars,
designation numerals, centreline, aiming points, touchdown-zone groups, side
stripes, displaced-threshold arrows, and rubber deposits — following FAA advisory
circular 150/5340-1. Edge, centreline, threshold, PAPI, and approach lighting are
drawn as one point cloud per field. Terminals, hangars, the control tower, and
the apron and taxiway network are extruded from OpenStreetMap footprints.

Airfields are graded onto a flat pad at their published elevation. The mask is
rasterised once per field and sampled by both the terrain mesh and the flight
model, so the ground you see and the ground you roll on cannot disagree. This is
what puts PHNL's Reef Runway on a causeway: the 1/3 arc-second DEM samples that
coral platform as open ocean, which previously left the runway half underwater.

### Flight model

Longitudinal motion is a point-mass model rather than a throttle-to-speed
mapping. Speed comes from thrust, drag and the component of gravity along the
flight path; the flight path angle is curved by whatever lift is left over after
holding the aircraft's weight. Two consequences matter in the cockpit: closing
the throttle is a **glide**, not a car coasting to a stop, and pointing the nose
down **descends and builds speed** instead of mushing along at altitude.

Each aircraft's constants are derived from the numbers already quoted for it, so
handling stays tied to the published figures — the lift constant from the stall
speed (at the takeoff speed with the wing at maximum lift it can just hold
itself up), drag from the top speed (at full throttle in level flight, thrust
and drag balance there). Angle of attack is the difference between where the
nose points and where the aircraft is actually going, which is what makes the
wing stop working when it is dragged too far off the flight path.

Two deliberate concessions to it being an assisted sim: part of the extra lift a
real pilot would pull in through a bank is added for you (steep banks still
descend), and the load factor is capped so an abrupt pull cannot generate
absurd g.

### Fuel

Fuel is selected before departure as a percentage of the aircraft's published
capacity. The setup screen translates that percentage into the aircraft's native
quantity and shows a cruise-power endurance estimate. In flight, consumption
follows throttle position from idle flow to maximum-power flow. At zero usable
fuel, thrust and powered propeller/jet effects stop and the aircraft continues as
a glide.

| Aircraft | Modelled capacity |
| --- | ---: |
| Cessna 172S | 53 US gal usable |
| Daher TBM 930 | 291 US gal usable |
| ICON A5 | 20 US gal usable |
| Airbus A380 | 320,000 L maximum |
| F-35A | 18,498 lb internal |

Fuel is included in rewind snapshots. Resetting to the runway restores the fuel
load chosen for that departure rather than filling the tanks automatically.

### On the ground

`A` / `D` steer rather than bank once the wheels are down. The undercarriage
holds the aircraft level, so commanding roll on the runway used to dig a wingtip
into the tarmac and write the aircraft off; now the ailerons still deflect with
the stick but the aircraft yaws instead. Steering is modelled as a wheel held at
an angle carving a fixed radius, so yaw rate follows ground speed — slow but
tight while taxiing — and the deflection washes out with speed, because a tiller
that stayed fully authoritative at rotation speed would simply swerve the
aircraft off the runway.

Two things have to be true for that to work, and both were bugs:

- **Resting contact counts as contact.** An aircraft parked exactly on its
  wheels has zero penetration, and a strict "is it penetrating" test called that
  airborne — which handed lateral input straight back to the ailerons.
- **Wheels follow the surface down as well as up.** Pavement is drawn proud of
  the earth around it, so an aircraft that could only ever be lifted climbed off
  the runway edge and was again reported as flying. It now settles too — but
  only while descending or level, so a climbing aircraft is never pulled back
  and can still fly off the runway.

### Looking around

Dragging works in both views, but they are not the same gesture. In chase you
swing the camera around the aircraft, and it drifts back behind the tail five
seconds after you let go. In the cockpit you turn your head: the line of sight
is rotated about the eye in **body axes**, so "left" means the left window
whatever attitude the aircraft is in, and the horizon stays level as you look.
Pitch is applied about the lateral axis before yaw about the vertical — the same
order a head turns — and both are clamped short of vertical, where `lookAt`
would gimbal.

The cockpit view is **held** where you leave it rather than recentred on a
timer. On final you want your eyes on the runway through the side window, and
having the view swing forward again on its own is the opposite of useful. It
returns to centre when you change camera or aircraft.

### Undercarriage

The gear swings rather than popping, and the retraction geometry is derived from
the model rather than authored per aircraft: each unit pivots about the top of
its own leg, the forward-most unit folds forward and the rest fold inboard,
which is what nearly every retractable aircraft does. That means a new aircraft
gets a working animation for free. Cycle times are per type — 6 s for the F-35,
7 s for the TBM, 14 s for the A380 — and the HUD reads `Transit` in between.

The belly contact point rides up as the gear stows, so a gear-up arrival strikes
the fuselage rather than a wheel that is no longer hanging there.

Flaps run out the same way. `F` and `V` select a detent; the panels travel to it
at a fixed rate — 5 s across the range for the F-35, 18 s for the A380's very
large flaps — and both the geometry and the aerodynamics follow where the panels
actually are, not what was selected. Lift and drag therefore arrive as the flaps
extend rather than the instant a key is pressed, and the HUD shows the deflection
sweeping toward the detent. The F-35's leading-edge flaps track the trailing
edge, as they do on the aircraft.

Two heights have to agree for the wheels to sit on the ground rather than in it.
Airfield pavement is **drawn** 0.3 m above the graded earth to keep it out of
the depth buffer, so the flight model has to add that back — otherwise an
aircraft rolls buried to the axles in a runway it is visibly sitting on. The
aircraft is then placed on its own tyres at start rather than at a fixed
clearance, since an A380's undercarriage holds it four times higher off the
tarmac than a light aircraft's.

### Slowing down

Closing the throttle is not how an aircraft loses speed — a clean airframe just
keeps what it has, and pointing the nose down to descend trades altitude
straight back into speed. Speed is shed with **drag**, so gear, flaps and the
speedbrake each add a parasite term on top of the clean figure the published top
speed already calibrates. Measured, holding level with the throttle closed, from
450 kt to 180 kt:

| | Clean | Speedbrake | Gear + full flap + speedbrake |
| --- | --- | --- | --- |
| F-35A | 124 s | 78 s | **53 s** |
| A380 | 44 s | — | **17 s** |

The F-35 is the slowest to slow: it is a clean, low-drag airframe, and that is
the correct behaviour rather than a missing brake. The A380 is draggier at any
given speed, which is why it bleeds energy so much faster.

On the ground the wheels take over — rolling resistance always, brakes on
demand. An A380 touching down at 140 kt stops in 581 m with the brakes and rolls
4 255 m without them.

Turn rate is not a tuned number — it falls out of the model, and measures within
2% of the coordinated-turn relation ω = g·tan φ / V at every speed and bank
tested. The practical consequence is that **speed, not control input, is what
governs how fast an aircraft comes round**: an A380 needs 75 seconds for a
180° turn at 467 kt and 29 seconds for the same turn at 179 kt. That is the real
aircraft's behaviour, not a limitation of the sim. What each aircraft can bank
to is a per-aircraft limit, and it is the only real lever on turn rate:

| Aircraft | Max bank | Reasoning |
| --- | --- | --- |
| C172 · TBM · A5 | 41° | A standard steep turn |
| A380 | 46° | 1.4 g against a 2.5 g airframe; autopilots hold 25-30°, hand-flown goes further |
| F-35A | 77° | About 4.5 g, the sustained turn it is actually flown at |

### Attitude

An aircraft's attitude is yaw, then pitch, then roll, each about the body axes
left by the one before — Euler order **YXZ**. Three's default is XYZ, which
applies pitch about the *world* X axis instead. Pointing north the two agree, so
the mistake hides; on any other heading pulling back rolls the aircraft as much
as it pitches it. Measured against the wing line with the old order: on 045°,
twenty degrees nose-up induced 14° of bank, and nose-down induced 14° the other
way; on 090° it was a full 20°. PHNL's runway 08L points 080°, so almost every
flight started in the worst of it. The order is now set once on the airframe,
where the three places that write attitude cannot miss it.

### Aircraft

The C172, TBM 930, F-35A and A380-800 are modelled in detail; the A5 is still a
placeholder. The three newest are built in metres with `modelScale` converting
straight to world units, so their dimensions can be read against the published
airframe and checked in-sim.

All four fly as downloaded models rather than built geometry, which buys a
far better airframe and a genuinely good interior than hand-extruded primitives
ever would. The built versions stay in the tree and fly until the download
lands.

The **C172S Skyhawk** was the first: a G1000 panel with legible displays, a full
radio stack and standby instruments.

> "FREE Cessna 172SP" ([skfb.ly/pwATP](https://skfb.ly/pwATP)) by NLM is
> licensed under [Creative Commons Attribution](http://creativecommons.org/licenses/by/4.0/).

Making it flyable took a little work, in `src/c172-glb.js`. Sketchfab's glTF
conversion strips object names — every mesh arrives as `Object_44` — and the
author worked with Blender's defaults, so the `.blend` is no better. Parts are
therefore identified by geometry: triangle count as a fingerprint, checked
against where the part sits in the airframe, since counts collide. A file that
does not match fails loudly rather than silently animating the wrong mesh.

Four things then have to be corrected:

- The model ships parked, with red tie-down straps running to concrete weights.
  Those come off by material.
- The glazing is authored fully metallic mid-grey, which mirrors rather than
  transmits — from the cockpit the whole world arrives dimmed and blue. It is
  retuned to behave like glass.
- Removing the straps leaves their hardware behind: the eyelets and shackles
  under each wing, plus a rod spanning the main gear track at axle height. All
  share the `Metal` material with parts worth keeping, so they come off by
  fingerprint through `PRUNE` rather than by material. The centroid half of the
  fingerprint earns its place here — one of them has two identically-sized twins
  down by the gear that have to survive.
- The propeller's painted tip stripes are a separate layer from the blades. Left
  as the file has them they hang in the air while the propeller turns
  underneath, so they are attached to the same pivot — and faded with the blades
  in the cockpit view, which needs the fade to accept a list rather than one
  mesh.
- **The model has one wing lift strut, on the left.** Every other asymmetric
  part comes as a mirrored pair; this one does not. Rather than build a
  replacement, the left strut is mirrored across the centreline, which matches
  its section, material and fittings exactly. Negating x reverses triangle
  winding, so the index is flipped to keep the faces pointing outwards.

Flaps, ailerons and elevator arrive as one object each spanning both wings, so
each is split down the centreline and hinged separately — ailerons in particular
have to deflect in opposite directions. The airframe is turned 180° to face the
sim's nose-along-−z, which would reverse every rotation applied inside it, so
each hinge hangs off a frame carrying the opposite turn. Its axes then line up
with the aircraft's and the rest of the sim drives it exactly as it drives a
hand-built airframe. The file resolves to 2.981 m per unit, giving 11.00 m span
and 8.61 m length against a real 11.0 by 8.28.

The hand-built exterior in `src/c172-exterior.js` remains as the fallback while
the model downloads.

The **A380-800** is a downloaded model too, in `src/a380-glb.js`, and it is a
different kind of problem. It came through Sketchfab's OBJ pipeline, which
merged the geometry by material: each of its 32 meshes is a material group
spanning the whole airframe rather than a part, so the C172's triangle-count
fingerprints have nothing to bite on. The material names did survive, and they
are descriptive, so parts are matched by material and checked against where the
group sits.

The file is titled "full interior hd" and means it: two decks of seats, bins and
linings running the length of the tube, 43k of its 127k triangles, none of which
is ever visible from the flight deck or from outside. Six material groups come
out, each checked against a box drawn inside the fuselage skin first — a group
that reaches outside it is left alone and warned about, so a replacement file
laid out differently cannot quietly take the roof off. `?keepcabin=1` puts the
seats back to check what a material covers before trusting it. What stays is the
flight deck, which is the reason to fly this model: eight display units, the
pedestal, the side sticks, all photographed rather than drawn.

The merge decides what can move. Wing skin, ailerons, flaps and spoilers share
one group, so the control surfaces stay where the file put them. The
undercarriage does come apart, because the legs stand clear of everything around
them: five units — nose, and a wing and a body unit each side — are carved out
by the box each stands in, splitting on triangle centres so nothing tears, and
hung on trunnions taken from the top of each leg. The wing units fold inboard
and the nose and body units fold forward, as the real ones do, and `prepareGear`
now leaves a hinge alone when the model brought its own. The whole airframe is
scaled from its span, giving 79.75 m by 72.4 m against a real 79.75 by 72.7, and
centred on the fuselage rather than the bounding box — the fin would otherwise
put the point it pitches about four metres up in the air.

The flight deck's own floor sits well above the seat pan, so the cockpit eye is
placed against the glazing instead: the windscreen runs a 71 cm band, and an eye
outside it looks at the roof lining or at the glareshield. Half a metre left of
the centreline puts the captain's displays ahead and the pedestal to the right.
`?inspect=a380` walks around this one the way `?inspect=1` walks around the
C172.

Since the parts have no names, finding the next one to fix means pointing at it.
`?inspect=1` parks the aircraft and hands the camera to a model viewer — drag to
orbit, scroll to zoom, hover to highlight, click to hide, shift-click to put
everything back. The panel lists what you have hidden as loader fingerprints,
and the copy button emits a `PRUNE` block ready to paste in. `?keepkit=1` is the
companion, leaving the ground equipment in place so a material can be checked
before it is trusted.

It earned its keep immediately. The strut had first been misidentified as an
open cabin door and swung 90° on a guessed hinge, which threw it out ahead of
the propeller — and, because it was no longer sitting where a strut sits, led to
the confident and wrong conclusion that the model had none, and to a pair of
built replacements. Clicking the offending mesh is what unpicked all of it.

The cockpit view sits 6° below level. Level put the panel off the bottom of the
frame; this is roughly the sight picture over a real glareshield, with the
instruments along the bottom edge and the horizon in the upper third.

The **TBM 930** is a downloaded model as well, in `src/tbm930-glb.js`.

> "Daher TBM 930" ([Sketchfab](https://sketchfab.com/3d-models/daher-tbm-930-ba21567b779040038081f084fc528a44))
> by helijah is licensed under [Creative Commons Attribution](http://creativecommons.org/licenses/by/4.0/).

Sketchfab's GLB for it merges every part that shares a material, which fuses
the flaps, gear legs, wheels and doors into two airframe-sized meshes. The
download also carries the author's original OBJ, which keeps all 155 parts as
named objects, so `scripts/build-tbm-model.mjs` converts that instead: one glTF
node per object, names intact. The names are French — `voletG`/`voletD` are the
left and right flaps, `profondeur` the elevators, `direction` the rudder,
`axe`/`roue`/`porte` the gear legs, wheels and doors — and the loader addresses
parts by name, so there is no fingerprinting.

No surface on this airframe hinges about a model axis: the wing has about 7° of
dihedral and some sweep, and the tailplane and fin more. Each hinge line is
measured from the forward edge of its surface at both ends, and the part hangs
from a frame turned onto that line whose other axes are the sim's, so the sim
drives it with the same `rotation.x` it uses on a hand-built flap.

The undercarriage is driven through `setGearPosition`. The mains fold inboard,
each wheel into the round bay the model has cut into the wing root, with the
fairing door on the leg closing the slot the leg drops through. The wing is only
20 cm deep there and the door stands 20 cm outboard of the leg, so the leg tops
do not work as trunnions — swung about them, either the tyre breaks through the
upper skin or the door stows well below the lower. The trunnion and angle were
found by searching both against the wing's surfaces, sampled from the model:
83°, about an axis just inside the wing. The nose leg folds aft into its bay,
and its two doors close under it in the last quarter of the cycle — and open
first on the way down. The whole airframe is scaled from its 10.74 m length;
the winglets make the span read half a metre wide.

The built TBM in `src/tbm930.js` stays as the fallback while the model
downloads, drawn at its own `builtModelScale`.

The **built A380-800** in `src/a380.js`, which flies until the download lands,
measures 73.3 m by 79.4 m against a real 72.7 by 79.75. What
identifies it is the cross-section rather than the planform, so the fuselage is
lofted from a double-bubble ovoid — the outer envelope of two overlapping deck
circles, the lower one wider and set low, which is what makes the aircraft look
bottom-heavy head on. Both passenger decks carry their own window line, drawn
into the skin texture: its axes run nose-to-tail and around the section, so a
deck's windows are a straight row of marks rather than something that has to be
placed one mesh at a time. Under it are all twenty-two wheels in the right
arrangement — a two-wheel nose unit, a four-wheel bogie under each wing and a
six-wheel bogie under the fuselage each side — plus flap track fairings, wingtip
fences, and four Trent-class nacelles with the inboard pair further forward on
the swept wing. Its flight deck is Airbus: eight display units, side sticks
rather than yokes, and four thrust levers on the centre pedestal.

The **F-35A** is 15.7 m long, 10.7 m span, 34° wing sweep, tails canted 25°. The shapes that make
it recognisable are modelled rather than approximated: the chine from radome to
wing root, the diverterless inlets with their compression bumps in place of
splitter plates, the sawtooth panel edges, and the gold indium-tin-oxide canopy.
Its cockpit has the panoramic display that replaces a conventional instrument
panel, a right-hand side stick, and no head-up display — on this aircraft that
job belongs to the helmet.

Handling limits are per-aircraft rather than hardcoded: load factor, roll
authority, control rate, and a ground pitch limit. That last one is
tail-strike protection. With an eight-metre tail arm, full nose-up authority on
the runway drags the tail before the wing ever flies, and full authority is
earned with airspeed rather than handed over the instant the wheels leave —
commanding thirty degrees at rotation speed is a departure, not a climb. Real
fly-by-wire limits rotation for the same reason.

Measured for the F-35A: rotation around 200 kt, through 20 000 ft inside 80
seconds, 976 kt in level acceleration against a 1 000 kt limit, and a sustained
turn of 16°/s at 300 kt for a 540 m radius. The A380 rests with its flight deck
7.7 m up, rotates around 220 kt and is through 9 600 ft in ninety seconds.

Aircraft are placed on the runway by their wheels rather than at a fixed
clearance, since an A380's undercarriage holds it four times higher off the
tarmac than a light aircraft's.

### Glider

The sixth aircraft is a single-seat sailplane: no engine, no fuel, long light
wings and a gentle stall. It glides at roughly 30:1 (about 0.8 m/s of sink at
50 kt) and `B` opens the airbrakes to steepen the descent for landing. Its one
wheel is fixed, so it lands on the wheel and skids; there is no gear-up wreck.

- **Tow launch** (the Runway start): a yellow tug and a visible rope pull you
  down the runway, through rotation and up to about 2 000 ft above the ground.
  A **Release tow · T** prompt appears there; release with `T` or the button, or
  the rope lets go on its own a little higher. The tug then dives away.
- **Soaring start** (the Air start): trimmed, in the air, no tow.
- **Instruments.** A variometer beside the view shows climb and sink (green up,
  amber down), and the cockpit panel has airspeed, variometer and altimeter.
  The variometer also beeps faster and higher as you climb and drones low when
  you sink. The wind-and-hiss sound replaces the engine.

Screenshots are in `docs/glider/` and `docs/soaring/`.

#### Lift

The glider flies on rising air, worked out from the weather and the terrain
(`src/soaring.js`). It costs a few height reads a frame and is applied to the
glider only; no other aircraft feels it.

- **Ridge lift.** Wind into a slope pushes the air up it: lift is about 0.85 ×
  wind speed × slope, probed a little downwind of the glider, fading over about
  400 m of height. Sinking air sits in the lee. It needs wind of about 5 kt or
  more, so it shows up in Windy (and weakly in Scattered), never in Clear.
- **Thermals.** One source per 3.2 km square, kept away from water, stronger
  over steep rock and over runways, and by area (Moab and the Canyon run hot,
  the Cascades and Hawaiʻi cool). They are strongest at midday and fade through
  morning, golden hour and dusk to nothing at night, and are zero under
  Overcast or Storm (Windy halves them). Core 2.8–5 m/s up to ~170 m across,
  ringed by gentle sink, leaning downwind with height and topping out at the
  cumulus base.
- **Cumulus on top.** Each thermal near you is capped with a puff at the cloud
  base. Follow the cumulus.
- **Vario.** The variometer includes the lift, so it shows what the air is
  doing and the tone rises in lift.
- **Hint.** The first time you meet lift a toast says "Lift!" and how to use
  it (once per browser, `horizon.soaring.v1`).
- **Soaring assist.** The pause menu's **Soaring assist · On/Off** (glider
  only, remembered) draws faint motes rising through thermals and along ridge
  lift near you.
- **Soaring start.** The Air start puts the glider on the windward side of the
  best ridge within 7 km when there is wind, otherwise a short glide from the
  strongest thermal nearby; at night or under cloud it falls back to a plain
  air start.
- **Tow.** The tow climbs at about 7 m/s, so it reaches release height in a
  little under two minutes.

#### Soaring missions

Three missions use the glider, each with its own weather and light:
**Teton ridge run** (Windy, stay aloft six minutes on the ridge),
**Canyon rim thermals** (Scattered, climb to 10,500 ft) and
**Island in the Sky cross-country** (Clear, glide 20 km to Dead Horse Point).
Stars: finish, then a 1,000 ft climb (ridge run) or par time (the other two),
then never close to the ground. Landing short ends the flight.

On a 390 px phone the telemetry row now wraps to two rows above the Nav map, so
the wind readout is no longer hidden behind it.

### Helicopter

The seventh aircraft is a light utility helicopter (`src/helicopter.js`): a bubble
cabin, a four-blade main rotor, a tail rotor and skids, with an exterior and a
cockpit view. It is a Free flight aircraft; the pause menu carries its handling
choice.

- **Controls.** `↑` / `↓` is the collective (climb and descend), `W` / `S` leans
  it forward and back, `A` / `D` slides it left and right and `Q` / `E` turns the
  nose. Touch sticks map the same way.
- **Stabilised** (the default) is a velocity-command system: the cyclic asks for
  a speed (up to 100 kt forward), the collective for a climb rate, and letting go
  of everything holds the hover, with a little drift in strong wind. There is a
  gentle ground effect (the lower you are, the slower a descent it allows), so a
  let-go landing is always soft, and the pedals never spin you.
- **Manual** (pause menu, **Handling · Manual**, remembered in
  `horizon.helicopter.v1`) is a real helicopter in outline: the collective is a
  lever that sets rotor thrust (about 58 % hovers), the cyclic tilts it and the
  machine accelerates that way, more collective swings the nose and nothing holds
  a hover for you.
- **Starts.** *On the ground* sits on the skids with the rotor idling; *Hover
  start* hands over in a hover 300 ft over the area's scenic spot (60 m over any
  other airport). Reset on approach hovers a few metres over the pad.
- **Landing.** Skids rest on any ground, runway or open, and a landing is judged
  by the same sink-rate and bank rules as other aircraft; a nose-low flare is
  not counted as a nose-first arrival. With the engine out the spinning rotor
  gives a slow autorotation descent.
- **Sound.** Blade slap that quickens with collective and forward speed, a
  turbine whine and the wind; silent with Sound off.
- **Career.** *First hover* (four seconds still, three metres up) is a milestone
  worth 5 points.

Screenshots are in `docs/helicopter/`.

#### Helipads and rescue missions

- **Helipads** (`src/helipads.js`). Each area has a few marked pads at hospitals,
  lodges and rim viewpoints (Grand Canyon Village, Phantom Ranch, Queen's and
  Tripler in Honolulu, Jenny Lake, Stateline, Paradise and Sunrise, and more). At
  load, a pad moves up to a few hundred metres to the flattest dry ground nearby
  and settles on the drawn terrain. Inside the pad the ground is flat, so
  skids rest on the pad itself, and it counts as pavement for landing. At night
  each pad has a ring of white edge lights with green corners and a beacon you
  can see across a valley; they follow the Light preset.
- **Helipad start.** In Free flight, a helicopter gets a third start button,
  **Helipad**; the departure button then cycles through the area's pads.
- **Rescue missions** (`type: "rescue"` in `src/missions.js`). A rescue is a chain
  of stages, shown on the instructor strip with a marker on the Nav map:
  - a **hover** stage: get within 30 m of the marker, 6 to 60 m above the ground
    there and slower than 10 kt, and hold it for the winch timer (6 to 8 s); the
    timer drains if you drift off;
  - a **land** stage: set down on a named pad (within 9 m of its centre), with an
    optional wait while the patient is loaded.
  Stars: finishing, par time, and a smooth landing on the pad (under 300 ft/min).
  There are five, from Private to Ace: *Emerald Bay shore lift* (Tahoe, golden
  hour), *Hiker on the ledge* (Grand Canyon inner gorge), *Night hospital
  transfer* (Honolulu, night), *Teton summit rescue* (windy) and *Glacier rescue at
  Emmons* (Rainier, storm). The first one flown is a *First rescue* milestone.

### Impacts

Arrivals are judged in `src/crash.js` from **closing speed along the surface
normal**, not from rate of descent. A level run into rising ground or into the
side of a terminal is then scored as the impact it actually is, rather than as a
gentle arrival that happens to have no vertical speed. Bank, pitch, gear
position and what is being landed on all feed in, giving four outcomes:

| Outcome | Roughly | Result |
| --- | --- | --- |
| Firm | under 1.8 m/s (350 ft/min) | normal touchdown |
| Hard | 1.8–4.2 m/s | jolt and a callout, flight continues |
| Wrecked | 4.2–9 m/s, or banked past 22°, or gear up | airframe written off, pilot walks away |
| Destroyed | past 9 m/s, wing or nose first, or a structure | breakup and fuel fire |

A wrecked airframe stays in one piece: the gear collapses and it grinds to a
halt on its belly throwing sparks and dirt. A destroyed one comes apart — the
model is split into nose, wings, tail and fuselage sections using
`Object3D.attach`, which preserves world transforms, so the wing that
cartwheels away is the same geometry that was on the aircraft a moment earlier.
Each section is then a rigid body with gravity, drag, tumbling and ground
bounce. Ditching is handled separately: water gives way, so it is survivable a
good deal faster, and throws spray rather than fire.

Contact is tested at the airframe's extremities — wingtips, nose, tail and belly
— not at its centre, so a banked arrival touches down on a wingtip and the fire
starts there. The aircraft is then lifted by however far the lowest part went
under, which is also what lets a raised nose rotate off the runway without the
tail staying pinned to it.

Fire, smoke and embers are GPU-driven instanced particles — the CPU writes a
particle's launch state once and the vertex shader positions it from its age,
one draw call per pool. The pools and their textures are built at start-up and
reused: generating three canvas textures and compiling three shader programs
costs hundreds of milliseconds, and doing that on the impact frame stalls the
renderer exactly when the explosion is meant to appear. Smoke from the initial
fireball is emitted with a short delay so the fire reads before its own smoke
buries it, and the pool fire stays seated at the impact point rather than on
debris still in the air, which would draw a string of separate fires across the
sky.

Airport structures get collision from a height grid rasterised from the same
OpenStreetMap footprints that are drawn, sampled nearest-neighbour so a terminal
has a wall rather than a ramp an aircraft can ride up.

### Ocean

The sea is a single plane with a custom shader rather than a lit material,
because a uniformly lit plane reads as sheet plastic from the air. Three cues do
the work: colour graded from turquoise reef to deep blue by distance to the
nearest land, a sun-glitter path from four rotating swell layers whose
perturbation fades with view distance to avoid moire, and surf breaking along
the shoreline. Each distance-to-land field is a chamfer transform over its
elevation grid and is uploaded once as a single-channel texture; at one sample
per 140 m it sets how narrow the reef and surf bands can usefully be, so the
shader dithers the edge rather than trusting it exactly.

Where the draped photograph meets the rendered sea, the join depends entirely on
how the coast is graded. The elevation model carries no bathymetry — open water
is recorded as exactly zero or a nodata fill — so the sea bed is drawn as a
shallow grade just far enough under the water plane to stay hidden. Dropping it
onto a deep flat skirt instead makes every coastal sample a two-hundred-metre
cliff, and at one sample per 140 m those cliffs are what read as stepped
rectangular walls along a shoreline.

Note that custom shaders in this scene must include Three's `logdepthbuf`
chunks. The renderer uses a logarithmic depth buffer, and a shader that skips
them writes depth on a different scale from everything else, which shows up as
geometry punching through from behind.

### Shoreline

The survey resolves a sample every 140 m and the photograph a pixel every 18 m,
so the two never agree on exactly where the shore is, and every disagreement is
visible: a cell the survey calls land carrying a photograph of open water shows
as a navy patch stranded above the rendered sea, and a cell it calls water
carrying a photograph of beach is sliced off by the water plane. Three things
keep the join clean.

The first is getting the photograph onto the right ground at all. The exports
are requested in EPSG:4326, where a pixel is a fixed number of degrees, so the
requested pixel grid has to match the bounding box's aspect *in degrees*. Sizing
it by the world aspect instead — which carries the cos(latitude) factor that
turns degrees into metres — leaves the two 7% apart, and the service quietly
widens the bounding box about its centre until it fits, without saying so. That
put the Oʻahu mosaic a kilometre and a half north of the terrain along the south
shore, which is where the worst of the dark patches came from. The builder now
sizes each export from the box in degrees and asks for the response metadata
first, so an extent the service has rewritten fails the build instead of
shipping.

The second is deciding per fragment, from the photograph, what is water. Open
sea is the one thing in a NAIP frame that is both dark and strongly blue-led:
water absorbs red first and green second, while foliage in shadow is dark but
green-led and wet sand or cloud shadow is dark but grey. Bright reef turquoise is
deliberately kept — it reads far better than anything the water shader can
invent at that scale. Colour alone is not enough, though: a shaded windward
valley is nearly as dark and nearly as blue as deep water, and a purely
photometric test eats the whole Koʻolau range, so the test only ever fires below
about ten metres of surveyed elevation and fades out entirely by thirty. Because
the terrain samples its own mipmapped photograph, the dissolve softens with view
distance on its own.

The third is making sure the mesh is never the thing that cuts the coast. Sea
bed within two samples of dry land is held at the waterline rather than following
the grade down, so the water plane always intersects the terrain a cell or two
*outside* the photographed shore. The visible waterline is then the photograph's
alpha edge, which is eight times finer than the grid, and the apron itself is
never seen because it only ever carries photographed sea. The same apron is
applied inside the height lookup, so the airfield insets drape onto the surface
that was actually drawn and the aircraft floats at the height it looks like it
should.

### Sky

Trade-wind cumulus are built at runtime, not baked. Each cloud is a set of
lobed clusters of camera-facing billboards drawn from a four-cell puff atlas
generated on a canvas. Puffs overlap heavily so the silhouette merges into one
mass, are lifted by their own half-height near the bottom so the cloud sits on a
flat base, and are tinted per puff by height within the cloud and by how each
faces the sun — which is what separates a cumulus from a cluster of white
spheres. The whole field is one instanced draw call and drifts downwind, wrapping
per cloud rather than per puff.

### Time of day

The setup screen's **Light** row (free flight) picks the hour: Morning, Midday,
Golden hour, Dusk or Night. "Default" is the area's own hand-tuned light and is
the exact look the game always had, so nothing changes unless you choose
something else. Each preset (`src/daylight.js`) sets the sun's elevation and
azimuth, sun and hemisphere colour and strength, the sky gradient (run up from
the horizon itself, with a warm bloom and sun disc around the sun's bearing),
haze colour and density (blended with the area's own so a dusty canyon stays
dusty), ocean and lake colour and glitter, cloud tint and exposure. At night the
glitter is moonlight, the sky gets procedural stars and a moon (all in the sky
shader, no textures), and the terrain is lit by a faint moon and a dark
hemisphere. The setup preview follows the choice. Flight school always uses the
default light.

Dusk and night add lights, none of them dynamic: the runway edge, centreline,
threshold (green) and approach lights already in the airfield scenery grow
brighter; every airfield gets a white-and-green rotating beacon; and the larger
towns of each area (hand-placed in `TOWNS`, for Honolulu, Kauaʻi, Grand Canyon
Village and Tusayan, the Tahoe shore, Moab, Jackson and a few more) are clusters
of warm sprites, all in one additive point cloud. The landing light is a single
additive pool laid where the beam meets the ground ahead of the aircraft (`L`
toggles it), so a night approach lights the runway you are aiming at. In the
cockpit view a little ambient light keeps the instruments readable. On
touch devices the town lights are halved and the beam is marched more coarsely.

### Ground detail and land-cover grade

The orthoimagery is about 2 m a pixel on an 88 m mesh, which smears below a few
thousand feet. `src/ground-detail.js` adds, in the ground shader and from the
photograph's own colour:

- a **detail texture**, generated in code (256 px, tileable, no download), sampled
  at two scales with the second turned 31° so the repeat never lines up, plus a
  fine grain. It fades in below about 2.6 km from the camera and is gone from
  altitude. On steep slopes it is projected from the side (triplanar), so cliffs
  do not stretch;
- a **land-cover grade**: dark green-led pixels are forest, red-led are rock,
  bright warm are sand, bright and grey are snow, grey mid-tones are built-up.
  Each gets a slight contrast and saturation lift so canopies, red rock, dunes
  and towns separate. The grade is milder at distance.

Both work on the albedo, so every Light and Weather preset lights them the way
it lights the photograph. Graphics scales it: High is everything; Medium drops to
0.8 strength; Low uses one scale and no triplanar. No data is added. Cost on the
benchmark machine at 500 ft: High −8% to −19% fps (still over 100), Low within
noise.

### Trees

`src/trees.js` stands trees and scrub on the ground. There is no new data: when an
area's orthophoto loads, each pixel is classified by colour (dark and green-led is
forest, olive is scrub, in the dry areas) into a density map that exists only in
memory, so the source is the same public-domain USGS NAIP imagery and nothing
extra is downloaded. It is a colour classifier standing in for surveyed land cover
(NLCD does not cover Hawaiʻi and is a heavy download), so it will read some
shadowed slopes as forest and some cropland as grass; each area has a small
profile (conifer or tropical, treeline, density, scrub) in the file.

Around the camera three rings of cells place instanced trees: single trees to
800 m, clumps that read as stands to 2 km, larger clumps to 3.5 km. Three
low-poly meshes (conifer, broadleaf, scrub) are drawn in three instanced calls
and rebuilt twice a second at most, from a deterministic hash of each cell, so a
tree does not move when the ring does. Trees take the colour of the photograph
under them, stay off water, above the treeline and on cliffs, and are kept clear
of runways, taxiways, aprons, airport buildings and helipads. They cast no shadow
and are hidden from high up (nothing small is worth drawing above about 2,700 ft
AGL). Graphics scales the count and reach: High 100% to 3.5 km, Medium 50% to
2.6 km, Low 18% to 1.6 km. Fog, Light and Weather act on them as on the ground.

### Roads and towns

`scripts/build-osm-land.mjs` bakes each area's roads, railways and building
footprints from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0) into
`public/land/<area>-land.json`, in the area's terrain frame. The derived files are
ODbL data and are credited here and in the in-game credits (share-alike: anything
redistributing them must keep the licence and attribution). Hawaiʻi is Oʻahu only.
Overpass is flaky, so the script retries across mirrors and `RESUME=1` reuses
cached tiles.

- **Roads** (`src/roads.js`): highways, primary to tertiary roads and railways
  everywhere in an area, plus residential streets inside the town boxes in the
  script. Lines are simplified and written as delta-coded integer metres, then
  bucketed into 2 km tiles at load. Tiles within the Graphics reach are built on
  demand as one merged ribbon mesh draped on the terrain, a dashed centre line
  where the road is marked, and dropped behind the camera. Roads are cut where
  they would cross water, runways or airport ground. Bridges are decks standing
  clear of the water. At night streetlights are instanced points and a few
  headlight and tail-light dots drive the highways (not on Low).
- **Buildings** (`src/buildings.js`): each footprint is reduced to a rectangle, an
  angle and a height, only inside the town boxes. 1 km tiles are built on demand
  as one merged wall mesh (with lit windows at night) and one roof mesh (flat,
  gabled or hipped, chosen from a hash), coloured from a small palette per area.
  Buildings keep off airport ground and water. San Francisco's Financial District
  towers and Alcatraz are excluded from the bake because `src/bay-scenery.js`
  models them. Beyond the streamed range the orthophoto, which shows the
  buildings, does the work.
- **Graphics:** High streams roads to 5 km and buildings to 4 km; Medium 3.5 and
  2.8 km at 70% of buildings; Low 2 km of major roads only, no markings, 1.5 km
  and 30% of buildings (the large and tall ones are always kept).
- **Size** (raw JSON, lazy-loaded with the area; the host gzips it to about a
  quarter): Hawaiʻi 2.2 MB, San Francisco Bay 9.7 MB (2.9 MB gzipped), Tahoe 0.5,
  Grand Teton 0.12, Rainier 0.13, Moab 0.1, Grand Canyon 0.04. San Francisco was
  baked with `MIN_AREA=150` (square metres) to drop garages and sheds and stay
  under 10 MB; the default is 24.
- **Cosmetic only.** Roads, bridges, buildings and trees have no collision, so
  flying low over a town is always safe; this is deliberate.

### Weather

The setup screen's **Weather** row (free flight) picks the sky: Clear, Scattered,
Overcast, Windy or Storm (and Fog in San Francisco Bay). Clear is the exact look and flight the game always had.
Missions can name a weather (an overcast Honolulu tour, a windy Driggs delivery,
a scattered Grand Canyon crossing, a stormy Rainier tour), and Flight school
always flies in clear air. Presets, clouds, wind and bumps live in
`src/weather.js`; each preset is a plain object (wind speed, gust, turbulence,
deck altitude and coverage, storm cells, rain, light grade).

- **Clouds.** A deck is a few big planes that follow the camera, shaded in world
  space with layered noise, so there is no texture to download and the pattern
  never slides. The layers are stacked through the deck's depth: from below you
  see a grey underside, from above a bright top, and passing through is a soft
  veil with the fog closing in to a few hundred metres (the sky and fog take the
  cloud's colour). Cloud tops pick up the Light preset: warm on top at golden
  hour, deep blue at night. Storm adds dark towering cells (the same instanced
  billboards as the cumulus, drawn as anvil-topped columns that repeat around the
  aircraft) and rain streaks drawn as one line batch, with heavier rain and less
  visibility near a cell. Overcast and Storm replace the trade-wind cumulus; Scattered
  and Windy add more of them plus a broken high deck.
- **Wind.** Every preset has a speed and a gust, and a direction taken from the
  area's own wind and turned by the preset (Windy and Storm cross the runway),
  so crosswind landings are possible; a mission can set `windFrom`. The wind
  moves the aircraft over the ground without changing its airspeed: ground speed,
  drift and crab all follow, and it only acts while you are airborne. The HUD
  shows the wind in knots with a little arrow for where the air is going
  relative to the nose. Gusts swell and veer over a few seconds.
- **Turbulence.** Small vertical bumps and roll kicks, stronger in Storm, near a
  cell, inside cloud and low over the ground, and eased in the last 45 m so a
  flare is never thrown away. The pause menu's **Calm turbulence** halves them.
- **Sound.** A low wind roar that swells with each gust and a rain hiss are
  layered into the mix, and Storm adds thunder after each lightning flash (the
  sky and clouds brighten briefly). All of it follows the Sound toggle.
- **Performance.** The pause menu's **Clouds · High / Low** trades layers and noise
  octaves for speed and drops the storm cells and half the rain. It starts on Low
  for coarse-pointer devices or four cores or fewer, and a flight that stays
  under about 30 fps with weather on drops to Low by itself unless you chose a
  quality. Calm turbulence and quality are kept in this browser
  (`horizon.weather.v1`).

### Pilot career

Flight school, Missions and the aircraft are tied together by a rank, a mission
ladder and a logbook (`src/career.js`). Nothing is locked: every aircraft, area,
lesson and mission is open from the first launch, and the career only
recommends. Screenshots are in `docs/career/`.

- **Ranks.** Student, Private, Commercial, Captain, Ace, from a points total:
  10 for each flight-school lesson, 4 for each mission star and 5 for each
  milestone. Private starts at 80 points, Commercial 140, Captain 220 and Ace 300,
  and Private and above also need the Student Pilot wings. The setup screen shows
  the rank as an epaulette badge with a progress bar and one line saying what to
  do next ("16 points to Commercial. Try Round the lake.").
- **Retroactive.** Points are worked out from the lesson ticks and mission stars
  already saved (`horizon.school.v1`, `horizon.missions.v1`), so an existing save
  lands on the rank it has earned without a rank-up card for it. First flights in
  an aircraft or area are inferred from the missions already flown.
- **Mission ladder.** The Missions tab groups missions by tier (Private,
  Commercial, Captain, Ace), marks one **Recommended next**, and shows a soft
  "Recommended rank: Commercial" note on missions above your rank. Each mission's
  tier is its `rank` in `src/missions.js`.
- **Milestones.** First night landing, first landing in a storm, first 1,000 ft
  soaring climb, first hover, first rescue, and a first flight in each aircraft and each area. Each is worth
  5 points and announces itself once with a toast.
- **Rank-up.** A rank-up appears once, as a quiet row on the lesson or mission
  result card (badge and a line), or as a toast when a milestone earns it.
- **Logbook.** The **Logbook** button on the setup screen lists completed lessons
  and missions (date, aircraft, area, stars and time; flights from before the
  logbook show as "Earlier"), milestones, and totals: flight time, distance,
  landings and best landing. It is stored in `horizon.career.v1`. **Reset
  career…** asks first, then clears the rank, logbook, lesson ticks and mission
  stars.
- The Teton ridge run now also requires finishing no more than 200 ft below your
  start height, so drifting down the slope hands-off no longer counts.

### Explorer's Atlas

Exploring now earns rank too (`src/career.js`, `src/landmarks.js`). The **Atlas**
button on the setup screen (next to Logbook) opens one page per area listing
every place as a stamp: found ones show their name, fact and date, the rest show
"???" and a vague hint ("A lake, about 15 km south-east of the middle of the
map"). Screenshots are in `docs/atlas/`.

- **What counts.** Every landmark callout you meet, every airfield you land on
  (a touchdown on its pavement), and 3 new hidden discoveries per area (a
  waterfall, an arch, a crater, a lighthouse, a hot spring, with their own
  callouts). It counts in any mode (Free flight, Flight school, Missions), once,
  and the callout shows "New in your Atlas" or "Hidden discovery". Callouts are
  still silent while you are low near a runway.
- **Points.** 2 per landmark, 4 per hidden discovery, 3 per airfield and 8 for a
  completed area page, on top of the existing lesson, star and milestone points.
  Thresholds are unchanged, so no saved rank drops. Twelve stamps count in place
  of the Student Pilot wings for reaching Private, so a free-flight pilot can
  rank up by exploring.
- **Retroactive.** Landmarks and airfields on the tours and deliveries you have
  already finished are stamped as "Earlier". Places seen in free flight before
  the Atlas existed were never recorded and cannot be recovered.
- **Area complete.** When every slot on a page is found (landmarks, hidden
  discoveries and the area's airfields) a toast says so at once, a quiet "Area
  complete" card appears once the aircraft is standing still outside a lesson or
  mission, and the page carries a badge.
- Stamps live in `horizon.career.v1` (try/catch like the rest).

### Daily Flight

The top of the Missions tab offers **Today's flight**: one featured flight a day,
with no server (`src/daily.js`). The local date is run through a seeded
generator, so everyone with the same date gets the same area, aircraft, time of
day, weather and goal. Screenshots are in `docs/daily/`.

- **Goals**, each one the mission runner already has: visit three landmarks (a
  tour), land at another airfield inside a time (a delivery), or climb a set
  height on a thermal in the glider (a soaring flight). It is an ordinary mission
  object, so it flies and shows its result on the existing result card. A
  wind-window goal was left out.
- **Streak.** Completing the day's flight extends a streak of consecutive days,
  shown with a small flame; miss a day and it restarts at 1 (the best is kept).
  Replaying the same day gives stars again but no extra points.
- **Points.** 10 for the first completion each day, plus 2 for each extra day of
  streak up to 5 days. They count toward the career rank.
- Stored in `horizon.career.v1` under `daily`; "Reset career" clears it.
- The Angels Window hidden discovery moved onto the DEM's rim, after QA found it
  over the river corridor.

### Graphics quality

A **Graphics** row in flight setup, and a **Graphics · Auto** button in the pause
menu, pick **Auto**, **High**, **Medium** or **Low**. **High is what the game has
always drawn**; the others only trade cost for smoothness.

| | High | Medium | Low |
| --- | --- | --- | --- |
| Pixel ratio cap | 1.75 | 1.25 | 1 |
| Render scale (on top of the cap) | 100% | 100% | 75% |
| Sun shadow map | 2048 | 1024 | off |
| Photo texture size | full | 4096 px | 2048 px |
| Anisotropy | 16 | 4 | 1 |
| Clouds | High | High | Low |
| Rain particles | 100% | 60% | 40% |
| Night lights | 100% | 60% | 35% |
| Draw distance | 200 km | 200 km | 120 km |

**Auto** watches frame time. After about five seconds of flying under 45 fps it
drops one notch (High to Medium to Low) and shows "Graphics set to Medium for
smoother flight". It waits 20 s before it can drop again, ignores the first few
seconds of a flight or area change (loading hitches), never steps back up, and
remembers the notch per device. Choosing a fixed level overrides it. The setting
is kept in `horizon.quality.v1`. The Clouds toggle still works on its own.

**Perf overlay.** Open the game with `?perf=1` to show fps, frame time, CPU
time, draw calls, triangles, texture memory and the five worst frames. It is
never shown in normal play, and the render loop skips frames while the tab is
hidden.

**Copy performance report.** The pause menu's **Copy performance report** button
(and a **Copy report** button on the `?perf=1` overlay) puts a short block of plain
text on the clipboard: the build, the Graphics setting and what Auto picked, the
screen size and `devicePixelRatio`, the GPU name the browser reports, the browser
and OS string, the area, aircraft, light and weather, average and slowest-5% fps
and frame time over the last 30 seconds of flying, and the draw calls and
triangles. If the browser will not allow copying, the same text opens in a dialog
to copy by hand. There is no telemetry: nothing is sent anywhere, and the report
holds no name, account, location or IP address. Paste it wherever you like, which
is how numbers from real phones and laptops are gathered.

### A living world

The sky and the water are no longer empty. Everything below is scripted traffic
in `src/life.js`: nothing collides, nothing is simulated beyond a position a
frame, and each kind is one instanced draw (so it stays cheap as it scales).

- **Airliners** cruise on straight airways far above and well to the side
  (25 to 50 km off, 8 to 11 km up), each with a faint contrail.
- **Light aircraft** circle each airfield's pattern, offset beside the runway so
  its line is never crossed. **Arrivals and departures** use the real runways
  every minute or two: big aircraft at long runways (PHNL), light ones elsewhere
  (KTVL, KMEV, ...). A movement is only started when the player is not near its
  path.
- **Helicopters** sit on the hospital pads, lift off now and then, circle and
  come back down.
- **Boats** with wakes wander the water around you (Tahoe and Emerald Bay, the
  Hawaiian coasts); a few **ferries and cargo ships** work the water off PHNL.
  **Flocks of birds** skim the water and scatter if you fly through.
- **Vehicles** (service trucks with amber beacons) run back and forth on the
  taxiways. There is no road data in the area packs, so these are airport
  vehicles only.

Traffic respects the world: at night every aircraft, boat and truck carries
navigation lights and beacons; under an overcast or storm ceiling the aircraft
above it are hidden (and anything inside a cloud deck is); and anything that
still comes within about 450 m of you shrinks away rather than passing through.

Density follows Graphics quality (`life` in `src/quality.js`): High 1, Medium
0.5, Low 0.1 (always at least one of each kind, so Low still has life).

### Wingman: follow the leader

A friendly lead aircraft, of the same type you are flying, flies an area's hero
line (the tour route, landmark to landmark) at 80% of cruise. Form up on its
right wing.

- **Free flight**: press **Wingman** beside Runway and Air start in the setup
  panel. You start in formation on the lead, in your chosen aircraft, light and
  weather (not for the sailplane). The lead calls landmarks over a text radio
  line, "Diamond Head off the left wing", and praises a close hold.
- **Missions**: four *Follow the leader* flights (Hawaiʻi, Grand Canyon, Grand
  Teton, Lake Tahoe) score formation: ★ fly the line with the lead, ★ stay
  within 350 m for 60% of it, ★ stay within 200 m for 50% of it. Time the lead
  spends waiting for you is not counted. A formation flight is as long as the
  lead's line, so there is no time board or share link for it.
- **If you fall behind**: more than about 1.8 km back for a few seconds and the
  lead circles where it is until you are close again, then rolls out and carries
  on. It always finishes the line with you.
- It is scenery, not an obstacle: nothing collides, and the lead asks for room
  if you tuck in closer than about 35 m. It carries navigation lights at night.

The lead is kinematic (`src/wingman.js`): a smooth line through the landmarks,
held above the terrain with room to climb ahead of ridges, and an attitude
worked out from the line's own curve.

### Ghost flights

Fly alongside a friend's run, or race it, with no server. Every flight in Free
flight or a mission (not Flight school) is recorded quietly in the page and goes
nowhere on its own.

- **Share.** **Share flight** in the pause menu, or on a finished mission or
  Daily Flight, makes a link and copies it (or shows it to copy by hand). You can
  type a name for the ghost; blank is "A pilot".
- **How it travels.** The link's `#` fragment holds the flight and the setup
  (area, aircraft, light, weather, mission id). A fragment is never sent to a
  server, so GitHub Pages never sees it and there is nothing to host. About five
  samples a second, a metre for position and a degree for angles, stored as
  second differences and deflated: a 5-minute flight is roughly 2 to 5 KB of
  link. A flight over about 5 minutes at full rate is sampled lower (with a
  notice) to keep the link short.
- **Open.** A link opens an invitation ("Sam's Teton Valley to Jackson Hole,
  3:20, 3 stars. Race the ghost?"). **Fly it** loads the area and starts the same
  mission, or a free flight from where the sender began. The ghost is a
  translucent copy of the sender's aircraft, baked into one mesh (one draw call,
  simplified if the model is heavy, so it costs the same at Low), with a name tag
  and a readout of how far ahead or behind it is and how many seconds you are
  ahead or behind where it was. It has no collisions or sound.
- **Race.** On a mission or the Daily Flight the result card compares your time
  and stars with the ghost's ("You beat Sam's ghost by 12 s").
- **Personal best.** The quickest run of each mission is kept in this browser
  (`horizon.bests.v1`). Tick **Race my best run** under the mission list to fly
  against it.
- **Untrusted links.** A link is bounded before and after inflating (24,000
  characters, 160 KB, 3,000 samples), every id must be a known area, aircraft,
  light, weather and mission, every number must be in range, and anything else is
  refused with "That link did not open." Names are cleaned (length 24, no control
  or direction characters, no angle brackets) and only ever shown as text.
  Nothing is evaluated.

### Crew board

Racing friends as a habit, still with no server. Each mission, and each day's
Daily Flight, has its own **Crew board**: the runs you have been sent or opened
for that exact challenge, plus your own best, quickest first, with names and
stars.

- **Where.** A **Crew board** button under the mission list in Missions, and on
  the mission result card. **Race** beside any row starts the mission against
  that run.
- **It fills itself.** Opening a friend's flight link for a mission adds their
  run to that mission's board. **Add a run from a link** takes a pasted link
  without flying it. Runs are deduplicated (same name, time and stars), the
  slowest are dropped past 20 per challenge, and the least recently used boards
  go after 60 challenges. It all lives in `horizon.crew.v1` in this browser.
- **Share board** copies one link (`#crew=`) bundling the five quickest runs
  (your own best under your ghost name). Opening it merges those runs into the
  board for that challenge on the other person's device, so a group chat can pass
  one link around and grow it. A board link is about 0.2 KB per run.
- **Challenges never mix.** The key is the mission id, or `daily-YYYY-MM-DD` for
  the Daily Flight (the date is the seed). A link naming one challenge cannot add
  a run to another.
- **Rematch.** After a race the result card offers **Rematch** (same setup, same
  ghost, instantly) and, when you beat the ghost, **Beat my own run** (the run you
  just flew becomes the ghost). The race's ghost is labelled "Your last run".
- **Streak moments.** Finishing the Daily Flight on the 3rd, 7th, 14th and 30th
  day of a streak shows a quiet card with the flame ("A week of flying."), plus a
  line if you also got three stars that day. Each is shown once and is kept as a
  milestone in the Logbook.
- **Untrusted links.** A board link goes through the same checks as a flight
  link: bounded size (60,000 characters, at most 8 runs, each run inflated under
  the same cap), strict charset, known ids and ranges, every run must be for the
  challenge the link names, nothing left over. Anything else gives "That link did
  not open." Names are cleaned and only ever shown as text. A fragment that
  starts `#ghost` or `#crew` but is malformed also gives that message.

### Imagery, and why not Google Earth

Google Earth and Google Maps imagery cannot be used here. Their terms permit it
only inside Google's own renderers and APIs, which rules out drawing it onto a
custom Three.js mesh, and it cannot be redistributed in a repository.

USGS NAIP is the better answer for Hawai‘i anyway: it is US federal work in the
public domain, so it can be baked, committed, and shipped freely, and at roughly
two metres per pixel it is sharper over the airfields than any global basemap.
Each island is exported as one mosaic with a high-resolution inset per airfield.
Insets are draped over the same height function as the terrain and faded out over
open water, so the simulated sea shows through instead of the near-black water a
colour-infrared orthophoto records.

Other viable sources, if wider coverage is ever needed: Esri World Imagery and
Bing Maps Aerial (free tiers, attribution required), Mapbox or MapTiler satellite
(API key), and Sentinel-2 (open, but only ten metres per pixel).

### Water (Realism 3)

The ocean and lake shaders (`WATER_GLSL` in `src/main.js`) sum up to 24 wave
trains whose height follows the sea state: the area's own wind, multiplied by the
weather (Windy 1.5, Storm 2), with lakes at about half the open-water value so a
calm day is glass. Glitter from the sun or moon is soft-clamped rather than cut
off, and lit towns reflect as warm broken streaks on the sea at night. The ground
darkens in a strip just above the waterline (wet sand), lakes lap foam at their
edges, and boats leave a fading foam trail (`src/life.js`). Rivers
(`src/rivers.js`) are OpenStreetMap centre lines (`rivers` mode of the bake script)
drawn as shaded ribbons with wet banks. Graphics: Low uses 12 wave layers and
drops foam, wakes, streaks and river banks; Medium 18 layers with partial foam and
shorter wakes; High the full set.

### Atmosphere (Realism 4)

`src/atmosphere.js` replaces three's fog shader chunks once, for every material,
so no extra render pass is needed:

- **Aerial perspective.** Haze thins with height (valleys fill, ridges and
  altitude stay clear), hazes red first so far hills go blue-violet, and tints
  warm toward the sun and cool away from it, strongest at a low sun. The sky's
  horizon uses the same tint so land and sky meet without a seam. Each area has
  its own air (`AIR_CHARACTER` in `src/main.js`: humid Hawaii, dry desert, clean
  alpine, coastal SF) and the weather's haze grade thickens it in Overcast and
  Storm. Thick fog and cloud keep their old density, so visibility rules in
  Weather are unchanged.
- **Sky.** A soft sun bloom and 22° halo, thin high cirrus (less in poor
  weather, gone at night), and crepuscular rays fanning from a low sun.
- **Cloud shadows.** The sun, the first directional light in every lit material,
  is dimmed by a drifting noise mask sampled where the sun's ray crosses the
  cloud deck, so shadows slant with the sun and drift with the wind. Ground,
  trees, buildings and the ocean take them; nothing above the deck does.
- **Sun glare.** A warm bloom over the screen when the sun is ahead (full in the
  cockpit view, half in others, none at night).

Graphics: Low gets haze and the sky gradient only; Medium adds cirrus, halo and
cloud shadows; High adds god rays and sun glare.

## Next steps

Roads and city buildings away from the airfields, and higher-detail streamed
terrain tiles. (A ground detail texture and a land-cover
grade, below, already close the low-level smear.)



### Cumulus light (Realism 6A)

- Each cumulus puff now remembers which way it faces out of its cloud and how high in it sits, and is lit in the vertex shader from the live sun: bright tops, grey blue undersides, gold tops and a mauve shade at golden hour and dusk, and a faint moonlit blue at night. The old version baked its colours from a fixed sun when the sky was built, so Light presets did not change the clouds.
- Looking toward the sun, thin cloud edges pick up a silver lining.
- No new draw calls, no new textures: the same instanced puffs with three more vertex attributes (about 16 bytes a puff). The per-frame light update reuses scratch colours and allocates nothing.
- Screenshots in `docs/realism-6/`. Not in this PR: Storm anvils, lenticular and orographic clouds, valley fog, the SF marine layer rework, flying-through effects, canopy droplets and lightning (Realism 6B).


### Rain on the glass (Realism 6B)

- In the cockpit view, rain and flying through cloud bead up on the glass: a small canvas (at most 70 drops, drawn only while wet, hidden otherwise) of droplets that slide, then streak back and up as airspeed rises, and run off. It is a picture on the glass and changes nothing about the flight. Storm already had dark cells with anvils, lightning flashes in sky, fog and cloud, thunder and a fade inside cloud; those are untouched.
- Not built yet in Realism 6: mountain lenticular clouds, valley fog, the SF marine layer rework, cloud LOD at altitude, and aligning cloud shadows with the puffs.


### Summit caps (Realism 6C)

- Rainier and the Grand Teton get a stack of three flattened, lens-shaped caps over the summit (about 100 puffs, one instanced draw), lit like the cumulus and not drifting. They hide with the cumulus in Overcast and Storm. Screenshots: `docs/realism-6/rainier-cap.jpg`, `teton-cap.jpg`.
- Overcast now puts a light wetness on the cockpit glass under the deck (it had none unless it rained or you were inside cloud).
- Still not built in Realism 6: valley fog, the SF marine layer rework, cloud LOD at altitude, cloud-shadow alignment with the puffs.


### Valley fog, storm glass and softer caps (Realism 6D)

- Tahoe has a new Weather choice, Valley fog (offered only there): a thin, gold-topped bank of dawn mist that fills the basin at lake level and thins toward the ridges. It reuses the marine-layer fog bank, so it costs the same, and it is a new preset, so existing weather names and coverage are unchanged.
- Cockpit rain is stronger: up to 110 drops, bigger beads in heavy rain, and harder streaks with airspeed. In Storm-level rain a wiper blade sweeps the glass and clears the drops it passes (not on Low, not on gliders).
- The Rainier and Teton summit caps use fewer, larger, softer puffs so they read as a lens rather than a scatter of blobs.
- Screenshots in `docs/realism-6/`. Still not built in Realism 6: the SF marine-layer rework (the existing Karl fog is unchanged), cloud LOD across 1,000 to 35,000 ft, and cloud-shadow alignment with the puffs.


### Valley fog in three valleys, stormier cells (Realism 6E)

- Valley fog is now offered at Teton (the Jackson Hole floor) and Moab (the Colorado river bottom) as well as Tahoe, each with its own height and bank so the mist sits in the valley and thins toward the ridges. Same mechanism and cost as the SF fog; at Moab the flat mist meets the terrain in visible contour steps.
- Storm cells: darker bases and brighter tops with a lifted anvil band. The cells and their anvils already existed; this is a contrast change only, and from my screenshot they still read as fairly flat blue-grey shapes.
- The SF marine layer is unchanged (Karl's fog already has a bank, a gold top and an edge).
- Not built: cloud-shadow alignment with the puffs, and cloud LOD across 1,000 to 35,000 ft.

### Performance budget (Realism 5A)

- Wave layers per Graphics level are now 16 / 10 / 6 (High / Medium / Low), and `waveNormal` skips layers too fine to resolve at the pixel's distance before it does any work for them.
- Cloud shadows use a cheaper hash, fade out and stop sampling beyond about 40 km, and add their fine octave only within about 30 km.
- Golden-hour god rays and the screen glare are dialled back (rays 0.11, glare at about half strength).
- The night moon glint is a little stronger (soft clamp kept) and the big rivers (Colorado, Snake) draw about 1.7x wider so they read at canyon scale.
- Headless measurements (software GL, noisy, 3-scene median): Low and Medium sit at the pre-Realism baseline; High remains slower because the atmosphere, water and cloud-shadow work is per-pixel. Auto thresholds are unchanged.


### Close-range polish (Realism 5B)

- Runway textures gain expansion joints (concrete) or saw-cut seams (asphalt), lane joints, a few cracks, and dark tyre streaks in the touchdown zones, on top of the existing rubber smudge, patches and markings. Painted into the existing canvas, so there is no extra draw cost. Collision and friction are untouched.
- Windsocks follow the weather's wind (or a lesson's): they point downwind, hang limp in calm air, fill by about 15 kt and flutter a little.
- Ground detail adds strata banding on steep rock faces (Grand Canyon, Moab), sastrugi ridges and sparkle on snow (Rainier, Teton) and faint ripples on beach sand. These ride on the existing detail shader and scale with the Graphics level (Low runs them at reduced strength; Off removes them).
- Before/after screenshots are in `docs/realism-5/` (KSFO approach, KGCN takeoff, PHNL rollout, Moab wall, Rainier snowfield, Hawaii beach).
- Not in this pass: new instanced apron vehicles and parked aircraft, perimeter fences, mown grass patterns and crop-field patches. Hold-short lines, taxiway centrelines and lit signs were already in place from earlier airport work.


### Auto graphics and apron clutter (Realism 5C)

- Auto now ignores hitches for the first 4 s of a flight (was 6 s) and steps down after 5 s of sustained slow frames, so a bad device reaches Medium about 9 s in (simulated: 20 fps and 40 fps both High to Medium at about 9 s, then Medium to Low about 25 s later; 44-50 fps, 60 fps and one-in-30 hitching never change). It only ever steps down, so it cannot flip-flop.
- "Copy performance report" now says what Auto did: the starting level and each step-down with the seconds of flying at which it happened.
- Up to 16 parked light aircraft and 10 service vehicles per field are scattered over the larger aprons as one instanced mesh each. Low hides them.

- Screenshots are in `docs/realism-5c/` (windsock and apron clutter at PHNL, approach wind cue, Rainier snow, Moab rock, Kailua shore).
- Windsocks are about twice the size on an 8 m pole, banded orange and white, and hang limp or stream level with the wind.
- Approach wind cue: a small chip above the HUD shows the runway you are lined up on with its head/tailwind and crosswind (from left or right) with an arrow relative to the nose. It appears within 6 km of the threshold, lined up within about 20 degrees, below about 700 m above ground. Pause menu "Wind cue" cycles Lessons (default: Flight school only), On, Off, and is remembered. It reads the same wind the weather uses and changes no physics.
- Apron clutter keeps clear of taxiways and runways.
- Ground detail: strata follow any rock slope rather than only cliffs, snow ridges are darker and glints larger, dark specks on rock are softened.

- Perimeter fence (posts plus one rail) along the apron edges of small fields (one or two runways), left open where an apron meets a taxiway or runway. Low hides it with the other clutter.
- Farmland (Teton, Moab and Oahu only; elsewhere the photograph's scrub and forest read as patches): flat, clearly green ground that is not forest, rock, snow or town breaks into field-sized patches of crop, stubble and tilled earth with faint rows, fading out by about 7 km.
- Rocky shores: dark boulders over beach sand on the Hawaii and SF coasts.
- Not built: mown-grass stripes. The airport data has no grass runways to put them on, and the infield grass comes from the photograph.

## Cockpit realism A: look around, live instruments, camera feel

The cockpit's instruments now show the real flight; they used to be pictures.

- **Instruments read the sim.** One shared `FlightData` object (speed, altitude, attitude, heading, turn rate and slip, vertical speed, throttle, fuel, plus a derived RPM and oil pressure, because the engine model has none) is filled once a frame in the cockpit view and read by every display. Each dial or screen is a small canvas texture redrawn at up to 20 Hz (15 on Medium, 10 on Low), only in the cockpit view, with no per-frame allocation. Needles follow the value through a damped spring, so they have a little weight and never jump.
- **C172:** the model's PFD and MFD photograph is replaced by a live PFD (attitude, speed tape with green/yellow bands, altitude tape with the Kollsman setting, heading strip, vertical speed) and an MFD (engine strip and a heading-up moving map drawn from the nav map, with airports and runways). A built six-pack (airspeed with coloured arcs, attitude, altimeter with Kollsman window, turn coordinator, heading, vertical speed, tachometer, fuel, oil) is used for the stand-in cockpit when the downloaded model is not loaded.
- **TBM:** both PFDs and the MFD are live (power and fuel strip rather than piston gauges).
- **F-35:** a conformal green head-up display over the cockpit view: pitch ladder, horizon, flight path marker, speed, altitude, vertical speed and heading tape.
- **Glider:** keeps its live airspeed, altitude and vario dials (unchanged).
- **Not done in this PR:** A380 and helicopter instruments, the F-35 helmet display, "Instrument assist" labels, and the start-up routine and checklist (PR B).
- **Night and Low:** dials dim and warm at night; Low skips the glass sheen on the dials.
- **Camera feel** (pause menu, off by default) drives a head offset from the measured acceleration, a touchdown bump, engine buzz and storm buffeting. Camera only: physics, missions, ghosts and replays are untouched.

## Cockpit realism B: start-up and checklist

- **Optional cold start.** Pause menu "Start-up" (default Skip). With "Cold start", the next ground start of a powered aircraft begins dark: battery (instruments and screens wake), magnetos or ignition, then start (about two seconds cranking, then the engine catches and the RPM spools up over a few seconds). A card with `Enter` or button steps and a "Skip start-up" button is always on screen. It only holds the engine flag, the parking brake and the cockpit power; physics, missions, challenges and replays never get a cold start. No failure modes.
- **Checklist (`K`).** Fuel, flaps, brakes, engine, instruments, trim, gear (retractables) and the landing light at night, each ticked from the live state.
- **Flight school lesson 9, "Start-up and checks"** (optional: it never blocks the wings or the "next lesson" flow): cold start, then clear the checklist (release the parking brake with `B`).
- Not done: glider and helicopter start-up, "Instrument assist" labels, A380 and helicopter instruments, F-35 helmet display.

## Cockpit realism C: instrument-scan lesson and smoother valley fog

- **Flight school lesson 10, "Fly by the instruments"** (optional): starts in the cockpit view 350 ft low and 40 degrees off; use the PFD tapes and heading strip to hold 3,000 ft and 090 within 100 ft and 5 degrees for 20 seconds. Does not affect wings or the Next lesson flow.
- **Valley fog edge:** the stacked fog layers no longer leave terrace-like contour lines on slopes (patchy density breaks the lines; Moab uses 10 lighter layers). Applies to every fog bank (Tahoe, Teton, Moab, SF).
- Narrow screens: the cold-start card sits higher so it no longer covers the speed and altitude tiles.

## Medium and High tuning (M1 report)

A real M1 measured High at 38-47 fps and Medium at 41-47 fps, barely apart. Medium kept the whole shadow pass (its cost is vertices, not map size), so it now redraws the shadow map every other frame (`shadowEvery: 2`; the plane's shadow updates at half rate), renders at pixel ratio 1.0 with a 0.9 render scale, and uses 8 wave layers. High's pixel ratio went from 1.75 to 1.5. Low is untouched. On the dev machine (Hawaii, 1000x560 at 2x, headful, 1,500 ft): High 69 -> 89 fps, Medium 133 -> 205, Low 284 -> 282. Those numbers are from a faster GPU than an M1 and are noisy; the M1 gain has to be confirmed on real hardware.

## Cockpit polish

- **Night cockpit lighting:** the cabin glow that keeps interiors readable after dark used to add a fraction of each surface's colour, which turned white cowls and glareshields pale grey. It is now a dim, warm amber-red lamp scaled down for pale surfaces. Instrument faces and screens keep their own backlight dimming.
- **Phone layout:** under 600 px the start-up card sits just below the top bar, so it never covers the HUD tiles.
- **Cold start on every aircraft.** The helicopter: battery, start, then the rotor spools up from zero (the rotor value on the HUD rises). The glider: canopy, ballast and trim, and tow-hook checks; the tug waits until they are done. Skip works at any step; the default (Skip) is unchanged. No flight-model change.
- **First-flight tip:** one line on the very first flight about Cold start and `K` (stored in localStorage, shown once).

## Sound realism A: engines, environment, a spatial world

All of it is procedural Web Audio in `src/sound.js`; nothing is downloaded. Sound off still silences everything.

- **Engines.** Piston: a second bank a hair off pitch (prop beat), blade-pass tone and an uneven tick-over that smooths as revs rise. Turboprop: spool whine plus a four-blade thrum. Jets: spool whine, plus a buzz-saw fan note on the A380 at high power and thrust-reverser noise on roll-out with the speedbrake out. F-35: afterburner roar with a flickering crackle and a light-up thump. Helicopter: blade slap that rises with collective and speed, a blade-vortex crack, and a wobble in the beat in forward flight. Glider: hiss that flutters near the stall. Engine speed follows throttle within ~0.2–0.3 s.
- **Cabin and chase.** Cockpit view adds a low interior resonance and a darker top end; chase is open air. The switch eases over ~0.15 s.
- **Spatial world.** `Life` reports what is making noise near the camera; the six nearest are voiced (airliners, light aircraft, helicopters, boats, ships) with pan, distance level and lowpass, and doppler from the closing speed. A city hum fades in over built-up ground at low height. Trains are not in the sim, so there are none to hear.
- **Ground and weather.** Rumble differs on pavement (with runway joint thumps), grass and dirt (Moab, Grand Canyon). Gusts wobble the wind. Rain patters on the canopy from inside the cockpit; thunder is panned and duller when far, on top of the existing delay by distance.
- **One-shots.** Touchdown thump scales with sink rate; gear locks thunk; surface changes bump; airbrake rush. At most 14 one-shots overlap.
- **Sound mix** in the pause menu: Master, Engine, Environment, saved in localStorage.
- **Cost.** Main-thread `update` per frame, 3,000-frame average: 0.011–0.016 ms before, 0.022–0.027 ms after (frame budget 16.7 ms). Audio nodes created across five aircraft builds: 90 before, 179 after; at most six ambient voices are live. I could not read the audio-thread load in Chrome, so frame rate on Low is expected unchanged but was not separately measured.
- **Ground.** In New York and SF the block-and-lot treatment now also reaches lightly green built-up ground (lawns, tree-lined streets) and is stronger, so Bronx and Queens at 500 ft read as a street grid, not pale grey (`docs/sound/bronx-500ft-after.jpg`).

## Sound realism B: callouts, cockpit sounds, radio chatter

- **Spoken callouts** ("Pull up", "Sink rate", "Minimums", "Stall", "Gear", "Bank angle") use the browser's own speech synthesis (`src/voice.js`); nothing is downloaded and nothing leaves the device. Pause menu → Sound mix → Callouts: Off, Lessons (default: only in Flight school lessons and missions) or On. If the browser has no speech synthesis, a short descending chime stands in.
- **Cockpit sounds.** Switch clicks as the gear and flaps start to move and when the engine starts or stops; a gear-down chime when the gear locks down; an overspeed clacker above the aircraft's maximum speed; the stall horn (already there) now bypasses the canopy filter so it is always clear; a soft ping when a mission waypoint is passed.
- **Radio chatter.** On the take-off roll and when descending toward the nearest field, one short line gives the airport's name, wind and runway (on approach, the runway most into the wind), for example "Test Field information. Wind 2 5 0 at 12. Landing runway 27. Report final." Radio chatter: Off, Free flight (default) or Always. Speech cannot be filtered through Web Audio, so the radio feel is a squelch click either side and a bed of static under a slightly faster, lower voice. It never blocks flight, a callout cuts a radio line off, and one line plays at most per departure and per arrival.
- **Settings** (Master, Engine, Environment, Voice, Radio sliders, plus the two buttons) are saved in localStorage. Sound off silences speech too.
- Not checked: how the voices actually sound on other browsers and operating systems. I could only verify the logic (which lines fire, when, at what volume) in a headful Chrome with speech stubbed, not by ear.

## Landing: thresholds, per-aircraft lessons and Landing assist

**What I measured.** A hands-off stabilised 3° approach (`Reset on approach`, no input) arrives at: C172 ~400 ft/min, A5 ~405, TBM ~500, glider ~560, but **A380 ~1,100 and F-35 ~1,000 ft/min**, because the approach is flown at 1.25 × the rotation speed (188 kt for both jets) and a 3° path at that speed is already 1,000 ft/min. Every aircraft was judged by the same limits (hard touchdown above 1.8 m/s = 355 ft/min, **wreck above 4.2 m/s = 830 ft/min**, destroyed above 9 m/s), so both jets crashed hands-off and had to find a flare that takes about 20 % off the sink to survive. Two other rules were also harsh for light aircraft: touching down on grass or dirt at more than 45 kt was always a wreck ("came down away from a runway"), however gentle, and bank over 22° or nose-low over 13° at touchdown was a wreck. Landing on water was a wreck at any speed over 12 kt for every aircraft, the amphibious A5 included.

**What changed** (`src/crash.js`, judgement only, flight model untouched):

| Aircraft | Leniency | Wreck above (m/s, ft/min) | Destroyed above |
|---|---|---|---|
| Heli | 1.0 | 4.2, 830 | 9 |
| C172 | 1.2 | 5.0, 990 | 10.8 |
| Glider | 1.15 | 4.8, 950 | 10.4 |
| A5 | 1.25 | 5.3, 1,030 | 11.3 |
| TBM 930 | 1.35 | 5.7, 1,120 | 12.2 |
| F-35 | 1.6 | 6.7, 1,320 | 14.4 |
| A380 | 1.7 | 7.1, 1,400 | 15.3 |

Angle limits stretch by half as much. A gentle (wheels-down, wings-level, under 2.4 m/s) arrival on grass or dirt is a rough roll-out up to about 80 kt scaled by leniency, no longer a wreck. The A5 can land on water (wreck only above 3.2 m/s, banked over 18° or nose-low over 15°; the hull slows it). A real crash is still a crash: the destroyed tier, a wing in the ground, gear up at speed, a fast arrival off the runway and flying into buildings are unchanged.

**Landing lessons.** Flight school has eight new optional lessons (11–18, no rank points; wings and ranks are unaffected): Landing the C172, the TBM 930, the Icon A5, the A5 on water (the sea lane beside Honolulu), the F-35, the A380, the helicopter (settle onto the marked spot) and the glider (airbrakes, put it inside the box). Each starts on a stabilised approach and uses the existing glidepath / speed / flare cues with per-aircraft target speeds, flare height and copy. Pass is a safe arrival within a gentle sink limit; **Perfect** (a star in the lesson list) adds a gentler sink, a touchdown near the centreline and speed on the target.

**Landing assist.** Pause menu → *Landing assist* (saved, off by default) shows the same path / speed / flare cues in Free flight and missions when lined up on a runway at landing height.

## Owner feedback fixes: setup preview, map controls, cut-off roads

- **Setup preview.** The preview looks down from many kilometres up, and the clear-air haze (and, over Hawaiʻi, the open sea) washed the ground out to blue. The haze is now thinned to 15 % for the preview frames only (restored for flight), and the camera orbits lower and closer. Checked for all 8 areas by default light, plus morning, dusk and night in SF and Rainier.
- **Map controls.** The expanded nav map used to be a fixed picture. It now pans (drag), zooms (scroll, pinch, + / −), centres on the aircraft (C or double-click / double-tap) and resets (0), and a hint strip on the map lists those controls (a touch version on phones). Esc still resumes.
- **Cut-off roads.** Causes found and fixed in `src/roads.js`:
  1. A road was only given to the 2 km tiles that held one of its vertices, so a long straight segment skipped the tiles in between and left a hole in the road. Roads are now registered along every segment (before the fix: 19 Hawaiʻi, 152 SF, 138 New York, 34 Moab and 23 Teton road chunks were missing this way).
  2. Roads stopped at the Graphics reach (5 km High, 3.5 km Medium, 2 km Low), visible from altitude. Motorways, trunks and primaries now carry 2.6× / 2.2× / 1.8× further, as plain ribbons without markings or lamps; secondary and local streets keep the old reach, so Low stays cheap.
  3. Short stretches of water on a road not tagged as a bridge (creeks, culverts, inlets, under 80 m) broke the road; they are now crossed at the level of the far bank.
  Not fixed: tunnels are dropped at bake time, so roads still end at tunnel mouths (it needs a re-bake with tunnel portals); I did not re-bake because the Overpass bake takes hours.

## Owner feedback batch 2: building variety and solid buildings

### Building variety (`src/buildings.js`)

Every baked building is now one of four kinds, judged from its footprint and height: house, shop/office (commercial), shed/warehouse (industrial) or tower. A building's wall material and tint come from a hash of its position, so a street keeps its character from visit to visit.

- **Eight wall materials** in one 256×128 atlas (stucco, brick, clapboard, concrete, glass curtain wall, banded glass, metal, cut stone). Each is scaled to real bay and floor sizes, and each has its own lit-window pattern at night (offices and glass towers keep more windows on than houses, warehouses almost none). A small `onBeforeCompile` patch tiles each cell inside the atlas, using `textureGrad` so there are no mip seams. All walls are still one merged mesh per tile, so there is no extra draw call.
- **Mix by region and kind**, e.g. New York: brick, stone and glass; Honolulu: stucco, clapboard and concrete; Tahoe, Teton and Rainier: clapboard; Moab: stucco and stone; industrial: metal.
- **Shapes**: L-shaped houses and shops (the wing lower than the bar), U-shaped courtyard offices, towers with a podium and a set-back shaft, pitched or flat roofs, and rooftop plant (lift motor rooms, air handlers) on flat roofs.
- **Frame budget**: Medium and Low (`buildingKeep < 0.9`) skip rooftop plant and courtyard shapes, and far New York tiles stay single flat prisms. Headless numbers for the same Honolulu view (13 tiles built): building triangles went from about 54k to about 133k before the Medium/Low trim above, which I did not re-measure. At High the tile counts differed between runs, so I have no clean comparison. Headless software GL is fill-bound and noisy (about 2–3 fps in both builds), so those fps figures say nothing about real GPUs. Real-hardware numbers are still unknown.

### Solid buildings (`src/solids.js`)

Flying into a building, a skyline block, a bridge tower or the crown of the Empire State, Chrysler or One World Trade now crashes the aircraft (the existing "flew into a building" outcome, with the crash sound). Aircraft extremities are tested against upright prisms in a 200 m grid.

- **What is solid**: every building drawn (a tile's solids appear and disappear with its mesh), the NY and SF skyline blocks, each bridge tower leg, cross-strut and cap, the Transamerica Pyramid, and the NY crowns and masts.
- **Tolerance**: footprints are pulled in 1 m and tops lowered 1.2 m, so a wingtip grazing a wall or skimming a roof is not a crash. A slow, gentle arrival on a roof (under 20 kt and 3 m/s down, within 2 m of the roof) is a landing rather than a collision. Both numbers are `ROOF_*` constants in `main.js`.
- **Not solid**: trees, bridge decks and cables, hand-built landmarks other than the above. Flying under a bridge stays safe.
- **Pads and airports** are unaffected: buildings already keep clear of every helipad and airfield, and there are no rooftop helipads in the game. Ghosts, missions and the wingman do not collide.

## Realism 7: living cities

### Road traffic (`src/traffic.js`)

Cars drive the road ribbons the roads module already built, so they sit on bridges and hills exactly as the asphalt does. Cosmetic only: no collision, and nothing reads them back.

- **By day**: one InstancedMesh (body plus cabin, tinted per car; a taxi share in New York, a few long vans). Cars are drawn about twice true size, because a real 4.5 m car is a speck from 500 ft.
- **At night**: the bodies fade out (night level 0.9 to 1) and each car becomes a white point at the nose and a red one at the tail, drawn additively. The lights come on from 0.08 to 0.45, so dusk shows both.
- **Where**: only within about 3 km of the player and below about 3,000 ft above the ground. Above that the traffic is not simulated or drawn. Cars are recycled onto a random road as the player moves, weighted toward the roads near them.
- **Mix**: motorways carry the most traffic and the fastest (about 85–110 km/h), then primaries, secondaries and finally local streets (sparse, 25–45 km/h). Driving on the right.
- **Graphics**: High runs up to 360 cars, Medium about half, Low about 15% (the `roadCars` setting).
- This replaces the old night-only highway dots in `roads.js`.

### Night city lights

- **Windows** (`buildings.js`): each building has an occupancy at night: about one in seven is dark, most show a scatter of windows, and offices and towers blaze brightest. Industrial sheds are dim. The window pattern itself already varies by wall material and by where in the texture each wall starts.
- **Street lamps** (`roads.js`): each lamp now has a pool of warm light on the asphalt, so a street reads as a lit ribbon from above (not on Low).
- **City haze** (`city-glow.js`): a soft warm additive sprite over every built-up kilometre near the player, strength from the number of buildings. Count follows the night-lights setting (High 140, Medium 84, Low 49).
- All of it follows `world.nightLevel`, so it follows the time of day and the Light presets, and daytime is unchanged.

### Scenic start

The New York scenic start was directly over the Statue of Liberty. It is now 1.2 km south and a little west of it, heading 8°, so the statue is ahead on the nose with Manhattan beyond.
