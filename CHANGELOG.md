# Changelog

All notable changes to **The Grand Meridian** are tracked in this file.

## v0.0.19 — 2026-12-19
- **5 Distinct Vehicle Classes & Major Driving Physics Overhaul** ([src/game/vehicles.ts](src/game/vehicles.ts), [src/game/city.ts](src/game/city.ts), [src/game/audio.ts](src/game/audio.ts), [src/game/WorldEngine.ts](src/game/WorldEngine.ts)):
  - **5 Unmistakable Drivable Vehicle Types** (all parked near the hotel & rotating through city traffic):
    1. **Apex GT Supercar** (`sports`): low wedge nose, carbon splitter, side air intakes, louvered engine cover, swan-neck GT wing, quad chrome exhausts, full-width crimson lightbar, racing seats, red-stripe sport wheel, and red brake calipers.
    2. **Meridian Luxury Sedan & Yellow Cab** (`sedan`): sleek 3-box sedan with chrome beltline trim & twin exhausts, plus checkered Yellow Cab stripe livery & illuminated rooftop `TAXI` beacon variant.
    3. **Titan 4×4 Crew-Cab Pickup Truck** (`pickup`): lifted stance, chunky tires, black fender flares, front steel bullbar, amber roof markers, running boards, hollow open bed with ribbed bedliner, tubular rollbar with dual spotlights, wooden crate, and red steel toolbox.
    4. **Aurelia Commercial Box Delivery Truck** (`box_truck`): upright cab-over cab, aluminum fuel tank, dual-tier commercial mirrors, mudflaps, custom side brand liveries (`AURELIA EXPRESS`, `MERIDIAN LINENS`, `HARBOR FRESH`), and corrugated rear roll-up shutter door with latch & step bumper.
    5. **Aurelia Metro Transit Bus** (`bus`): two-tone livery, glowing front/rear LED route marquees (`4 DOWNTOWN • PIER`), twin rooftop HVAC pods, hollow glass bi-fold entry door frame, rear tinted window & engine louvers, panoramic side glass, and yellow interior grab poles.
  - **Overhauled 2D Driving Physics & Suspension**: Implemented world-velocity conservation across yaw rotation for authentic slip-angle drifting, speed-sensitive Ackermann wheelbase steering, per-class torque curves & aero drag, automatic multi-gear RPM curves, 3-point collision spine sliding, and sprung `bodyPivot` separation keeping all 4 tires planted during acceleration squat, brake dive, corner roll, and curb bounce.
  - **Camera, HUD & Vehicle Audio**: Added body-pitch/roll cockpit immersion, drift-tracking dynamic chase camera with class-aware height, real multi-gear HUD readout (`P`/`R`/`1`–`6`), RPM-scaled engine pitch by vehicle class, bandpass tire screech loop during drifts, deep commercial air horn for trucks/buses, and collision bump SFX. Verified `maxOverlaps: 0` across 900 simulated traffic frames (`42` total vehicles, all `36` traffic moving `95.5m–346.5m`).

## v0.0.18 — 2026-12-19
- **Fix Elevator Doorway Z-Fighting, Lobby Ceiling Patchwork & Upgrade Cab Interior** ([src/game/hotel.ts](src/game/hotel.ts)):
  - **Eliminated Doorway Z-Fighting & Overshoot**: Separated the elevator into 4 strictly disjoint X-tracks (`cabReturn [-12.34, -12.26]`, `cabDoors [-12.24, -12.18]`, `shaftDoors [-12.14, -12.08]`, East shaft framing walls `[-12.04, -11.90/-11.92]`) and replaced the linear door slide with a telescoping pocket-safe animation (`applyPocketSlide`) so doors stay cleanly inside `Z ∈ [-3.46, -0.14]` without clipping walls or shaft framing on Floors 1–3.
  - **Seamless Lobby & Floor 2 Ceilings**: Widened `addBox` to accept per-face material arrays and wrapped Floor 2/3 textured slabs so undersides and edges render clean cream plaster (`ceilingMat`) instead of upside-down carpet, oak planks, and bathroom tile visible from inside the elevator.
  - **Upgraded Walnut & Brass Elevator Cab**: Added strictly non-overlapping cab walls with walnut woodgrain textures, front East return panels shielding the door pockets, brushed-brass jamb reveals & sill/kickplates, dark-bronze landing threshold plates, a bright brass-framed rear wall mirror, continuous handrails with mounting brackets, an illuminated Car Operating Panel (COP) with glowing floor buttons, a brass-trimmed recessed ceiling light panel, and a warm interior `PointLight`. Verified `0` static coplanar conflicts across all 95 boxes in `hotel.ts`.

