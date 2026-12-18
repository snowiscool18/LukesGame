# Changelog

All notable changes to **The Grand Meridian** are tracked in this file.

## v0.0.3 — 2026-12-18
- **Major Realism & Graphics Overhaul**:
  - **Live Image-Based Lighting (IBL)**: Real-time `PMREMGenerator` environment cubemap baked dynamically from the atmospheric sky dome so glass skyscrapers, marble floors, brass rails, windows, and cars reflect the true live sky, sun, and sunset colors.
  - **Atmospheric Scattering Sky & Layered Clouds**: Upgraded sky dome shader with Rayleigh/Mie solar halo, crisp twilight horizon band, twinkling stars, and sunlit dual-tone drifting clouds that shift color from noon white to golden peach and sunset amber.
  - **Subtle Cinematic Post-Processing**: Added `EffectComposer` + high-threshold `UnrealBloomPass` + `OutputPass` with ACES Filmic tone mapping so sunlit glints, neon storefronts, car headlights, streetlamps, and the lobby chandelier softly bloom while keeping architecture sharp.
  - **Animated GLSL Water Shaders**: Custom wave-ripple Fresnel reflection shader with solar/lunar specular glitter path, underwater caustics in the **Rooftop Plunge Pool**, and lapping shoreline foam along **Aurelia Bay**.
  - **Full PBR Materials & Relief Maps**: Procedural `roughnessMap` and `bumpMap` for skyscraper glass vs. stone spandrels (with interior blinds, depth & mullions), limestone hotel ashlar facade courses, clearcoat-polished Grand Lobby marble, bump-mapped oak planks, carpet, asphalt, concrete sidewalks, raised granite curbs, and grass lawn.
  - **Realistic Trees, Vehicles & Street Lighting**: Multi-branch bark-textured trees with 5-lobe organic foliage canopies and contact shadows; clearcoat metallic cars & buses with reflective windshields, chrome grilles/bumpers, alloy wheel rims, side mirrors, undercarriage contact shadows, and ground-projected headlight beams at night; ornate cast-iron streetlamps with warm ground light pools.

## v0.0.2 — 2026-12-17
- Added **8 full walk-in 3D downtown shop interiors** with transparent display windows, automatic sliding glass doors (with cozy shop-door chimes), interior lighting, shopkeeper NPCs, seating, and interactive props:
  - **Aurelia Mart 24/7** (corner convenience store west of the hotel — stocked aisles, glowing chilled drink coolers, checkout counter)
  - **Galleria Boutique** (luxury fashion shop east of the hotel — clothing racks, mannequins, stylist counter)
  - **Aurelia Bakery** (glass pastry display case, brick oven, warm croissants)
  - **Luna Coffee Roasters** (espresso bar, chalkboard menu, indoor cafe tables & seating)
  - **Metro Books & Vinyl** (tall bookshelves, jazz vinyl turntable listening station)
  - **Starlight Cinema** (popcorn concession counter, velvet screening lounge with animated movie screen)
  - **Apex Arcade** (8 glowing animated retro arcade cabinets with playable high-score tracking & prize counter)
  - **Midnight Ramen** (cedar ramen bar with stools, ceramic bowls, glowing hanging lanterns, open kitchen)
- Added enterable shop markers and doorways to the live city minimap and added a new **Downtown Shop** exploration milestone (`7` discoveries total).

## v0.0.1 — 2026-12-17
- Initial playable 3D world: spawn lying in bed in Suite 204 at **The Grand Meridian Hotel**.
- Full 3-story hotel interior with Suite 204 (bedroom, en-suite bathroom, toggleable lamps & TV, panoramic city window), 2nd-floor corridor, working animated brass elevator (Floors 1–3), grand marble staircase, Grand Lobby with Concierge & Espresso Bar, automatic sliding glass entrance doors, and Rooftop Sky Lounge with plunge pool.
- Expansive 3D **Aurelia City** outside with 60+ skyscrapers, glowing storefronts, Central Meridian Park with animated fountain & benches, Harborfront Promenade & Pier over animated Aurelia Bay, living traffic with crosswalk yielding, strolling citizens, dynamic Morning/Afternoon/Sunset/Night sky, procedural Web Audio soundscape, and live minimap.
- Added semantic versioning (`v0.0.1`) with HUD/title version badge and git tag workflow.
