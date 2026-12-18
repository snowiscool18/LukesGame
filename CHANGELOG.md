# Changelog

All notable changes to **The Grand Meridian** are tracked in this file.

## v0.0.7 — 2026-12-18
- **Fixed Suite 204 Desk Laptop & Coffee Mug** ([src/game/suiteFurniture.ts](src/game/suiteFurniture.ts), [src/game/textures.ts](src/game/textures.ts)):
  - Eliminated the tilted screen clipping bug by parenting the aluminum lid shell, glossy dark glass bezel, display screen, and webcam lens inside a single hinged `lidPivot` group.
  - Added a recessed cylindrical hinge, 4 dark rubber feet, full **QWERTY keyboard deck texture**, glass **trackpad**, and a crisp **AureliaOS desktop wallpaper/window screen texture** (menu bar, app dock, city guide window, live weather).
  - Added a curved porcelain handle and coffee surface inside the ceramic desk mug.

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
