import {
  FEET_PER_METRE,
  FEET_PER_UNIT,
  FPM_PER_MPS,
  GLIDEPATH,
  METRES_PER_UNIT,
  RUNWAY_START_OFFSET_M,
  againstRunway,
  bearingTo,
  controlNames,
  distanceToLines,
  feet,
  pad3,
  turnBetween,
  wrap360,
} from "./school.js";

// Missions: flights with a reason to go somewhere.
//
// A mission is plain data (the list below) plus one of two goal checkers that
// read the flight state every frame, the same way a Flight school goal does.
// A sightseeing tour chains an area's landmarks; a delivery takes off from one
// airfield, lands at another, and says so over the radio. Stars are earned,
// never spent, and nothing is locked behind them.
//
// Adding a mission is adding an object here:
//   tour:     { start: {lat, lon, altitudeFt, heading}, route: [landmark names],
//               radiusM, minAglFt, parSec }
//   delivery: { from: {code, runway}, to: {code, runway}, parSec, brief, arrival }
//   soar:     { start: {lat, lon, mode: "ridge" | "thermal" | "fixed", ...}, minAglFt, and one
//               of aloftSec (stay up) / targetAltFt (reach a height) / target (a landmark to reach),
//               with gainFt or parSec for the second star }
//   follow:   { start: {lat, lon, altitudeFt}, route: [landmark names], formation: {loose, tight, looseShare, tightShare} }
//               A lead aircraft of the same type flies the route; you hold formation on it.
//   rescue:   { start: {pad} | {lat, lon, agl, heading}, stages: [{kind: "hover", name, lat, lon,
//               holdSec, radiusM} | {kind: "land", name, pad, loadSec}], parSec, brief, arrival }
//               A helicopter mission: hover over a spot for the winch, or land on a named helipad.
//   engineout: { start: {lat, lon, altitudeFt (above ground), heading}, failSec: [earliest, latest] (omit for
//               an aircraft that is always engine-out), sites: [{code, runway} | {name, kind, lat, lon}], brief }
//               Emergency training: the engine quits at a moment the game picks inside the window, and the
//               goal is to choose a site and put the aircraft down survivably.
// `rank` is the ladder tier (1 Private, 2 Commercial, 3 Captain, 4 Ace): a recommendation, never a lock.
// `aircraft` is an AIRCRAFT id and `light` a Light preset id. `weather` is
// optional (a Weather preset id, clear when absent) and `windFrom` turns its
// wind to blow from that heading.

const STORE_KEY = "horizon.missions.v1";
/** Landing harder than this on a delivery is a retry, not a star. */
const HARD_LANDING_FPM = 700;
const ARRIVAL_RADIUS_M = 70;

