# Changelog

All notable changes to **The Grand Meridian** are tracked in this file.

## v0.0.4 — 2026-12-18
- **Suite 204 Rounded & Sculpted Luxury Furniture Overhaul** ([src/game/suiteFurniture.ts](src/game/suiteFurniture.ts)):
  - Eliminated blocky primitive furniture in Suite 204 by rebuilding every piece with beveled `RoundedBoxGeometry`, `LatheGeometry`, curved `TubeGeometry`, and plump sculpted cushions.
  - **Sculpted King Bed**: Tapered walnut legs with brass ferrules, softly rounded upholstered base, channel-tufted arched velvet headboard with brass accent trim, beveled pillow-top mattress, quilted rounded duvet with folded turn-down cuff, draped navy-teal velvet throw blanket, 6 layered plump pillows (Euro, sleeping, and accent lumbar), and an end-of-bed bouclé & brass sled bench.
  - **Nightstands, Lamps & Clock**: Rounded walnut nightstands with marble tops, curved brass drawer pulls, lathe-turned brass bedside lamps with flared warm shades and soft glow halos, glass water carafe, and a sleek rounded digital alarm clock (`08:15 AM • 72°F`).
  - **Lounge Corner & Desk**: Curved cognac leather reading armchair with bouclé pillow, fluted walnut & marble round side table with ceramic vase & flowers, arched brass marble-base floor lamp, rounded walnut work desk with brass gooseneck lamp, aluminum laptop, porcelain coffee mug, and sculpted swivel chair.
  - **Entertainment & Architectural Trim**: Rounded walnut & marble TV credenza, sleek beveled flatscreen TV with soundbar and live *Aurelia News 4* weather broadcast screen, rounded brass artwork frames, baseboard & crown molding trim, recessed ceiling downlights, pleated floor-to-ceiling curtains on a brass rod with finials, molded Suite 204 door with brass lever handle, and a modern geometric woven area rug.
  - **En-Suite Bathroom & Potted Plants**: Curved marble-top walnut vanity, lathe-turned porcelain vessel sink, curved brass gooseneck faucet, rolled plush bath towels, backlit rounded capsule mirror, brass rainfall showerhead, and globally upgraded ceramic `LatheGeometry` potted plants with curved arching botanical leaves.

## v0.0.3 — 2026-12-18
- **Major Realism & Graphics Overhaul**:
  - **Live Image-Based Lighting (IBL)**: Real-time `PMREMGenerator` environment cubemap baked dynamically from the atmospheric sky dome so glass skyscrapers, marble floors, brass rails, windows, and cars reflect the true live sky, sun, and sunset colors.
  - **Atmospheric Scattering Sky & Layered Clouds**: Upgraded sky dome shader with Rayleigh/Mie solar halo, crisp twilight horizon band, twinkling stars, and sunlit dual-tone drifting clouds that shift color from noon white to golden peach and sunset amber.
  - **Subtle Cinematic Post-Processing**: Added `EffectComposer` + high-threshold `UnrealBloomPass` + `OutputPass` with ACES Filmic tone mapping so sunlit glints, neon storefronts, car headlights, streetlamps, and the lobby chandelier softly bloom while keeping architecture sharp.
  - **Animated GLSL Water Shaders**: Custom wave-ripple Fresnel reflection shader with solar/lunar specular glitter path, underwater caustics in the **Rooftop Plunge Pool**, and lapping shoreline foam along **Aurelia Bay**.
  - **Full PBR Materials & Relief Maps**: Procedural `roughnessMap` and `bumpMap` for skyscraper glass vs. stone spandrels (with interior blinds, depth & mullions), limestone hotel ashlar facade courses, clearcoat-polished Grand Lobby marble, bump-mapped oak planks, carpet, asphalt, concrete sidewalks, raised granite curbs, and grass lawn.
  - **Realistic Trees, Vehicles & Street Lighting**: Multi-branch bark-textured trees with 5-lobe organic foliage canopies and contact shadows; clearcoat metallic cars & buses with reflective windshields, chrome grilles/bumpers, alloy wheel rims, side mirrors, undercarriage contact shadows, and ground-projected headlight beams at night; ornate cast-iron streetlamps with warm ground light pools.

## v0.0.2 — 2026-12-17
- Added **8 full walk-in 3D downtown shop interiors** with transparent display windows, automatic sliding glass doors (with cozy shop-door chimes), interior lighting, shopkeeper NPCs, seating, and interactive props.
- Added enterable shop markers and doorways to the live city minimap and added a new **Downtown Shop** exploration milestone (`7` discoveries total).

## v0.0.1 — 2026-12-17
- Initial playable 3D world: spawn lying in bed in Suite 204 at **The Grand Meridian Hotel**, full 3-story hotel interior, expansive 3D **Aurelia City**, dynamic sky, procedural Web Audio soundscape, and live minimap.