## v0.0.17 — 2026-12-19
- **Rebuild Hotel Entrance Marquee Canopy & Fix Clipped/Stretched Signs** ([src/game/hotel.ts](src/game/hotel.ts), [src/game/textures.ts](src/game/textures.ts)):
  - **Eliminated Brass Cornice Clipping**: Increased the entrance marquee `darkBronze` fascia height (`Y = 4.12..5.26`), placed stepped brushed-brass crown molding strictly above (`Y = 5.26..5.45`) and non-overlapping soffit perimeter molding strictly below (`Y = 4.04..4.12`), and framed all front and side signs cleanly inside brass backing bezels.
  - **Art-Deco Architectural Details**: Added dark-bronze column plinths, brass shafts and capitals, flanking horizontal brass wing accent bars, and four recessed warm under-canopy soffit downlights with a subtle warm `PointLight`.
  - **Crisp Unstretched 1:1 Typography**: Matched canvas textures to exact plane aspect ratios (`1300×160` on `7.8×0.96` front sign, `512×166` on `2.84×0.92` side signs, `1152×160` on `13.0×1.8` rooftop crown sign) and raised `createSignTexture` anisotropy from `4` to `8`. Verified `0` static coplanar conflicts across all 95 boxes in `hotel.ts`.

## v0.0.16 — 2026-12-19
- **Fix Exterior Hotel Wall, Slab & Rooftop Z-Fighting** ([src/game/hotel.ts](src/game/hotel.ts), [src/game/rooftopLounge.ts](src/game/rooftopLounge.ts)):
  - **Floor 2 & Rooftop Slab Insets**: Inset all Floor 2 interior/corridor slabs (`ceilingMat`, `hallCarpetMat`, `oakMat`, `bathTileMat`) slightly inside the 35cm exterior stone walls (`±15.66`, `-15.66`, `+9.66`) and stopped all 5 Floor 3 `roofDeckMat` slabs flush at the inner stone wall faces (`±15.65`, `-15.65`, `+9.65`), eliminating the flickering dark horizontal stripe along the hotel side walls and roofline.
  - **Clean Exterior Wall Corners & Bronze Lintel Return**: Trimmed the North wall and South Floor 1/2 corner piers cleanly between the East and West exterior walls, projected the Floor 1 dark-bronze lintel 6cm proud past the East/West corners as a clean architectural return, and stacked South Floor 2 stone piers and sill cleanly between the bronze bands.
  - **Rooftop Parapets, Sign & Interior Joint Cleanup**: Trimmed West/East rooftop glass parapets and brass top rails inside North/South runs so all 4 corners meet without overlap, nudged the rooftop crown sign proud of the South brass rail, and resolved remaining coplanar overlaps across Suite 204 partitions, Floor 2 corridor walls, stairwell railings/wall, under-stairs wall, and elevator shaft/penthouse cap (`0` static coplanar conflicts remaining across all 88 boxes in `hotel.ts`).

