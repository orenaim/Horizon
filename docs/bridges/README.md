# Landmark bridges

The eight named crossings in Horizon now have nine original bridge models, including separate east and west Bay Bridge structures. Geometry is generated in metres by `src/bridge-models.js` and positioned with the existing OpenStreetMap roadway axes. `src/bridge-supports.js` records the mapped tower centres and their OSM IDs.

| Crossing | Modelled features | In-game render |
| --- | --- | --- |
| Golden Gate | Stepped and fluted International Orange towers, portal haunches, main cables, paired hangers, under-deck truss, footways | [Tower](golden-gate.jpg) |
| Bay Bridge west | Four lattice towers, two independent suspension systems, central anchorage with clearance for both road decks, Warren trusses | [West span](bay-west.jpg) |
| Bay Bridge east | Four-shaft white tower between separated carriageways, asymmetric suspension cable and western return loop, skyway piers | [East span](bay-east.jpg) |
| Brooklyn | Extruded masonry with open pointed arches, four cables, diagonal stays, elevated promenade | [Tower](brooklyn.jpg) |
| Manhattan | Blue steel towers, arched portals, classical entablatures and domed saddle housings, two road levels | [Tower](manhattan.jpg) |
| Williamsburg | Open lattice towers, deep deck trusses, four cables over the main span and supported side spans | [Tower](williamsburg.jpg) |
| Queensboro | Five asymmetric cantilever spans, four mapped pier locations, upper and lower chords, diagonals, cross-bracing and tower finials | [Truss](queensboro.jpg) |
| George Washington | Open steel lattice legs and X portals, paired cables on each side, upper and lower decks | [Tower](george-washington.jpg) |
| Verrazzano-Narrows | Tall tapered steel legs with recessed flutes, three upper portals, four cables and two road decks | [Tower](verrazzano.jpg) |

Every crossing has asphalt, markings, railings, light standards and foundations. The main cables and hanger ropes are polygonal tubes, so their thickness survives a view from below. Materials have generated masonry courses, paint seams and rivets, and asphalt grain. Cable necklaces, roadway lamps and red tower beacons join the existing night lighting. [Night example](night.jpg).

## Rendering and verification

Each bridge has two geometry levels. Close geometry adds secondary bracing, paired hanger ropes, clamp fittings, railing posts, lane dashes and lamp housings. Distant geometry retains the structural silhouette, through openings and deck levels. A 12% hysteresis prevents rapid switching near the detail boundary. Both levels share five materials and three textures per region. Changing regions releases those materials, textures and every geometry.

`node --test tests/bridges.test.mjs` checks all nine structures for finite geometry, unit normals, fewer distant triangles, detail switching, collision clearance through the main portals, physically open Brooklyn arches and complete disposal. It also checks that mapped bridge towers are excluded from the generic skyline. The bridges were rendered in the simulator in daylight and at night, with no JavaScript or shader errors. The production build passes.

These are architectural models for flight sightseeing. Smaller connections, exact fabrication details and approach structures are simplified. The surrounding terrain and imagery retain the simulator's existing resolution. Real-device frame rates and end-to-end low-level tour missions were not measured in this change.

## References and attribution

Roadway axes and tower centres are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The derived support coordinates remain under ODbL. Tower centres were retrieved using `bridge:support=pylon` on 2026-12-19. Geometry and surface textures are original to Horizon.

Dimensions and structural references were checked against the [Golden Gate Bridge District](https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/), [NYC DOT Brooklyn](https://www.nyc.gov/html/dot/html/infrastructure/brooklyn-bridge.shtml), [Manhattan](https://www.nyc.gov/html/dot/html/infrastructure/manhattan-bridge.shtml), [Williamsburg](https://www.nyc.gov/html/dot/html/infrastructure/williamsburg-bridge.shtml), [Queensboro](https://www.nyc.gov/html/dot/html/infrastructure/queensboro-bridge.shtml), [ASCE Queensboro](https://www.asce.org/about-civil-engineering/history-and-heritage/historic-landmarks/queensboro-bridge), [Port Authority George Washington](https://www.panynj.gov/bridges-tunnels/en/george-washington-bridge/facts-info.html), [SEAONC Bay Bridge history](https://legacy.seaonc.org/structure/bay-bridge/), [TYLin East Span](https://www.tylin.com/work/projects/san-francisco-oakland-bay-bridge-new-east-span) and [MTC suspension-system description](https://mtc.ca.gov/news/new-bay-bridge-east-span-sas-crews-activate-suspension-system-and-crown-tower).