export const MISSIONS = [
  {
    id: "hawaii-tour",
    rank: 1,
    weather: "overcast",
    area: "hawaii",
    type: "tour",
    title: "Diamond Head to Pearl Harbor",
    pitch: "Hanauma Bay, Diamond Head, Waikīkī and Pearl Harbor along the south shore.",
    aircraft: "c172",
    light: "default",
    start: { lat: 21.25, lon: -157.65, altitudeFt: 2000, heading: 275 },
    route: ["Hanauma Bay", "Diamond Head", "Waikīkī", "Pearl Harbor"],
    radiusM: 1500,
    minAglFt: 400,
    parSec: 990,
  },
  {
    id: "hawaii-dusk-delivery",
    rank: 2,
    area: "hawaii",
    type: "delivery",
    title: "Dusk parcel to Port Allen",
    pitch: "A short hop across Kauaʻi to a 2,400 ft strip, as the light goes.",
    aircraft: "c172",
    light: "dusk",
    from: { code: "PHLI", runway: "03" },
    to: { code: "PHPA", runway: "09" },
    parSec: 960,
    brief: "Līhuʻe, you're cleared. One parcel for Port Allen, a short strip on the south shore. Light's fading, so mind the landing light (L).",
    arrival: "Port Allen, parcel delivered. They'll be glad of that before dark.",
  },
  {
    id: "gc-rim-to-north",
    rank: 1,
    weather: "scattered",
    area: "grand-canyon",
    type: "tour",
    title: "Village to the North Rim",
    pitch: "Cross the canyon from Grand Canyon Village to Bright Angel Point.",
    aircraft: "c172",
    light: "default",
    start: { lat: 35.972, lon: -112.12, altitudeFt: 8500, heading: 5 },
    route: ["Grand Canyon Village", "Mather Point", "Phantom Ranch", "Bright Angel Point"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 810,
  },
  {
    id: "gc-sunset-rim",
    rank: 2,
    area: "grand-canyon",
    type: "tour",
    title: "South Rim at sunset",
    pitch: "Desert View to the Village along the rim, in the TBM, in golden light.",
    aircraft: "tbm",
    light: "golden",
    start: { lat: 36.0, lon: -111.8, altitudeFt: 9000, heading: 270 },
    route: ["Desert View Watchtower", "Grandview Point", "Mather Point", "Grand Canyon Village"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 540,
  },
  {
    id: "teton-valley-tour",
    rank: 1,
    area: "grand-teton",
    type: "tour",
    title: "Jackson Hole valley floor",
    pitch: "Mormon Row, Jenny Lake, Jackson Lake and Oxbow Bend under the range.",
    aircraft: "c172",
    light: "default",
    start: { lat: 43.58, lon: -110.7, altitudeFt: 9500, heading: 350 },
    route: ["Mormon Row", "Jenny Lake", "Jackson Lake", "Oxbow Bend"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 1290,
  },
  {
    id: "teton-pass-delivery",
    rank: 2,
    weather: "windy",
    // Out of the east, across runway 04 at Driggs.
    windFrom: 100,
    area: "grand-teton",
    type: "delivery",
    title: "Over the pass to Driggs",
    pitch: "Jackson Hole to Teton Valley in the TBM, over Teton Pass.",
    aircraft: "tbm",
    light: "default",
    from: { code: "KJAC", runway: "01" },
    to: { code: "KDIJ", runway: "04" },
    parSec: 660,
    brief: "Jackson, parcel for Driggs on the far side of the Tetons. Climb well above the pass, then come down the valley to runway 04.",
    arrival: "Driggs, delivered. That's a long way to go for a parcel. Well flown.",
  },
  {
    id: "tahoe-lake-tour",
    rank: 1,
    area: "tahoe",
    type: "tour",
    title: "Round the lake",
    pitch: "Emerald Bay, Stateline, mid-lake and Sand Harbor, high over the water.",
    aircraft: "c172",
    light: "default",
    start: { lat: 38.97, lon: -120.05, altitudeFt: 9200, heading: 250 },
    route: ["Emerald Bay", "Stateline", "Lake Tahoe", "Sand Harbor"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 1380,
  },
  {
    id: "tahoe-dawn-fog-tour",
    rank: 2,
    area: "tahoe",
    type: "tour",
    title: "Dawn above the mist",
    pitch: "Valley fog lies on the lake at first light. Fly down the east shore from Sand Harbor, over the mist to Emerald Bay and Stateline.",
    aircraft: "c172",
    light: "morning",
    weather: "valley-fog",
    start: { lat: 39.23, lon: -119.9, altitudeFt: 8800, heading: 205 },
    route: ["Sand Harbor", "Lake Tahoe", "Emerald Bay", "Stateline"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 1200,
  },
  {
    id: "tahoe-golden-delivery",
    rank: 2,
    area: "tahoe",
    type: "delivery",
    title: "Golden-hour mail to Truckee",
    pitch: "Lake Tahoe Airport to Truckee Tahoe over the Sierra crest.",
    aircraft: "c172",
    light: "golden",
    from: { code: "KTVL", runway: "18" },
    to: { code: "KTRK", runway: "11" },
    parSec: 1470,
    brief: "South Tahoe, mail for Truckee. Fly north over the lake, keep well above the ridge, and land runway 11.",
    arrival: "Truckee, mail delivered. Nice flying.",
  },
  {
    id: "rainier-glacier-tour",
    rank: 2,
    weather: "storm",
    area: "rainier",
    type: "tour",
    title: "Rainier's glaciers",
    pitch: "Mowich Lake, Carbon Glacier, Sunrise and Emmons Glacier around the mountain.",
    aircraft: "c172",
    light: "default",
    start: { lat: 46.82, lon: -121.87, altitudeFt: 12000, heading: 5 },
    route: ["Mowich Lake", "Carbon Glacier", "Sunrise", "Emmons Glacier"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 1050,
  },
  {
    id: "rainier-strip-delivery",
    rank: 3,
    area: "rainier",
    type: "delivery",
    title: "Packwood to Morton",
    pitch: "Two short strips west down the Cowlitz valley.",
    aircraft: "c172",
    light: "default",
    from: { code: "55S", runway: "01" },
    to: { code: "39P", runway: "07" },
    parSec: 1380,
    brief: "Packwood, one box for Morton. Both strips are short, so fly the approach slow and land on the numbers.",
    arrival: "Morton, box delivered. Short strip, nicely done.",
  },
  {
    id: "moab-canyonlands-tour",
    rank: 1,
    area: "moab",
    type: "tour",
    title: "Island in the Sky",
    pitch: "Dead Horse Point, Mesa Arch, Grand View Point and the Confluence.",
    aircraft: "c172",
    light: "default",
    start: { lat: 38.5, lon: -109.7, altitudeFt: 7500, heading: 225 },
    route: ["Dead Horse Point", "Mesa Arch", "Grand View Point", "The Confluence"],
    radiusM: 1500,
    minAglFt: 500,
    parSec: 1140,
  },
  {
    id: "moab-bush-delivery",
    rank: 3,
    area: "moab",
    type: "delivery",
    title: "Bush strip at Sky Ranch",
    pitch: "A parcel to a 3,700 ft gravel strip in the Icon A5, in golden light.",
    aircraft: "a5",
    light: "golden",
    from: { code: "KCNY", runway: "03" },
    to: { code: "UT53", runway: "12" },
    parSec: 1350,
    brief: "Canyonlands, one parcel for Sky Ranch, a bush strip down the valley. Land on runway 12 and keep it gentle.",
    arrival: "Sky Ranch, parcel delivered. Bush flying at its best.",
  },
  {
    id: "teton-ridge-run",
    rank: 3,
    area: "grand-teton",
    type: "soar",
    title: "Teton ridge run",
    pitch: "No engine. Work the west wind on the face of the range for six minutes and finish no lower than you began.",
    aircraft: "glider",
    light: "midday",
    weather: "windy",
    windFrom: 265,
    start: { lat: 43.741, lon: -110.8024, mode: "ridge", radiusM: 6000 },
    aloftSec: 360,
    holdFt: 200,
    gainFt: 1000,
    minAglFt: 250,
    brief: "Wind into the slope is rising air. Fly along the face, a little out from the rock, and let it carry you.",
  },
  {
    id: "canyon-rim-thermals",
    rank: 3,
    area: "grand-canyon",
    type: "soar",
    title: "Canyon rim thermals",
    pitch: "Find the cumulus over the sunlit rock and circle up to 10,500 ft.",
    aircraft: "glider",
    light: "midday",
    weather: "scattered",
    start: { lat: 35.9985, lon: -111.9875, mode: "thermal", radiusM: 6000 },
    targetAltFt: 10500,
    parSec: 480,
    minAglFt: 400,
    brief: "Warm air rises off the dark rock and is topped by a cumulus. Bank into the lift and circle to stay in it.",
  },
  {
    id: "tahoe-shore-lift",
    rank: 1,
    area: "tahoe",
    type: "rescue",
    title: "Emerald Bay shore lift",
    pitch: "Winch a stranded paddler off the rocks at Emerald Bay and fly them back to Stateline.",
    aircraft: "heli",
    light: "golden",
    weather: "clear",
    start: { pad: "Stateline" },
    stages: [
      { kind: "hover", name: "the paddler on the shore", lat: 38.9535, lon: -120.1002, holdSec: 6, radiusM: 35, line: "A paddler is waiting on the rocks at Emerald Bay." },
      { kind: "land", name: "the Stateline pad", pad: "Stateline" },
    ],
    parSec: 420,
    brief: "Emerald Bay, kayaker stuck on the rocks below the road. Hover over them and hold steady for the winch.",
    arrival: "Stateline, paddler safe and warm. A clean lift.",
  },
  {
    id: "gc-ledge-lift",
    rank: 2,
    area: "grand-canyon",
    type: "rescue",
    title: "Hiker on the ledge",
    pitch: "Lift an injured hiker from a ledge in the inner gorge and bring them up to the rim pad.",
    aircraft: "heli",
    light: "midday",
    weather: "clear",
    start: { pad: "Grand Canyon Village" },
    stages: [
      { kind: "hover", name: "the hiker on the ledge", lat: 36.0771, lon: -112.1282, holdSec: 8, radiusM: 30, line: "The hiker is on a ledge in the gorge below the rim." },
      { kind: "land", name: "the rim pad", pad: "Grand Canyon Village" },
    ],
    parSec: 540,
    brief: "Grand Canyon Village, injured hiker on a ledge in the inner gorge. Go down over the marker, hold a hover and lift them.",
    arrival: "Rim pad, hiker handed to the paramedics. Well done.",
  },
  {
    id: "hawaii-night-transfer",
    rank: 2,
    area: "hawaii",
    type: "rescue",
    title: "Night hospital transfer",
    pitch: "Pick up a patient at Queen's and fly them across Oʻahu to Tripler, after dark.",
    aircraft: "heli",
    light: "night",
    weather: "clear",
    start: { lat: 21.2793, lon: -157.8292, agl: 1200, heading: 345 },
    stages: [
      { kind: "land", name: "the Queen's pad", pad: "Queen's Medical Center", loadSec: 6, line: "Land on the pad and wait while the patient is loaded." },
      { kind: "land", name: "the Tripler pad", pad: "Tripler Medical Center" },
    ],
    parSec: 480,
    brief: "Honolulu, patient waiting at Queen's, destination Tripler. The pads are lit; the landing light is on L.",
    arrival: "Tripler, patient handed over. A calm night flight.",
  },
  {
    id: "teton-summit-rescue",
    rank: 3,
    area: "grand-teton",
    type: "rescue",
    title: "Teton summit rescue",
    pitch: "A climber is stuck on the shoulder of the Grand in rising wind. Winch them off and fly them to Jenny Lake.",
    aircraft: "heli",
    light: "default",
    weather: "windy",
    windFrom: 250,
    start: { pad: "Jenny Lake" },
    stages: [
      { kind: "hover", name: "the climber near the summit", lat: 43.7385, lon: -110.7985, holdSec: 8, radiusM: 30, line: "The climber is on a shoulder below the summit." },
      { kind: "land", name: "the Jenny Lake pad", pad: "Jenny Lake" },
    ],
    parSec: 600,
    brief: "Jenny Lake, climber injured high on the Grand. Wind is up on the ridge, so come in gently and hold the hover.",
    arrival: "Jenny Lake, climber on the ground and talking. That was hard flying.",
  },
  {
    id: "rainier-glacier-rescue",
    rank: 4,
    area: "rainier",
    type: "rescue",
    title: "Glacier rescue at Emmons",
    pitch: "A climbing party has a casualty on the Emmons Glacier, in a storm. Fly them down to Sunrise.",
    aircraft: "heli",
    light: "default",
    weather: "storm",
    start: { pad: "Paradise" },
    stages: [
      { kind: "hover", name: "the casualty on the glacier", lat: 46.8655, lon: -121.728, holdSec: 8, radiusM: 35, line: "The party is on the Emmons Glacier, in the storm." },
      { kind: "land", name: "the Sunrise pad", pad: "Sunrise" },
    ],
    parSec: 720,
    brief: "Paradise, a casualty on the Emmons Glacier in poor weather. Stay above the ice, hold a hover and bring them down to Sunrise.",
    arrival: "Sunrise, casualty with the medics. A steady hand in poor weather.",
  },
  {
    id: "moab-cross-country",
    rank: 4,
    area: "moab",
    type: "soar",
    title: "Island in the Sky cross-country",
    pitch: "Glide from Grand View Point to Dead Horse Point, using thermals to make the distance.",
    aircraft: "glider",
    light: "midday",
    weather: "clear",
    start: { lat: 38.311, lon: -109.858, mode: "fixed", altitudeFt: 8200 },
    target: "Dead Horse Point",
    radiusM: 1500,
    parSec: 840,
    minAglFt: 300,
    brief: "Twenty kilometres of rock and sky. Thermals are the only engine you have.",
  },
  {
    id: "hawaii-wingman",
    rank: 1,
    area: "hawaii",
    type: "follow",
    title: "Follow the leader: south shore",
    pitch: "Hold formation on a lead aircraft from Makapuʻu to Waikīkī. It calls the landmarks.",
    aircraft: "c172",
    light: "default",
    start: { lat: 21.33, lon: -157.6, altitudeFt: 2000 },
    route: ["Makapuʻu Point", "Hanauma Bay", "Diamond Head", "Waikīkī"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  {
    id: "gc-wingman",
    rank: 2,
    area: "grand-canyon",
    type: "follow",
    title: "Follow the leader: the South Rim",
    pitch: "Desert View to Phantom Ranch on a lead's wing, high over the rim.",
    aircraft: "c172",
    light: "default",
    start: { lat: 36.0, lon: -111.8, altitudeFt: 9000 },
    route: ["Desert View Watchtower", "Grandview Point", "Mather Point", "Phantom Ranch"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  {
    id: "teton-wingman",
    rank: 2,
    area: "grand-teton",
    type: "follow",
    title: "Follow the leader: under the range",
    pitch: "Up the valley past Jenny Lake to Oxbow Bend, tucked in beside the lead.",
    aircraft: "c172",
    light: "default",
    start: { lat: 43.62, lon: -110.74, altitudeFt: 9500 },
    route: ["Jenny Lake", "Jackson Lake", "Oxbow Bend"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  {
    id: "tahoe-wingman",
    rank: 2,
    area: "tahoe",
    type: "follow",
    title: "Follow the leader: across the lake",
    pitch: "Emerald Bay, Stateline and out over mid-lake, flying wing on a lead.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 38.97, lon: -120.05, altitudeFt: 9200 },
    route: ["Emerald Bay", "Stateline", "Lake Tahoe", "Sand Harbor"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  {
    id: "sf-gate-tour",
    rank: 1,
    weather: "fog",
    area: "sf-bay",
    type: "tour",
    title: "Golden Gate to the Rock",
    pitch: "Over Karl's fog and the bridge towers, then Alcatraz and the Bay Bridge, at golden hour.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 37.822, lon: -122.575, altitudeFt: 1500, heading: 90 },
    route: ["Golden Gate Bridge", "Alcatraz", "Bay Bridge"],
    radiusM: 1500,
    minAglFt: 400,
    parSec: 600,
  },
  {
    id: "sf-tam-diablo-tour",
    rank: 2,
    area: "sf-bay",
    type: "tour",
    title: "Mount Tam to Mount Diablo",
    pitch: "From the Marin summit across Angel Island and Berkeley to the East Bay's tallest peak.",
    aircraft: "tbm",
    light: "default",
    start: { lat: 37.95, lon: -122.66, altitudeFt: 4000, heading: 130 },
    route: ["Mount Tamalpais", "Angel Island", "Berkeley Campanile", "Mount Diablo"],
    radiusM: 1800,
    minAglFt: 500,
    parSec: 900,
  },
  {
    id: "sf-marin-delivery",
    rank: 2,
    area: "sf-bay",
    type: "delivery",
    title: "Parcel to Gnoss Field",
    pitch: "Out of San Francisco, up the bay and across to Novato's little strip.",
    aircraft: "c172",
    light: "default",
    from: { code: "KSFO", runway: "1R" },
    to: { code: "KDVO", runway: "31" },
    parSec: 1400,
    brief: "San Francisco, one parcel for Gnoss Field in Novato. Climb out over the bay, keep clear of the Class B shelf, and come in on runway 31.",
    arrival: "Gnoss Field, delivered. A quiet strip after the big airport.",
  },
  {
    id: "sf-night-arrival",
    rank: 3,
    area: "sf-bay",
    type: "delivery",
    title: "Night arrival into San Francisco",
    pitch: "Oakland to SFO after dark, over the lit bridge, to runway 28R.",
    aircraft: "c172",
    light: "night",
    from: { code: "KOAK", runway: "30" },
    to: { code: "KSFO", runway: "28R" },
    parSec: 540,
    brief: "Oakland, short hop across the bay to San Francisco. The Bay Bridge is lit; runway 28R at SFO. Landing light on L.",
    arrival: "San Francisco, on the ground. A good night landing at a busy field.",
  },
  {
    id: "sf-bay-rescue",
    rank: 3,
    area: "sf-bay",
    type: "rescue",
    title: "Kayaker off Alcatraz",
    pitch: "Lift a stranded kayaker in the cold water east of Alcatraz and fly them to San Francisco General.",
    aircraft: "heli",
    light: "default",
    weather: "clear",
    start: { lat: 37.842, lon: -122.47, agl: 1000, heading: 100 },
    stages: [
      { kind: "hover", name: "the kayaker", lat: 37.8262, lon: -122.4155, holdSec: 8, radiusM: 30, line: "The kayaker is in the water just east of the island. Hover over the marker." },
      { kind: "land", name: "the hospital pad", pad: "SF General Hospital" },
    ],
    parSec: 540,
    brief: "San Francisco Bay, kayaker in trouble off Alcatraz. Go over the marker, hold a hover and lift them, then take them to SF General.",
    arrival: "SF General, kayaker handed to the trauma team. Well done.",
  },
  {
    id: "sf-wingman",
    rank: 1,
    area: "sf-bay",
    type: "follow",
    title: "Follow the leader: across the Gate",
    pitch: "Fly wing on a lead from the Marin Headlands over the Golden Gate to the city.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 37.83, lon: -122.57, altitudeFt: 1500 },
    route: ["Marin Headlands", "Golden Gate Bridge", "Alcatraz", "Transamerica Pyramid"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  {
    id: "ny-hudson-tour",
    rank: 1,
    area: "new-york",
    type: "tour",
    title: "Hudson River tour",
    pitch: "From the Statue of Liberty up the Hudson, past the towers of Lower Manhattan and the Intrepid, to the George Washington Bridge at golden hour.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 40.672, lon: -74.04, altitudeFt: 1100, heading: 8 },
    route: ["Statue of Liberty", "One World Trade Center", "Intrepid", "George Washington Bridge"],
    radiusM: 1100,
    minAglFt: 400,
    parSec: 780,
  },
  {
    id: "ny-skyscraper-tour",
    rank: 2,
    area: "new-york",
    type: "tour",
    title: "Skyscraper tour",
    pitch: "One World Trade, the Empire State, the Chrysler crown, then the green rectangle of Central Park.",
    aircraft: "c172",
    light: "default",
    start: { lat: 40.693, lon: -74.035, altitudeFt: 1500, heading: 20 },
    route: ["One World Trade Center", "Empire State Building", "Chrysler Building", "Central Park"],
    radiusM: 900,
    minAglFt: 500,
    parSec: 660,
  },
  {
    id: "ny-teb-jfk-delivery",
    rank: 2,
    area: "new-york",
    type: "delivery",
    title: "Parcel from Teterboro to Kennedy",
    pitch: "Teterboro to JFK, around the city and in over the water to runway 31L.",
    aircraft: "tbm",
    light: "default",
    from: { code: "KTEB", runway: "6" },
    to: { code: "KJFK", runway: "31L" },
    parSec: 960,
    brief: "Teterboro, one parcel for Kennedy. Skirt the skyline, come around the south side over Jamaica Bay, and land on 31L, a long runway with water on the approach.",
    arrival: "Kennedy, parcel delivered. A very big airport after a small one.",
  },
  {
    id: "ny-lga-night",
    rank: 3,
    area: "new-york",
    type: "delivery",
    title: "Night arrival into LaGuardia",
    pitch: "Newark to LaGuardia after dark, with the whole skyline lit, to runway 22 over Flushing Bay.",
    aircraft: "c172",
    light: "night",
    from: { code: "KEWR", runway: "4L" },
    to: { code: "KLGA", runway: "22" },
    parSec: 780,
    brief: "Newark, short hop to LaGuardia. Runway 22 is short and hemmed in by water. Landing light on L.",
    arrival: "LaGuardia, on the ground. A tight runway and a lit city: well flown.",
  },
  {
    id: "ny-heli-transfer",
    rank: 2,
    area: "new-york",
    type: "rescue",
    title: "Heliport to hospital",
    pitch: "Lift off the Downtown Manhattan Heliport and cross the island to NewYork-Presbyterian.",
    aircraft: "heli",
    light: "default",
    weather: "clear",
    start: { pad: "Downtown Manhattan Heliport" },
    stages: [
      { kind: "land", name: "the hospital pad", pad: "NewYork-Presbyterian", line: "Patient aboard. Fly up the East River and land on the pad." },
    ],
    parSec: 420,
    brief: "Downtown heliport, patient aboard for NewYork-Presbyterian. Stay low and clear of the bridges, and land on the hospital pad.",
    arrival: "NewYork-Presbyterian, patient handed over. Well done.",
  },
  {
    id: "ny-wingman",
    rank: 1,
    area: "new-york",
    type: "follow",
    title: "Follow the leader: up the Hudson",
    pitch: "Fly wing on a lead from the Statue of Liberty past the Intrepid to the George Washington Bridge.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 40.675, lon: -74.045, altitudeFt: 1300 },
    route: ["Statue of Liberty", "One World Trade Center", "Intrepid", "George Washington Bridge"],
    formation: { loose: 350, tight: 200, looseShare: 0.6, tightShare: 0.5 },
  },
  // -------------------------------------------------------------------------
  // Emergency training: the engine quits and you choose where to land.
  // -------------------------------------------------------------------------
  {
    id: "eo-kalaeloa",
    rank: 1,
    area: "hawaii",
    type: "engineout",
    title: "Engine out: runway in reach",
    pitch: "Training: the engine quits over the Ewa plain. Fly best glide and work out which runway you can make.",
    aircraft: "c172",
    light: "midday",
    start: { lat: 21.325, lon: -158.035, altitudeFt: 3000, heading: 250 },
    failSec: [25, 50],
    sites: [{ code: "PHJR", runway: "04R" }],
    brief: "Training flight. When the engine quits: pitch for best glide, pick one site, and commit to it.",
  },
  {
    id: "eo-wahiawa-field",
    rank: 1,
    area: "hawaii",
    type: "engineout",
    title: "Engine out: no airport, only fields",
    pitch: "Training: the engine quits over central Oahu with no runway in range. Choose a field and land straight in.",
    aircraft: "c172",
    light: "morning",
    start: { lat: 21.515, lon: -158.03, altitudeFt: 2500, heading: 180 },
    failSec: [20, 45],
    sites: [{ name: "The open field", kind: "field", lat: 21.4879, lon: -158.0329 }],
    brief: "No runway is within glide. Pick the longest open ground, line up into the wind and keep the speed up until the flare.",
  },
  {
    id: "eo-dillingham-turbo",
    rank: 2,
    area: "hawaii",
    type: "engineout",
    title: "Engine out: turboprop on the north shore",
    pitch: "Training: a fast aircraft glides a long way, but only if you hold the speed. Make Dillingham from 4,000 ft.",
    aircraft: "tbm",
    light: "default",
    start: { lat: 21.6, lon: -158.15, altitudeFt: 4000, heading: 260 },
    failSec: [25, 50],
    sites: [{ code: "PHDH", runway: "08" }],
    brief: "Hold best glide, then plan a downwind and base. The turbine spools down quickly, so do not wait for it.",
  },
  {
    id: "eo-teton-valley",
    rank: 2,
    area: "grand-teton",
    type: "engineout",
    title: "Engine out: Jackson Hole valley",
    pitch: "Training: the engine quits over the valley floor. One runway is in range, and so is open sagebrush.",
    aircraft: "tbm",
    light: "midday",
    start: { lat: 43.7, lon: -110.75, altitudeFt: 4000, heading: 180 },
    failSec: [25, 50],
    sites: [{ code: "KJAC", runway: "19" }, { name: "The sagebrush flat", kind: "field", lat: 43.6425, lon: -110.7922 }],
    brief: "A runway is the best surface, but only if you can reach it with energy to spare. Otherwise take the open ground.",
  },
  {
    id: "eo-tahoe-climbout",
    rank: 2,
    area: "tahoe",
    type: "engineout",
    title: "Engine out: low after takeoff",
    pitch: "Training: the engine quits just after takeoff. Turning back is the trap. Learn to land straight ahead.",
    aircraft: "c172",
    light: "morning",
    start: { lat: 38.905, lon: -119.9953, altitudeFt: 700, heading: 0 },
    failSec: [3, 7],
    sites: [{ name: "The meadow ahead", kind: "field", lat: 38.917, lon: -119.9898 }],
    trap: true,
    brief: "Below about 1,000 ft there is not enough height to turn back. Lower the nose, then choose a spot within thirty degrees of straight ahead.",
  },
  {
    id: "eo-moab-mesa",
    rank: 2,
    area: "moab",
    type: "engineout",
    title: "Engine out: canyon country",
    pitch: "Training: the engine quits over broken desert. The runway is close, but the ground between is rough.",
    aircraft: "c172",
    light: "golden",
    start: { lat: 38.71, lon: -109.7, altitudeFt: 3500, heading: 320 },
    failSec: [25, 55],
    sites: [{ code: "KCNY", runway: "03" }],
    brief: "Keep the glide steady and avoid the ridges. If the runway is out of reach, a flat dry wash is better than rock.",
  },
  {
    id: "eo-redwood-city",
    rank: 3,
    area: "sf-bay",
    type: "engineout",
    title: "Engine out: hills and a bay",
    pitch: "Training: the engine quits west of the bay with water on one side and hills on the other. Choose your ground.",
    aircraft: "c172",
    light: "midday",
    start: { lat: 37.48, lon: -122.28, altitudeFt: 3000, heading: 90 },
    failSec: [25, 50],
    sites: [{ code: "KSQL", runway: "30" }],
    brief: "Water and buildings are not landing sites. Keep the runway in range, or head for the open ground beside it.",
  },
  {
    id: "eo-glider-spot",
    rank: 2,
    area: "tahoe",
    type: "engineout",
    title: "Dead stick: the spot landing",
    pitch: "Training: a glider is always engine-out. Judge your height and land on the runway with the airbrakes.",
    aircraft: "glider",
    light: "midday",
    start: { lat: 39.3, lon: -120.075, altitudeFt: 3000, heading: 290 },
    sites: [{ code: "KTRK", runway: "20" }],
    brief: "No engine to save you. Hold your best glide, fly a pattern, and use the airbrakes to place the touchdown.",
  },
];

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export function loadMissionProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    return saved && typeof saved === "object" && saved.missions ? saved : { missions: {} };
  } catch {
    return { missions: {} };
  }
}

function saveMissionProgress(progress) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(progress));
  } catch {
    // Private windows and full storage: the flight still counts for this visit.
  }
}

export const starText = (count) => "★".repeat(count) + "☆".repeat(3 - count);

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

const minutes = (seconds) => `${Math.floor(seconds / 60)}:${Math.round(seconds % 60).toString().padStart(2, "0")}`;

/** Chains an area's landmarks in order; stars for finishing, par time and safe altitude. */
class TourGoal {
  constructor({ waypoints, parSec, minAglFt }) {
    this.waypoints = waypoints;
    this.parSec = parSec;
    this.minAglFt = minAglFt;
    this.next = 0;
    this.lowFor = 0;
    this.safe = true;
    this.justPassed = null;
    this.justAt = 0;
    this.startMetres = null;
  }

  update(dt, flight) {
    const keys = controlNames();
    const target = this.waypoints[this.next];
    const metres = Math.hypot(flight.x - target.x, flight.z - target.z) * METRES_PER_UNIT;
    this.startMetres ??= Math.max(metres, 1);

    // The bonus star: never close to the terrain below.
    if (flight.airborne && flight.agl < this.minAglFt) this.lowFor += dt;
    else this.lowFor = Math.max(0, this.lowFor - dt * 2);
    if (this.lowFor > 1.5) this.safe = false;

    if (metres <= target.radius) {
      this.justPassed = target.name;
      this.justAt = flight.elapsed;
      this.next += 1;
      if (this.next >= this.waypoints.length) {
        const par = flight.elapsed <= this.parSec;
        const stars = [true, par, this.safe];
        const count = stars.filter(Boolean).length;
        const verdict = count === 3 ? "A perfect tour: on time and never close to the terrain."
          : count === 2 ? (par ? "On time, but the terrain got close a few times. Fly a little higher."
            : "Safely done, a little over par. Cut the corners next time.")
            : "Tour complete. Fly it again to beat par and keep clear of the terrain.";
        return { pass: true, stars, detail: verdict };
      }
      return this.update(0, flight);
    }

    const bearing = bearingTo(flight, target);
    const off = turnBetween(flight.heading, bearing);
    const stop = `${this.next + 1} of ${this.waypoints.length}`;
    let line;
    if (this.lowFor > 0.5) line = `Terrain close below. Climb (${keys.back}) and keep at least ${feet(this.minAglFt)} ft above the ground.`;
    else if (this.justPassed && flight.elapsed - this.justAt < 5) line = `${this.justPassed}. Nicely done. Now ${target.name}, bearing ${pad3(bearing)}°.`;
    else if (Math.abs(off) > 25) line = `${target.name} is off to your ${off > 0 ? "right" : "left"}. Turn ${off > 0 ? "right" : "left"} (${off > 0 ? keys.right : keys.left}) toward ${pad3(bearing)}°.`;
    else line = `Straight ahead: ${target.name}, ${(metres / 1000).toFixed(1)} km. Check the Nav map if you lose it.`;

    return {
      line,
      label: `Stop ${stop} · ${target.name} · ${pad3(bearing)}°`,
      value: `${(metres / 1000).toFixed(1)} km`,
      progress: (this.next + 1 - Math.min(1, metres / this.startMetres)) / this.waypoints.length,
      marker: { x: target.x, z: target.z },
    };
  }
}

/**
 * A glider flight with no engine: stay aloft, reach a height, or reach a
 * distant point. Landing short ends it. Stars: finish, then either a climb
 * (`gainFt`) or the par time, then never close to the ground.
 */
class SoarGoal {
  constructor({ aloftSec, holdFt, targetAltFt, climbFt, gainFt, parSec, minAglFt, destination, radiusM, targetName }) {
    this.aloftSec = aloftSec;
    this.holdFt = holdFt;
    this.targetAltFt = targetAltFt;
    this.climbFt = climbFt;
    this.gainFt = gainFt;
    this.parSec = parSec;
    this.minAglFt = minAglFt;
    this.destination = destination;
    this.radiusM = radiusM ?? 1500;
    this.targetName = targetName;
    this.startAlt = null;
    this.maxAlt = 0;
    this.lowFor = 0;
    this.safe = true;
    this.grounded = 0;
    this.startMetres = null;
  }

  rewound() {
    this.grounded = 0;
  }

  stars(flight, finished) {
    const second = this.gainFt != null ? this.maxAlt - this.startAlt >= this.gainFt : flight.elapsed <= this.parSec;
    return [finished, second, this.safe];
  }

  update(dt, flight) {
    this.startAlt ??= flight.altFt;
    // A climb set relative to wherever the flight starts (the Daily Flight's).
    if (this.climbFt != null && this.targetAltFt == null) this.targetAltFt = this.startAlt + this.climbFt;
    this.maxAlt = Math.max(this.maxAlt, flight.altFt);
    if (flight.airborne && flight.agl < this.minAglFt) this.lowFor += dt;
    else this.lowFor = Math.max(0, this.lowFor - dt * 2);
    if (this.lowFor > 1.5) this.safe = false;
    if (!flight.airborne) this.grounded += dt;
    else this.grounded = 0;

    let metres = 0;
    let done = false;
    let label;
    let value;
    let progress;
    let marker;
    if (this.aloftSec != null) {
      // Time alone is not enough: a glider that just drifts down the slope has not
      // soared. When `holdFt` is set it must also still be that near its start height.
      done = flight.elapsed >= this.aloftSec && (this.holdFt == null || flight.altFt >= this.startAlt - this.holdFt);
      const holding = flight.elapsed >= this.aloftSec && !done;
      label = holding ? `Aloft ${minutes(this.aloftSec)} · climb back to your start height` : `Aloft ${minutes(flight.elapsed)} of ${minutes(this.aloftSec)}`;
      value = `${feet(Math.max(0, this.maxAlt - this.startAlt))} ft gained`;
      progress = Math.min(flight.elapsed / this.aloftSec, 0.99);
    } else if (this.targetAltFt != null) {
      done = flight.altFt >= this.targetAltFt;
      label = `Climb to ${feet(this.targetAltFt)} ft`;
      value = `${feet(Math.max(0, this.targetAltFt - flight.altFt))} ft to go`;
      progress = (flight.altFt - this.startAlt) / Math.max(1, this.targetAltFt - this.startAlt);
    } else {
      metres = Math.hypot(flight.x - this.destination.x, flight.z - this.destination.z) * METRES_PER_UNIT;
      this.startMetres ??= Math.max(metres, 1);
      done = metres <= this.radiusM;
      label = `Glide to ${this.targetName}`;
      value = `${(metres / 1000).toFixed(1)} km`;
      progress = 1 - Math.min(1, metres / this.startMetres);
      marker = { x: this.destination.x, z: this.destination.z };
    }

    if (done) {
      const stars = this.stars(flight, true);
      const count = stars.filter(Boolean).length;
      const detail = count === 3 ? "A clean flight: you found the lift and stayed well clear of the ground."
        : !stars[1] ? (this.gainFt != null ? "You stayed up. Look for stronger lift to climb higher."
          : "You made it, a little slower than par. Stay in the strong lift longer.")
          : "You made it, but the ground came close. Keep more height in hand.";
      return { pass: true, stars, detail };
    }
    if (this.grounded > 2) {
      const far = metres ? ` ${(metres / 1000).toFixed(1)} km short.` : "";
      return { fail: `You touched down.${far} Look for lift: the vario, the cumulus, wind on a slope.` };
    }

    const keys = controlNames();
    let line;
    if (this.lowFor > 0.5) line = `Close to the ground. Turn away from the slope and look for lift (${keys.left}/${keys.right}).`;
    else if (flight.lift > 1) line = "In lift. Stay with it: circle if it is a thermal, fly along the slope if it is a ridge.";
    else if (flight.lift < -1) line = "Sinking air. Leave it: turn out toward the sun-lit rock or back to the slope.";
    else if (this.destination) line = `Make for ${this.targetName}, bearing ${pad3(bearingTo(flight, this.destination))}°. Cumulus mark the thermals on the way.`;
    else line = "No lift here. Look for a cumulus, or the windward side of a slope.";
    return { line, label, value, progress, marker };
  }
}

/** Takeoff, flight and a landing at the destination, with radio lines either end. */
class DeliveryGoal {
  constructor({ destination, parSec, brief, arrival, targetSpeed, toName }) {
    this.destination = destination;
    this.parSec = parSec;
    this.brief = brief;
    this.arrival = arrival;
    this.targetSpeed = targetSpeed;
    this.toName = toName;
    this.flown = 0;
    this.armedAt = null;
    this.settled = 0;
    this.startMetres = null;
  }

  rewound(flight) {
    if (!flight.airborne) {
      this.flown = 0;
      this.armedAt = null;
    }
    this.settled = 0;
  }

  update(dt, flight) {
    const keys = controlNames();
    const dest = this.destination;
    const metres = Math.hypot(flight.x - dest.x, flight.z - dest.z) * METRES_PER_UNIT;
    this.startMetres ??= Math.max(metres, 1);
    if (flight.airborne) this.flown += dt;
    // A wheel brushing the runway just after liftoff is not a landing.
    if (this.armedAt == null && flight.agl > 150) this.armedAt = flight.elapsed;
    const td = this.armedAt != null && flight.touchdown?.t >= this.armedAt ? flight.touchdown : null;

    if (td) {
      const atDestination = td.onPavement && distanceToLines(dest.lines, td.x, td.z) < ARRIVAL_RADIUS_M;
      if (!atDestination) {
        return { fail: `That wasn't ${this.toName}. The parcel is for ${this.toName}: head for the field and line up with its runway.` };
      }
      if (td.sinkFpm > HARD_LANDING_FPM) {
        return { fail: `That landing was too hard for a parcel, ${feet(td.sinkFpm)} ft/min down. Flare a little higher and let it settle.` };
      }
      this.settled = flight.airborne ? 0 : this.settled + dt;
      if (this.settled >= 2) {
        const runway = againstRunway(dest.runway, td.x, td.z);
        const past = runway.along + RUNWAY_START_OFFSET_M;
        const quality = past >= 0 && past <= 900 && Math.abs(runway.across) <= 20 && td.sinkFpm < 300;
        const par = flight.elapsed <= this.parSec;
        const stars = [true, quality, par];
        const count = stars.filter(Boolean).length;
        const bits = [
          `Touchdown at ${feet(Math.round(td.sinkFpm / 10) * 10)} ft/min, about ${feet(Math.max(0, Math.round((past * FEET_PER_METRE) / 50) * 50))} ft past the threshold.`,
          quality ? "Right in the touchdown zone." : "Aim for the first 3,000 ft, on the centreline, with a gentle touchdown, for the landing star.",
          par ? `On time (${minutes(flight.elapsed)}).` : `Par was ${minutes(this.parSec)}; this took ${minutes(flight.elapsed)}.`,
        ];
        return { pass: true, stars, detail: `${this.arrival} ${bits.join(" ")}` };
      }
      return {
        line: "Hold it off, let it settle. Keep the nose gently up and the power at idle.",
        label: "Rolling out",
        value: `${Math.round(flight.speed)} kt`,
        progress: this.settled / 2,
        coach: { prompt: "Hold it off, let it settle" },
      };
    }

    if (this.flown <= 1.5 && flight.agl <= 15) {
      return {
        line: flight.elapsed < 14
          ? this.brief
          : flight.throttle < 0.95
            ? `Full throttle (${keys.power}), then ease back (${keys.back}) at 55 kt and climb out.`
            : `Rolling. Ease back on ${keys.back} at 55 kt and climb out.`,
        label: `Parcel for ${this.toName}`,
        value: `${(metres / 1000).toFixed(1)} km`,
        progress: 0,
        marker: { x: dest.x, z: dest.z },
      };
    }

    const bearing = bearingTo(flight, dest);
    const off = turnBetween(flight.heading, bearing);
    const near = metres < 6000 && flight.airborne;
    let coach = null;
    let line;
    if (near) {
      const along = againstRunway(dest.runway, flight.x, flight.z);
      const distance = Math.max(0, -along.along);
      const idealAgl = distance * GLIDEPATH * FEET_PER_METRE;
      const offPath = flight.agl - idealAgl;
      const band = Math.max(40, idealAgl * 0.15);
      const path = flight.agl < 60 ? null : offPath > band ? "high" : offPath < -band ? "low" : "on";
      const speed = flight.speed > this.targetSpeed + 8 ? "fast" : flight.speed < this.targetSpeed - 6 ? "slow" : "good";
      const flare = flight.agl < 45;
      coach = { path, speed, prompt: flare ? "Flare · ease the nose up" : null };
      line = flare ? `Flare. Ease the nose up (${keys.back}) and bring the power to idle.`
        : `${this.toName} ahead. Line up with runway ${dest.ident}, power back, gear and flaps down, and land in the first third.`;
    } else if (Math.abs(off) > 25) {
      line = `${this.toName} is off to your ${off > 0 ? "right" : "left"}. Turn ${off > 0 ? "right" : "left"} (${off > 0 ? keys.right : keys.left}) toward ${pad3(bearing)}°.`;
    } else {
      line = `On course for ${this.toName}, ${(metres / 1000).toFixed(1)} km, bearing ${pad3(bearing)}°.`;
    }
    return {
      line,
      label: `Parcel for ${this.toName}`,
      value: `${(metres / 1000).toFixed(1)} km`,
      progress: 1 - Math.min(1, metres / this.startMetres),
      marker: { x: dest.x, z: dest.z },
      coach,
    };
  }
}

/**
 * Helicopter rescue: a chain of stages. A hover stage wants the helicopter low
 * over a spot, nearly still, for a few seconds (the winch); a land stage wants
 * it down on a named pad, with an optional wait while the patient is loaded.
 * Stars: finish, par time, and a gentle landing on the pad.
 */
const WINCH_MIN_AGL_M = 6;
const WINCH_MAX_AGL_M = 60;
const WINCH_MAX_KT = 10;
const PAD_LANDING_M = 9;
const SMOOTH_FPM = 300;

class RescueGoal {
  constructor({ stages, parSec, brief, arrival }) {
    this.stages = stages;
    this.parSec = parSec;
    this.brief = brief;
    this.arrival = arrival;
    this.index = 0;
    this.hold = 0;
    this.stageStart = 0;
    this.noteUntil = 0;
    this.note = "";
    this.landing = null;
    this.startMetres = null;
  }

  rewound() {
    this.hold = 0;
  }

  advance(flight, note) {
    this.index += 1;
    this.hold = 0;
    this.stageStart = flight.elapsed;
    this.note = note;
    this.noteUntil = flight.elapsed + 6;
    this.startMetres = null;
  }

  update(dt, flight) {
    const stage = this.stages[this.index];
    const metres = Math.hypot(flight.x - stage.x, flight.z - stage.z) * METRES_PER_UNIT;
    this.startMetres ??= Math.max(metres, 1);
    const bearing = bearingTo(flight, stage);
    const where = `${(metres / 1000).toFixed(1)} km`;
    const count = this.stages.length;
    const overall = (fraction) => (this.index + Math.min(1, Math.max(0, fraction))) / count;
    let line;
    let progress;

    if (stage.kind === "hover") {
      const agl = flight.altFt / FEET_PER_METRE - stage.groundM;
      const near = metres <= stage.radiusM;
      const high = agl > WINCH_MAX_AGL_M;
      const low = agl < WINCH_MIN_AGL_M;
      const still = flight.speed <= WINCH_MAX_KT;
      const ok = near && !high && !low && still && flight.airborne;
      this.hold = ok ? this.hold + dt : Math.max(0, this.hold - dt * 1.5);
      if (this.hold >= stage.holdSec) {
        this.advance(flight, `Winch up. ${stage.name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase())} is aboard.`);
        return this.update(0, flight);
      }
      if (ok) line = `Hold it there. Winching, ${Math.max(0, Math.ceil(stage.holdSec - this.hold))} s.`;
      else if (this.note && flight.elapsed < this.noteUntil) line = this.note;
      else if (!near) line = metres > 400
        ? `${stage.line ?? "Casualty ahead."} ${(metres / 1000).toFixed(1)} km, bearing ${pad3(bearing)}°. Follow the marker.`
        : `Over the marker, then hold. ${Math.round(metres)} m to go, bearing ${pad3(bearing)}°.`;
      else if (high) line = `Too high for the winch. Descend (↓) to within ${feet(Math.round(WINCH_MAX_AGL_M * FEET_PER_METRE))} ft of the ledge.`;
      else if (low) line = "Too close to the rock. Climb a little.";
      else line = "Too fast for the winch. Slow down and hold a hover.";
      progress = overall(near ? stage.holdSec ? this.hold / stage.holdSec : 1 : 1 - Math.min(1, metres / this.startMetres) * 0.5);
      return {
        line,
        label: `${stage.name.replace(/^./, (c) => c.toUpperCase())} · ${near ? `${Math.ceil(stage.holdSec - this.hold)} s` : `${pad3(bearing)}°`}`,
        value: near ? `${Math.round(Math.max(0, agl) * FEET_PER_METRE)} ft up` : where,
        progress,
        marker: { x: stage.x, z: stage.z },
      };
    }

    // Land on a pad.
    const onPad = !flight.airborne && metres <= PAD_LANDING_M;
    const td = flight.touchdown && flight.touchdown.t >= this.stageStart ? flight.touchdown : null;
    this.hold = onPad ? this.hold + dt : 0;
    const wait = stage.loadSec ?? 2;
    if (this.hold >= wait) {
      if (this.index === count - 1) {
        const touch = td && Math.hypot(td.x - stage.x, td.z - stage.z) * METRES_PER_UNIT <= PAD_LANDING_M ? td : null;
        const smooth = !touch || touch.sinkFpm < SMOOTH_FPM;
        const par = flight.elapsed <= this.parSec;
        const stars = [true, par, smooth];
        const bits = [
          touch ? `Touchdown at ${feet(Math.round(touch.sinkFpm / 10) * 10)} ft/min.` : "",
          smooth ? "A smooth landing." : "Aim for a gentler touchdown, under 300 ft/min, for the landing star.",
          par ? `On time (${minutes(flight.elapsed)}).` : `Par was ${minutes(this.parSec)}; this took ${minutes(flight.elapsed)}.`,
        ].filter(Boolean);
        return { pass: true, stars, detail: `${this.arrival} ${bits.join(" ")}` };
      }
      this.advance(flight, "Patient aboard. Lift off when you are ready.");
      return this.update(0, flight);
    }
    if (onPad && stage.loadSec) line = `Hold on the pad: loading, ${Math.max(0, Math.ceil(wait - this.hold))} s.`;
    else if (this.note && flight.elapsed < this.noteUntil) line = this.note;
    else if (onPad) line = "Down on the pad. Hold still for a moment.";
    else if (metres > 300) line = `${stage.line ?? `Fly to ${stage.name}.`} ${where}, bearing ${pad3(bearing)}°. Follow the marker.`;
    else line = `Over ${stage.name} soon. Slow to a hover over the H and ease down onto it.`;
    progress = overall(onPad ? this.hold / wait : (1 - Math.min(1, metres / this.startMetres)) * 0.9);
    return {
      line,
      label: onPad && stage.loadSec ? "Loading the patient" : `To ${stage.name} · ${pad3(bearing)}°`,
      value: where,
      progress,
      marker: { x: stage.x, z: stage.z },
    };
  }
}

/**
 * Follow the leader: a lead aircraft flies the area's hero line and you hold
 * formation on it. Stars: finish the line with the lead; stay within the loose
 * radius for most of it; stay within the tight radius for half. Time spent
 * circling while the lead waits for you is not counted against you.
 */
class FollowGoal {
  constructor({ formation = {} }) {
    this.loose = formation.loose ?? 350;
    this.tight = formation.tight ?? 200;
    this.looseShare = formation.looseShare ?? 0.6;
    this.tightShare = formation.tightShare ?? 0.5;
    this.leadTime = 0;
    this.looseTime = 0;
    this.tightTime = 0;
  }

  shares() {
    // The first few seconds are settling in; show nothing rather than noise.
    if (this.leadTime < 6) return { loose: 0, tight: 0, settling: true };
    return { loose: this.looseTime / this.leadTime, tight: this.tightTime / this.leadTime };
  }

  update(dt, flight) {
    const lead = flight.leader;
    if (!lead?.active) return { line: "Finding your lead…", label: "", value: "", progress: 0 };
    if (lead.state === "lead") {
      this.leadTime += dt;
      if (lead.loose) this.looseTime += dt;
      if (lead.tight) this.tightTime += dt;
    }
    const share = this.shares();
    if (lead.arrived) {
      const stars = [true, share.loose >= this.looseShare, share.tight >= this.tightShare];
      const count = stars.filter(Boolean).length;
      const verdict = count === 3 ? `A proper wingman: within ${this.tight} m for ${Math.round(share.tight * 100)}% of the line.`
        : count === 2 ? `Good formation (${Math.round(share.loose * 100)}% within ${this.loose} m). Hold tighter, within ${this.tight} m, for the last star.`
          : count === 1 ? `You made the line. Stay within ${this.loose} m of the lead for ${Math.round(this.looseShare * 100)}% of it for the next star.`
            : "Line flown.";
      return { pass: true, stars, detail: verdict };
    }
    const km = (lead.metres / 1000).toFixed(1);
    let line;
    if (lead.said) line = `Lead: ${lead.said}`;
    else if (lead.state === "wait") line = "The lead is circling, waiting for you. Close up to rejoin.";
    else if (lead.state === "end") line = "End of the line. Join the lead to finish.";
    else if (lead.metres > 1500) line = `The lead is ${km} km ${lead.ahead ? "ahead" : "behind you"}. Close up.`;
    else if (lead.tight) line = "In position. Hold it there.";
    else line = `Form up within ${this.tight} m of the lead's right wing.`;
    return {
      line,
      label: share.settling ? "Formation · joining" : `Formation · ${Math.round(share.tight * 100)}% tight`,
      value: `${Math.round(lead.metres)} m`,
      progress: lead.progress,
    };
  }
}


/**
 * Emergency training: engine out. The engine quits at a moment inside the
 * mission's window (seeded for the daily flight), and the goal is to choose a
 * site and put the aircraft down survivably. Stars: walked away, came down on a
 * runway or one of the named sites, and a gentle touchdown.
 */
const GLIDE_MARGIN = 0.8;

/** A repeatable roll in [0, 1) from a text seed, so a date always gives the same failure time. */
function seedRoll(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const SITE_RADIUS_M = 600;
const GENTLE_FPM = 300;

class EngineOutGoal {
  constructor({ failSec, noFail, failEngine, sites, glide, assist, flatAt, brief, trap, daily, seed }) {
    this.noFail = noFail || !failSec;
    this.failEngine = failEngine;
    this.sites = sites;
    this.glide = glide;
    this.assist = assist;
    this.flatAt = flatAt;
    this.brief = brief;
    this.trap = trap;
    const roll = daily ? seedRoll(String(seed)) : Math.random();
    this.failAt = this.noFail ? 0 : failSec[0] + roll * (failSec[1] - failSec[0]);
    this.failedAt = null;
    this.settled = 0;
  }

  rewound(flight) {
    // A rewind to before the failure plays the moment again a little later.
    if (this.failedAt != null && !this.noFail && flight.engineRunning) {
      this.failedAt = null;
      this.failAt = flight.elapsed + 3;
    }
    this.settled = 0;
  }

  /** The nearest site the aircraft can reach from its height, else the nearest of all. */
  pick(flight) {
    const rangeM = (flight.agl / FEET_PER_METRE) * this.glide.ratio * GLIDE_MARGIN;
    let best = null;
    for (const site of this.sites) {
      const metres = Math.hypot(flight.x - site.x, flight.z - site.z) * METRES_PER_UNIT;
      const reachable = metres <= rangeM;
      if (!best || (reachable && !best.reachable) || (reachable === best.reachable && metres < best.metres)) {
        best = { site, metres, reachable };
      }
    }
    return best ? { ...best, rangeM } : null;
  }

  update(dt, flight) {
    const keys = controlNames();
    if (this.failedAt == null) {
      if (flight.elapsed >= this.failAt) {
        this.failedAt = flight.elapsed;
        this.failEngine?.();
      } else {
        return {
          line: flight.elapsed < 12 ? this.brief : "Keep flying normally. Check your fuel, your engine gauges and your options.",
          label: "Emergency training",
          value: `${Math.round(flight.agl).toLocaleString("en-US")} ft`,
          progress: 0,
        };
      }
    }

    const td = flight.touchdown?.t >= this.failedAt ? flight.touchdown : null;
    if (td) {
      this.settled = flight.airborne ? 0 : this.settled + dt;
      if (this.settled >= 3) {
        const near = this.sites.some((site) => Math.hypot(td.x - site.x, td.z - site.z) * METRES_PER_UNIT < SITE_RADIUS_M);
        const prepared = td.onPavement || near || Boolean(this.flatAt?.(td.x, td.z));
        const gentle = td.sinkFpm < GENTLE_FPM;
        const stars = [true, prepared, gentle];
        const surface = td.onPavement ? "a runway" : near ? "the site you chose" : prepared ? "flat open ground" : "rough ground";
        const bits = [
          `Touchdown at ${feet(Math.round(td.sinkFpm / 10) * 10)} ft/min on ${surface}.`,
          prepared ? "A runway or flat open ground: the easiest place to stop." : "Rough ground works, but a runway or a flat field is the safer choice.",
          gentle ? "A gentle touchdown." : `Aim for under ${GENTLE_FPM} ft/min: hold the speed, then flare late and smoothly.`,
        ];
        return { pass: true, stars, detail: `You walked away. ${bits.join(" ")}` };
      }
      return {
        line: "Down. Hold it straight and let it roll out.",
        label: "Rolling out",
        value: `${Math.round(flight.speed)} kt`,
        progress: this.settled / 3,
      };
    }

    const assist = this.assist?.() ?? false;
    const pick = this.sites.length ? this.pick(flight) : null;
    const best = this.glide.bestKt;
    const speed = flight.speed > best + 10 ? "fast" : flight.speed < best - 8 ? "slow" : "good";
    let line;
    if (this.trap && flight.agl < 1000) {
      line = `Low. Do not turn back. Nose down to ${best} kt and land within thirty degrees of straight ahead.`;
    } else if (flight.agl < 60) {
      line = `Flare. Ease the nose up (${keys.back}) and hold it off.`;
    } else if (speed !== "good") {
      line = `Pitch for best glide, ${best} kt. ${speed === "fast" ? "Ease the nose up" : "Lower the nose"}.`;
    } else if (pick) {
      line = pick.reachable
        ? `Best glide, ${best} kt. ${pick.site.name} is in reach. Plan your approach and commit.`
        : `Best glide, ${best} kt. ${pick.site.name} is out of reach: choose open ground ahead.`;
    } else {
      line = `Best glide, ${best} kt. Choose the longest, flattest ground ahead and commit.`;
    }
    const near = pick && assist;
    return {
      line,
      label: near ? `${pick.site.name}${pick.reachable ? "" : " · out of reach"}` : "Engine out",
      value: near ? `${(pick.metres / 1000).toFixed(1)} km` : `${Math.round(flight.agl).toLocaleString("en-US")} ft`,
      progress: Math.max(0, Math.min(1, 1 - flight.agl / (this.startAgl ??= Math.max(flight.agl, 1)))),
      marker: near && pick.reachable ? { x: pick.site.x, z: pick.site.z } : null,
      coach: assist ? { speed, prompt: pick ? (pick.reachable ? "In glide range" : "Out of range · pick a field") : null } : null,
    };
  }
}

const GOALS = { tour: TourGoal, delivery: DeliveryGoal, soar: SoarGoal, rescue: RescueGoal, follow: FollowGoal, engineout: EngineOutGoal };

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

export class MissionRunner {
  /**
   * @param {object} world The FlightWorld.
   * @param {HTMLElement} strip The instructor strip, shared with Flight school.
   * @param {{onPass: Function, onFail: Function}} handlers
   */
  constructor(world, strip, { onPass, onFail }) {
    this.world = world;
    this.strip = strip;
    this.onPass = onPass;
    this.onFail = onFail;
    this.mission = null;
    this.goal = null;
    this.elapsed = 0;
    this.finished = false;
    this.touchdown = null;
    this.progress = loadMissionProgress();
    this.kicker = strip.querySelector("[data-lesson-kicker]");
    this.line = strip.querySelector("[data-lesson-line]");
    this.label = strip.querySelector("[data-lesson-label]");
    this.value = strip.querySelector("[data-lesson-value]");
    this.ring = strip.querySelector("[data-lesson-ring]");
    this.cue = strip.querySelector("[data-lesson-cue]");
    this.cuePath = strip.querySelector("[data-cue-path]");
    this.cueSpeed = strip.querySelector("[data-cue-speed]");
    this.cueLine = strip.querySelector("[data-cue-prompt]");
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  get active() {
    return Boolean(this.mission);
  }

  begin(mission, setup) {
    this.mission = mission;
    this.goal = new GOALS[mission.type]({ ...mission, ...setup });
    this.elapsed = 0;
    this.finished = false;
    this.touchdown = null;
    this.kicker.textContent = `Mission · ${mission.title}`;
    this.render({ line: "", label: "", value: "", progress: 0 });
    this.renderCue(null);
    this.strip.classList.add("is-visible");
    document.body.classList.add("is-lesson");
  }

  end() {
    this.mission = null;
    this.goal = null;
    this.world.setMissionMarker?.(null);
    this.world.wingman?.end();
    this.renderCue(null);
    this.strip.classList.remove("is-visible");
    document.body.classList.remove("is-lesson");
  }

  rewound() {
    if (!this.mission || this.finished) return;
    this.touchdown = null;
    this.goal?.rewound?.(this.sample());
  }

  arrived(impact) {
    if (!this.mission) return;
    const { position } = this.world.state;
    this.touchdown = {
      outcome: impact.outcome,
      sinkFpm: impact.normalSpeed * FPM_PER_MPS,
      onPavement: impact.surface === "pavement",
      surface: impact.surface,
      x: position.x,
      z: position.z,
      t: this.elapsed,
    };
  }

  stars(id) {
    return this.progress.missions[id]?.stars ?? 0;
  }

  best(id) {
    return this.progress.missions[id]?.best ?? null;
  }

  done(id) {
    return Boolean(this.progress.missions[id]);
  }

  /** The first mission not yet flown, or the first one once all are done. */
  nextUp() {
    return MISSIONS.find(({ id }) => !this.done(id)) ?? MISSIONS[0];
  }

  record(mission, seconds, count) {
    const previous = this.progress.missions[mission.id];
    const best = previous?.best != null ? Math.min(previous.best, seconds) : seconds;
    const stars = Math.max(previous?.stars ?? 0, count);
    this.progress.missions[mission.id] = { stars, best, plays: (previous?.plays ?? 0) + 1 };
    saveMissionProgress(this.progress);
    return { best, stars, newBest: previous?.best != null && seconds < previous.best };
  }

  render({ line, label, value, progress }) {
    if (this.line.textContent !== line) this.line.textContent = line;
    if (this.label.textContent !== label) this.label.textContent = label;
    if (this.value.textContent !== value) this.value.textContent = value;
    this.ring.style.setProperty("--lesson-progress", Math.max(0, Math.min(1, progress ?? 0)).toFixed(3));
  }

  renderCue(coach) {
    if (!this.cue) return;
    this.cue.hidden = !coach;
    if (!coach) return;
    const { path, speed, prompt } = coach;
    const set = (element, state, text) => {
      element.dataset.state = state;
      if (element.textContent !== text) element.textContent = text;
    };
    this.cuePath.hidden = !path;
    this.cueSpeed.hidden = !speed;
    if (path) set(this.cuePath, path === "on" ? "ok" : "warn", `Path · ${path === "on" ? "on path" : path}`);
    if (speed) set(this.cueSpeed, speed === "good" ? "ok" : "warn", `Speed · ${speed}`);
    this.cueLine.hidden = !prompt;
    if (prompt && this.cueLine.textContent !== prompt) this.cueLine.textContent = prompt;
  }

  sample() {
    const { state } = this.world;
    const degrees = 180 / Math.PI;
    return {
      x: state.position.x,
      z: state.position.z,
      agl: Math.max(0, (state.position.y - this.world.getTerrainHeight(state.position.x, state.position.z)) * FEET_PER_UNIT),
      climbFpm: state.verticalSpeed * METRES_PER_UNIT * FPM_PER_MPS,
      elapsed: this.elapsed,
      touchdown: this.touchdown,
      speed: state.velocity,
      heading: wrap360(state.heading * degrees),
      bank: state.roll * degrees,
      throttle: state.throttle,
      engineRunning: state.engineRunning,
      airborne: this.world.airborne,
      altFt: state.position.y * FEET_PER_UNIT,
      lift: this.world.liftNow ?? 0,
      leader: this.world.wingman?.info,
    };
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const dt = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    const world = this.world;
    if (!this.mission || this.finished) return;
    if (!world.running) {
      this.end();
      return;
    }
    this.strip.classList.toggle("is-visible", !world.crashed);
    if (world.paused || world.crashed) return;
    this.elapsed += dt;

    const result = this.goal.update(dt, this.sample());
    if (result.pass) {
      this.finished = true;
      const mission = this.mission;
      const count = result.stars.filter(Boolean).length;
      const { best, stars, newBest } = this.record(mission, this.elapsed, count);
      this.render({ line: "Mission complete.", label: "", value: "", progress: 1 });
      this.renderCue(null);
      this.world.setMissionMarker?.(null);
      this.onPass?.(mission, { time: this.elapsed, best, newBest, stars: result.stars, count, bestStars: stars, detail: result.detail });
      return;
    }
    if (result.fail) {
      this.finished = true;
      this.renderCue(null);
      this.world.setMissionMarker?.(null);
      this.onFail?.(this.mission, result.fail);
      return;
    }
    this.render(result);
    this.world.setMissionMarker?.(result.marker ?? null);
    this.renderCue(result.coach ?? null);
  }
}

/** Everything the starts need that only the loaded world knows: stop positions, runways. */
export function describeTourStops(mission, landmarks, toWorld) {
  return mission.route.map((name) => {
    const landmark = landmarks.find((entry) => entry.name === name);
    if (!landmark) throw new Error(`Mission ${mission.id}: no landmark "${name}"`);
    return { name, ...toWorld(landmark), radius: mission.radiusM ?? 1500 };
  });
}

export { FEET_PER_UNIT };
