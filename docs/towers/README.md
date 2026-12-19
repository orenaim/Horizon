# Landmark buildings

These are captures from Horizon's WebGL renderer in Chrome. Try the Midtown flight at golden hour or approach San Francisco from the Bay Bridge at night.

## New York

![Empire State Building, One Vanderbilt and the Chrysler Building at golden hour](midtown.jpg)

| Lower Manhattan | Midtown |
| --- | --- |
| ![One World Trade Center](one-world-trade-center.jpg) | ![Chrysler Building crown](chrysler.jpg) |
| ![Woolworth Building](woolworth.jpg) | ![Chrysler and Empire State at night](chrysler-night.jpg) |
| ![Flatiron Building](flatiron.jpg) | ![30 Rockefeller Plaza](rockefeller.jpg) |

[432 Park Avenue](park-avenue.jpg) has a square concrete grid and open mechanical floors. The Empire State Building and Chrysler Building have complete stepped towers beneath their crowns. One World Trade Center changes from a square base to a diamond roof with eight glass faces, then a ringed communications platform and mast.

Architectural references include [SOM](https://www.som.com/projects/one-world-trade-center/), [WSP](https://www.wsp.com/en-us/projects/one-world-trade-center/), the [Empire State Building](https://www.esbnyc.com/about/facts-figures), [Smarthistory on the Chrysler Building](https://smarthistory.org/van-alen-the-chrysler-building/), [KPF on One Vanderbilt](https://www.kpf.com/project/one-vanderbilt), [Rafael Viñoly Architects](https://www.vinoly.com/works/432-park-avenue/), [WTTW on Woolworth](https://www.wttw.com/tenbuildings/woolworth-building), [the Flatiron designation](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/79001603_text) and [NYC Landmarks on 30 Rockefeller Plaza](https://s-media.nyc.gov/agencies/lpc/lp/2505.pdf).

## San Francisco

![Salesforce Tower, 181 Fremont and the Transamerica Pyramid](san-francisco.jpg)

| Day | Night |
| --- | --- |
| ![Salesforce Tower and 181 Fremont](salesforce.jpg) | ![Salesforce Tower crown](salesforce-night.jpg) |

![Transamerica Pyramid and 555 California Street](transamerica.jpg)

[Coit Tower](coit.jpg) and [Sutro Tower](sutro.jpg) also have individual models.

Architectural references include [Pelli Clarke & Partners](https://pcparch.com/work/salesforce-tower), [Permasteelisa](https://www.permasteelisagroup.com/project/salesforce-tower/), [ASCE on Transamerica](https://www.asce.org/publications-and-news/civil-engineering-source/civil-engineering-magazine/article/2022/08/transamerica-pyramid-center-to-get-significant-renovation), [Level 10 on 181 Fremont](https://level10gc.com/news_press/the-making-of-181-fremont), [SOM on 555 California](https://www.som.com/projects/555-california-street/), [Coit Tower's National Register record](https://npgallery.nps.gov/NRHP/GetAsset/5b02a09a-bc9f-404c-b635-da88f5a1cd8b) and [Sutro Tower](https://www.sutrotower.com/about).

## Implementation

The models are original procedural interpretations for aerial views. Placement uses the project's baked footprints (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL) where available. Dimensions, ornament, mechanical equipment and lighting are simplified. Sky reflections are simulated and the Salesforce crown uses a fixed light pattern.

Each building has one indexed mesh per detail level. The active level shares a facade shader with the other landmarks. Window and glow masks use the same bay and floor coordinates. Collision prisms follow major setbacks, shafts and masts, with small trim and cables omitted. Run `node --test tests/*.test.mjs` to check geometry, placements, collision samples, detail transitions and resource disposal.