## v0.0.15 — 2026-12-19
- **Suite 204 Luxury Porcelain Toilet Alcove & Detailed Vanity Overhaul** ([src/game/suiteBathroom.ts](src/game/suiteBathroom.ts), [src/game/suiteFurniture.ts](src/game/suiteFurniture.ts), [src/game/audio.ts](src/game/audio.ts)):
  - **Sculpted 1-Piece Porcelain Toilet & Alcove**: Added a skirted oval porcelain toilet with contoured seat ring, brass hinge brackets, upright lid, clear turquoise bowl water, cistern tank, rotating brass side flush lever, chrome supply valve & braided stainless hose, and interactive **`E` — "Flush Luxury Toilet"** (animated vortex swirl & synthesized Web Audio flush/refill SFX via `playToiletFlush`). Surrounded with a wall-mounted brass TP holder & roll, floating walnut/marble over-toilet shelf (2 spare TP rolls, ceramic reed diffuser, potted eucalyptus), framed botanical print, brush caddy, brass pedal trash bin, and a heated multi-bar brass towel warmer with draped towel.
  - **Richly Detailed Floating Vanity & Interactive Sink**: Rebuilt the floating walnut vanity with 4 beveled cabinet/drawer fronts, dark reveal seams, brushed-brass bar pulls, recessed under-vanity LED glow strip, exposed brass P-trap, veined **Calacatta marble countertop & tall backsplash**, smoothed porcelain vessel sink with brass pop-up drain, hot/cold lever valves, and interactive **`E` — running faucet stream** with basin fill animation and spatialized filtered water audio (`updateFaucet`).
  - **Curated Vanity Accessories & Bright Mirrors**: Added a marble amenity tray (`HAND WASH` & `LOTION` pump bottles, fluted porcelain tumbler with toothbrushes & toothpaste), marble/brass tissue box with folded sheets, hollow open brass-rail & walnut towel basket holding 3 rolled towels, articulated brass magnifying mirror, flickering frosted amber scented candle, wall-mounted brass hand-towel ring, duplex GFCI outlet, and bright reflective brass-framed backlit vanity mirror flanked by twin Art-Deco fluted-glass sconces.

## v0.0.14 — 2026-12-19
- **Fix Multi-Car Traffic Pileups & Merging** ([src/game/city.ts](src/game/city.ts)):
  - **Curbside Parking & Driving Lane Separation**: Shifted curbside parked cars closer to the curb (`Z = 15.35` on Meridian Ave, `145.35` on Harbor Blvd) and shifted all EW/NS driving lanes toward the centerlines for `3.05m` lateral clearance so westbound traffic no longer stalls next to parked cars.
  - **Full Vehicle-to-Vehicle Spacing & Non-Penetration**: Fixed the traffic AI skipping `other.state === 'traffic'` cars — vehicles now smoothly match speed, brake asymmetrically, maintain safe oriented bumper gaps against ALL traffic, parked, and player-driven vehicles, yield to cross-street traffic inside intersections, and enforce a hard step clamp preventing overlap even on frame spikes.
  - **Signalized Intersections, Safe Wrap-Around & Brake Lights**: Upgraded traffic lights to a 20-second cycle with a 1.5s all-red clearance window (cars stop cleanly behind crosswalk stop lines), nudged initial spawns out of intersections, added oriented-bbox wrap-around occupancy checks so cars never teleport onto perpendicular traffic, and lit up red brake taillights when slowing or stopped. Verified **`0` overlaps across 900 simulated frames** (`minSameLaneGap: 1.45m`).

