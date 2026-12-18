# Changelog

All notable changes to **The Grand Meridian** are tracked in this file.

## v0.0.5 — 2026-12-18
- **Fixed Corridor Wayfinding Sign & Wall Sconce Overlap**:
  - Moved the 2nd-floor corridor wall sconce off the center of the `← ELEVATOR | STAIRS TO LOBBY & ROOFTOP →` sign so sconces now symmetrically flank it on both sides (`x = 0.7` and `x = 6.1`).
  - Upgraded all corridor wall sconces from boxy blocks to rounded brass backplates with frosted glowing glass cylinders.
  - Mounted the corridor wayfinding sign on a beveled brass-framed plaque with a crisp wider canvas (`920×116`).
- **Global Sign Text Auto-Fitting** ([src/game/textures.ts](src/game/textures.ts)):
  - Updated `createSignTexture` to measure rendered text width via `ctx.measureText` and dynamically shrink font size (with `maxWidth` safety padding) so no sign in the hotel, elevator, or city shops ever clips or overflows its border.

## v0.0.4 — 2026-12-18
- **Suite 204 Rounded & Sculpted Luxury Furniture Overhaul** ([src/game/suiteFurniture.ts](src/game/suiteFurniture.ts)):
  - Rebuilt Suite 204 furniture with beveled `RoundedBoxGeometry`, `LatheGeometry`, curved `TubeGeometry`, and plump sculpted cushions (king bed with channel-tufted arched headboard, rounded nightstands & lathe lamps, digital alarm clock, cognac reading chair, round marble side table with vase, arched brass floor lamp, walnut work desk & swivel chair, credenza & live TV broadcast, curved bathroom vanity & vessel sink, pleated curtains, crown/baseboard molding, molded Suite 204 door, and ceramic potted plants).

## v0.0.3 — 2026-12-18
- Major realism overhaul: live `PMREMGenerator` sky IBL reflections, atmospheric scattering sky & sunset-lit clouds, subtle `UnrealBloomPass` post-processing, custom GLSL animated water shaders, full PBR bump/roughness maps, multi-lobe textured trees, clearcoat cars with headlight beams, and cast-iron streetlamps with warm ground light pools.

## v0.0.2 — 2026-12-17
- Added **8 full walk-in 3D downtown shop interiors** with automatic sliding glass doors, shopkeeper NPCs, seating, interactive props, and minimap doorway pins.

## v0.0.1 — 2026-12-17
- Initial playable 3D world: spawn lying in bed in Suite 204 at **The Grand Meridian Hotel**, full 3-story hotel interior, expansive 3D **Aurelia City**, dynamic sky, procedural Web Audio soundscape, and live minimap.