## v0.0.13 — 2026-12-19
- **Grand Floor 2 Art-Deco Hallway Overhaul & Complete Door Hardware** ([src/game/floor2Hallway.ts](src/game/floor2Hallway.ts), [src/game/hotel.ts](src/game/hotel.ts)):
  - Upgraded every suite door (`201`, `202`, `203`, `205`, `206`, plus the exterior face & doorway casing of **Suite `204`**) with carved walnut jambs & brass-inlay crown architraves, brass floor thresholds, matching molded woodgrain inset panels, brass bottom kickplates, sculpted **brushed-brass lever handles**, dark-glass **RFID electronic keycard readers** with glowing status LEDs, **brass optical peepholes**, beveled brass-backed room plaques, burgundy **"Do Not Disturb"** door hangers (`202`, `205`), and a folded *Aurelia Chronicle* morning newspaper outside Suite `203`, plus unique knock responses per suite.
  - Added full architectural trim along every wall bay: walnut baseboards, raised paneled cream-stone wainscoting, molded chair rails, brass picture rails, stepped crown molding, fluted brass-inlay wall pilasters, gold-piped carpet runner borders, coffered ceiling beams, ceiling sprinklers/detectors, and **5 tiered Art-Deco brass chandeliers** paired with matching twin-wall sconces on North, South, and East walls.
  - Furnished the corridor with a **marble-top grand console table** (twin brass/linen lamps, porcelain flower vase, brass dish) directly across from Suite `204` beneath a bespoke Art-Deco skyline panorama & brass-framed wayfinding sign, a **tall arched brass mirror & orchid half-console** terminating the East vista, framed gallery paintings with picture lights, a **tufted emerald velvet bench**, a **travertine marble elevator portal surround**, 3 potted palms, an illuminated hanging **`EXIT →`** sign, a glass-front fire extinguisher cabinet, an interactive **Ice & Chilled Water Station (`E`)**, and an interactive **brass birdcage bellhop luggage trolley (`E`)**.

## v0.0.12 — 2026-12-19
- **Luxury Suite 204 Walk-In Marble Rain Shower Overhaul** ([src/game/suiteShower.ts](src/game/suiteShower.ts), [src/game/suiteFurniture.ts](src/game/suiteFurniture.ts), [src/game/hotel.ts](src/game/hotel.ts), [src/game/audio.ts](src/game/audio.ts)):
  - Built a full five-star walk-in shower enclosure with seamless world-space **Calacatta marble tile walls**, **Carrara hex-mosaic waterproof shower pan** (periodic integer tiling with zero wrap overlap), beveled marble curbs, vertical brushed-brass Schluter edge trims, and split bathroom baseboards.
  - Added a detailed **slotted brushed-brass floor drain** featuring a dark recessed sump well, beveled outer bezel frame, 4 tiny corner screws, 6 parallel grate slats with central spine bar, and animated expanding splash ripples.
  - Built a real **3D recessed illuminated shampoo niche** with warm LED strip lighting, 3 labeled lathe-turned apothecary pump bottles (`Shampoo`, `Conditioner`, `Body Wash`), a slatted teakwood soap tray with soap bar, and a natural sea sponge, plus a **cantilevered honed marble corner spa bench** with stacked folded washcloths.
  - Upgraded plumbing & glass hardware with an oversized domed **brushed-brass rainfall canopy** (30 silicone spray jets), **thermostatic mixer valve** with rotating temperature lever and hot/cold dots, **handheld shower wand on a slide rail** with drooping catenary metallic hose, low-iron frameless tempered glass with U-clamps & diagonal stabilizer bar, exterior towel bar with draped hotel towel, overhead canopy light, and plush woven bath mat.
  - Added **interactive running water (`E`)** with 44 shimmering falling rain streaks, rising warm steam puffs, wet-floor roughness sheen transition, drain ripples, and spatialized Web Audio filtered rain spray noise (`updateShower`).

## v0.0.11 — 2026-12-19
- **Hotel Lobby Checkered Marble Floor Z-Fighting Fix** ([src/game/city.ts](src/game/city.ts)):
  - Split the hotel block's city sidewalk slab (`[-24, 24] × [-20, 14]`) into 4 disjoint perimeter aprons surrounding the hotel footprint (`[-16, 16] × [-16, 10]`) with proportionally scaled concrete tiling and bump maps, completely eliminating the coplanar `y = 0.0` overlap that caused sidewalk stripes to flicker through the lobby's black-and-cream checkered marble floor while keeping the granite curb coping and all lobby fixtures flush at `y = 0.0`.
- **Sharper Grazing-Angle Textures & Cache Freshness** ([src/game/textures.ts](src/game/textures.ts), [server.js](server.js)):
  - Raised procedural texture anisotropy from `4` to `8` so tiled floors stay crisp at shallow camera angles.
  - Tightened `.html` `Cache-Control` headers to `no-cache, no-store, must-revalidate` so browsers always load the latest release version immediately after redeploys.

## v0.0.10 — 2026-12-19
- **Finished Detailed Shop Interiors & 33 Interactions** ([src/game/shopDecor.ts](src/game/shopDecor.ts), [src/game/shops.ts](src/game/shops.ts)):
  - Rebuilt all 8 walk-in downtown shops with rounded furniture, baseboards, crown molding, welcome mats, pendant lamps, framed posters, custom canvas signage/menus/book spines/arcade CRT screens/movie stills, extra patrons, and animated details (spinning vinyl turntable in Metro Books, rotating copper bean roaster in Luna Coffee, swaying paper lanterns & rising stockpot steam in Midnight Ramen).
  - Polished Galleria Boutique with a gold-framed center glass vitrine and relocated desk along the East wall, Apex Arcade with a framed steel-claw prize machine and raised `FREE PLAY • PRIZES` sign, Luna Coffee with framed origin posters, and Midnight Ramen with non-overlapping indigo Noren curtains, menu board, and spaced lanterns.
  - Expanded interactive props to **33 total interactions** across all 8 shops (4–5 per shop) and disabled automatic doors/bells/waves while driving past.
- **Fully Drivable Vehicles & Cockpit Mode** ([src/game/vehicles.ts](src/game/vehicles.ts), [src/game/city.ts](src/game/city.ts), [src/game/physics.ts](src/game/physics.ts), [src/game/audio.ts](src/game/audio.ts), [src/game/WorldEngine.ts](src/game/WorldEngine.ts), [index.html](index.html), [src/style.css](src/style.css)):
  - Replaced inline vehicle geometry with open transparent-cabin drivable vehicles (`sedan`, `taxi`, `coupe`, `bus`) featuring slim A/B/C pillars, bucket seats, rotating steering wheels, glowing RPM/MPH gauges, `AURELIA NAV` dash displays, rear coupe spoilers, taxi roof signs, license plates, front steering pivots, and bright alloy wheels with cross spokes.
  - Spawned 5 curbside parked drivable cars (including *Aurelia Cab #402*, *Meridian GT Coupe*, *Pearl Executive Sedan*, *Emerald GT Coupe*, and *Harbor Cruiser Sedan*) and upgraded all moving city traffic cars to be enterable (`E`), with AI traffic yielding to the player and stopped cars.
  - Added smooth arcade driving physics with curb height lerping, 2-circle collision checks, brake taillight glow, safe multi-side exit checks, **`C`** Cockpit ↔ Chase camera toggle, **`F`** car horn, continuous Web Audio engine synth & door SFX, frosted-glass `#driving-hud` speedometer/gear panel, and the 8th exploration discovery (`drive-car`).

## v0.0.9 — 2026-12-18
- **Realistic Anatomical 3D Human Character Overhaul** ([src/game/humans.ts](src/game/humans.ts), [src/game/rooftopLounge.ts](src/game/rooftopLounge.ts), [src/game/hotel.ts](src/game/hotel.ts), [src/game/shops.ts](src/game/shops.ts), [src/game/city.ts](src/game/city.ts)):
  - Built a dedicated procedural anatomical 3D character engine (`src/game/humans.ts`) replacing every blocky box/cylinder NPC across the entire world with smooth, continuous, properly proportioned human geometry.
  - **Sculpted 3D Heads & Faces**: Anatomically sculpted cranium, oval jawline, cheekbones, nose bridge & tip, orbital sockets, glossy 3D iris/pupil eyeballs with catchlights, curved eyelashes, sculpted lips, ears, and pixel-aligned procedural 512×512 face skin textures (eyebrows, warm cheek blush, natural lip shading, hairline blending).
  - **Lush Volumetric Hair & Accessories**: Continuous multi-ring hair coiffures with wispy layered accent locks and silky strand textures, designer gold aviator & cat-eye sunglasses resting on the nose bridge, and an organic wavy-brimmed woven raffia resort sun hat.
  - **Continuous Seamless Bodies, Limbs, Hands & Feet**: Twist-free parallel-transport curved lofts eliminate flat cylinder end-caps and stepped joints — smooth reclined spine & hourglass torso-to-neck contours, bent knees & crossed ankles, sculpted 5-finger hands, and arched 5-toed bare feet with pedicure polish, paired with soft matte-natural PBR skin (`MeshPhysicalMaterial` with warm subsurface-like sheen).
  - **Razor-Smooth Conformal Swimwear & Tailored Outfits**: Parametric surface-fitted ribbed bikini tops & high-cut bottoms with curved halter neck straps and side hip bows on the 3 rooftop sunbathers (plus shifted patio umbrella spacing), alongside upgraded tailored standing characters for the lobby Concierge (Arthur in tuxedo & crimson tie), rooftop bartender, all 8 downtown shopkeepers, and all 28 strolling city pedestrians.

## v0.0.8 — 2026-12-18
- **Luxury Rooftop Pool Oasis, Steaming Hot Tub & Sunbathers** ([src/game/rooftopLounge.ts](src/game/rooftopLounge.ts), [src/game/hotel.ts](src/game/hotel.ts)):
  - Upgraded the Floor 3 swimming pool with rounded travertine marble coping, interior turquoise tile liner, animated GLSL water shader with strong underwater caustics, curved chrome entry ladder handrails, and a gently bobbing coral pool ring.
  - Added a **circular steaming hot tub / jacuzzi** right beside the pool with a slatted teakwood skirt, brass accent bands, rounded travertine rim, entry step, animated bubbling water shader, pulsing foam rings, rising translucent steam wisps, cyan night LED glow, and interactive **`E` — "Soak in the Steaming Hot Tub"**.
  - Added **8 sculpted teak & cushion sun loungers** (reclined hinged backrests, rolled bolster pillows, colorful beach towels) with **3 stylized women sunbathing in colorful bikinis** (coral-red, turquoise, and yellow — sunglasses, varied relaxed poses, wide-brim woven sun hat).
  - Added **round marble cocktail side tables** with tropical drinks & straws, **3 scalloped resort patio umbrellas** with weighted marble bases, a **private brass-framed cabana daybed** with gently swaying cream linen curtains, a **stone fire pit table** with dancing flames, a **rounded teak & travertine Sky Bar** with 4 swivel bar stools, bartender NPC, and interactive tropical drink order, plus **Edison string lights hanging from real sagging catenary cables**.

## v0.0.7 — 2026-12-18
- Rebuilt Suite 204 desk laptop around a shared hinged `lidPivot` (zero clipping) with QWERTY keyboard deck, glass trackpad, AureliaOS desktop screen, webcam dot, rubber feet, and coffee mug handle.

## v0.0.6 — 2026-12-18
- Fixed Suite 204 swivel desk chair (connected Y-rotated 5-star curved chrome base with caster wheels, gas-lift column, curved support spine, bentwood back shell, tufted cognac ribs, padded loop armrests) and refined the reading armchair.

## v0.0.5 — 2026-12-18
- Fixed corridor wayfinding sign & wall sconce overlap and added global `createSignTexture` text auto-fitting with safety margins.

## v0.0.4 — 2026-12-18
- Suite 204 rounded & sculpted luxury furniture overhaul and curved ceramic potted plants.

## v0.0.3 — 2026-12-18
- Major realism overhaul: live `PMREMGenerator` sky IBL reflections, atmospheric scattering sky & sunset-lit clouds, subtle `UnrealBloomPass` post-processing, custom GLSL animated water shaders, full PBR bump/roughness maps, multi-lobe textured trees, clearcoat cars with headlight beams, and cast-iron streetlamps with warm ground light pools.

## v0.0.2 — 2026-12-17
- Added **8 full walk-in 3D downtown shop interiors** with automatic sliding glass doors, shopkeeper NPCs, seating, interactive props, and minimap doorway pins.

## v0.0.1 — 2026-12-17
- Initial playable 3D world: spawn lying in bed in Suite 204 at **The Grand Meridian Hotel**, full 3-story hotel interior, expansive 3D **Aurelia City**, dynamic sky, procedural Web Audio soundscape, and live minimap.
