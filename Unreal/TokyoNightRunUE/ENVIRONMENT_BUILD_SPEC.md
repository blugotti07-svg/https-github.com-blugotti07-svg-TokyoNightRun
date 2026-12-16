# Tokyo Night Run — high-detail Japanese environment build specification

## Direction

Build a grounded, contemporary Japanese metropolitan environment for an open-world driving game. The city should feel lived-in and geographically coherent, not like a generic grey city with neon signs scattered over it. Neon is an accent for selected nightlife streets; most of the city uses believable mixed-use commercial, residential, office, industrial and transport architecture.

**Budget:** free-only third-party assets. Prefer CC0 sources. Epic sample content may be used only under the applicable Epic content terms and only inside an Unreal Engine project. Never mix licenses or redistribute raw source packs outside their terms.

## First playable environment milestone

Create one contiguous, drivable representative district block before attempting a huge city. It must include:

- A primary multi-lane arterial road with believable Japanese lane discipline, lane arrows, stop lines, crosswalks, curb geometry, drains and manhole covers.
- A narrower mixed-use side street with parked cars, delivery access, utility poles, overhead cables, bollards and pedestrian barriers.
- At least one believable intersection with signal heads, pedestrian signals, stop positions, turning radii and collision-tested curbs.
- A coherent block of varied building footprints: narrow shops, apartments above retail, office frontage, small restaurant, convenience-store-style frontage, service alley and a mid-rise landmark.
- Rooftop equipment silhouettes: HVAC, water tanks, railings, antennas, ducts, access structures and varied parapets.
- Mid-rise procedural roofs should include a stepped polygon terrace, continuous annular deck, raised service core, four bounded two-tier octagonal HVAC housings and a smaller offset polygon lantern. Scale equipment from the narrowest footprint axis so elongated buildings retain roof-edge clearance.
- Street-level detail: vending machines, bicycle parking, bins, planters, guardrails, tactile paving, utility cabinets, drains, signs and street lamps.
- Window glazing should use recessed glass with visible vertical mullions and split horizontal transoms, plus structural facade fins between paired window bays. Keep frame geometry on a consistent forward plane to avoid z-fighting with the glass.
- A small pocket of greenery and cherry trees; petals are optional visual effects and must not obscure driving visibility.
- Day, dusk, night, wet-road and rain presets using the same physical layout.
- Collision on all drivable boundaries and all obstacles that should stop a car; decorative meshes must not accidentally block traffic.

## District identity

| District | Architectural and lighting identity | Street character |
|---|---|---|
| Shibuya-inspired commercial core | Dense mixed-use mid-rise blocks, varied shopfront widths, rooftop clutter, restrained signage density, bright but localized screens | Wide crossings, busy junctions, bus/taxi activity, pedestrian islands |
| Shinjuku-inspired office/nightlife | Taller office masses, layered alleys, hotel and restaurant frontages, warm window grids, selective red/blue signage | Arterials transition into tight service alleys and nightlife streets |
| Akihabara-inspired electronics streets | Narrow shop facades, stacked signboards, upper-floor retail, cable trays, dense but legible storefront detail | Compact blocks, frequent side streets, loading bays and pedestrian edges |
| Residential outskirts | Lower-rise apartments, small detached buildings, balconies, fences, laundry details, utility poles | Narrow roads, parked cars, speed calming, small intersections |
| Industrial/docks | Warehouses, loading doors, retaining walls, cranes or gantries where supported by free assets | Broad service roads, containers, drainage channels and sparse lighting |

These are design inspirations, not claims to reproduce exact real-world street geometry. Avoid trademarked logos and copied commercial signage; author original Japanese-language sign designs and use text only after native font/glyph support is verified.

## Native procedural building geometry baseline

`ATNRProceduralBuilding` is the first reusable native facade generator. It is an editor/construction-time actor, not a per-frame procedural effect.

- Configurable 6–24-sided footprint with two chamfer vertices per corner, adjustable elliptical aspect ratio (0.55–1.8) and rotation (-180° to 180°) to create varied convex building plans.
- Adjustable footprint radius, floor count and floor height for varied mid-rise silhouettes.
- Two real window apertures per facade segment per floor: the wall is split into panels around each opening rather than leaving a solid wall behind the glass.
- Independently assignable wall, inset glazing and trim materials.
- Raised frames, floor bands, balcony slabs with open seven-post balustrades, continuous upper/lower polygon rails and short side returns, plus a polygonal roof parapet. Balcony post spacing and width are checked against the supported facade window widths.
- A closed triangulated roof cap, raised polygonal terrace with a continuous annular deck, raised service core and a second rotated polygon lantern nested inside the service core, with bounded scale/height controls; automated geometry tests verify roof coverage, terrace/core containment and lantern containment across 6–24 sides, elliptical aspect ratios and rotations.
- One bounded convex footprint collision hull, separate from render triangles.
- No actor tick; geometry is rebuilt only when construction properties change.

The default 10-sided, 7-floor building is expected to generate more than 5,000 quads (over 10,000 triangles) across wall panels, divided glazing, structural fins, detailed balcony balustrades, trim and roof detail. This is a topology budget, not a claim about GPU cost or a finished visual. Use HLODs, Nanite where appropriate, instancing and distance-based facade simplification for city-scale repetition. Do not place thousands of full-detail procedural buildings in one visible draw region.

In Unreal Editor, place the actor as a representative building shell, assign authored PBR wall/glass/trim materials, inspect window depth and collision, then create lower-detail HLOD variants before district population.

## Geometry and materials

### Building construction
- Use modular wall, corner, window, balcony, roof and shopfront pieces with consistent grid/pivot conventions.
- Break repeated silhouettes with varied floor counts, setbacks, roof profiles, balcony patterns and facade bays.
- Avoid single giant building meshes where district streaming, occlusion or collision needs independent control.
- Separate high-detail hero facades from background shells. Use HLOD for distant groups and Nanite only for suitable static render geometry; collision remains deliberately authored.
- Add believable window recesses, frames, mullions, sill depth, entrance canopies, shutters, vents, pipes and weathering masks. Do not rely on flat albedo alone.

### Road and sidewalk materials
- Author layered asphalt with subtle aggregate, patch repairs, tire-polish variation, seams, cracks, faded paint and wetness response.
- Sidewalks need individual curb stones, tactile paving, drainage grates, utility covers, patched concrete and transitions at driveways.
- Keep road paint slightly worn but legible at gameplay speed. Markings must be placed according to a consistent left-hand-traffic convention.
- Use PBR base color, normal, roughness and ambient-occlusion maps where available. Keep displacement/parallax limited to close-up surfaces.
- Build master materials and instances; avoid unique shader permutations for every prop.

### Japanese detail pass
- Left-hand traffic and right-side driver orientation for the environment's road logic.
- Japanese-style road signs, lane arrows, crosswalk patterns, tactile guidance paving, curb paint and signal placements.
- Utility poles, bundled overhead wires, junction boxes, transformers, drainage channels, vending machines, bicycle racks and narrow storefronts.
- Original Japanese-language shop signs with verified glyph coverage; no broken squares or fake pseudo-text.
- Distinctive roofline and facade variation; do not repeat the same building every block.

## Lighting, weather and reflections

- Establish physically plausible exposure and a readable day-to-night progression before adding emissive signage.
- Use a restrained emissive budget: signs and windows illuminate nearby surfaces without turning every street into a neon tunnel.
- Wet roads need roughness response, puddle masks in low areas, tire spray and headlight reflections. Avoid mirror-like full-road reflections.
- Glass needs layered reflection/refraction appropriate to platform; use captures or cheaper reflection methods on mobile.
- Rain streaks, splashes, wipers and snow should be distance-scaled and visibility-safe. Snow accumulation must be a separate material/state pass, not a white fog overlay.
- Use reflection captures / mobile-compatible methods for mobile. Desktop Lumen is not the mobile renderer solution.
- Keep fog physically restrained and use distance haze only to shape depth; never let it wash out the road or hide navigation cues.

## World Partition and streaming

- Save the first authored map as /Game/Maps/TNR_Tokyo_WP after enabling World Partition in the editor.
- Split authored districts into Data Layers. Keep essential road collision, junction logic and navigation available before optional decorative signage and rooftop props.
- Use partitioned PCG graphs for repeated street props, vegetation and building parcels. Exclude roads, intersections, drive lanes, sidewalks and building collision volumes from random scatter.
- Use deterministic seeds per district so regeneration does not reshuffle the world on every editor run.
- Use HLOD for distant building groups. Validate transitions from the driver's view at speed, including streaming source ahead of the vehicle.
- Do not claim seamless streaming until district boundaries are driven repeatedly without missing collision, visible pop-in or hitch spikes.

## Performance tiers

| Feature | Desktop Ultimate | Desktop High | Mobile High | Mobile Balanced |
|---|---|---|---|---|
| Building geometry | Full near-field detail, Nanite where appropriate | Same hero assets, reduced distant detail | Simplified facade/LOD meshes | Lower-cost LODs and reduced density |
| Textures | 2K–4K selectively | 2K hero, 1K background | Mostly 1K, selected 2K hero | 512–1K |
| Reflections | Lumen where validated; selective hardware RT only after profiling | Lumen software path | Reflection captures / platform-supported mobile method | Reduced captures and update frequency |
| Shadows | High-quality dynamic shadows | Reduced distant shadowing | Limited dynamic lights and shadow distance | Minimal dynamic shadow casters |
| Props | Dense near-field dressing | Cull small distant props | Density and update-rate reduction | Stronger culling and simpler collision |
| Weather | Full rain/wetness and particles | Reduced particle count | Scaled effects, no expensive desktop-only features | Minimal particles and cheaper wetness |

These are relative design targets, not verified device benchmarks. Final settings require Unreal Insights and physical device captures.

## Free asset source policy

- Quaternius Downtown City MegaKit: use only the free portion, and treat its Boston/NYC-style modular forms as donor geometry, not a finished Japanese city.
- Kenney City Kit Roads, Commercial, Industrial and Modular Buildings: useful CC0 structural/blockout sources; rebuild materials and detailing to fit the game's visual target.
- Poly Haven and ambientCG: use CC0 PBR surface materials and HDRIs after checking each asset's own license and resolution.
- Epic City Sample: potentially valuable for realistic city-scale techniques and content, but it is a large sample project with its own Epic license terms and engine-version compatibility checks. Do not blindly migrate a newer-engine project into UE 5.7.
- Never use paid assets or assets whose license cannot be confirmed. Maintain the per-asset intake record in FREE_ASSET_MANIFEST.md.

## Acceptance gates

1. **Greybox gate:** the entire block is drivable; collision, curb transitions, intersections and streaming work.
2. **Architecture gate:** distinct building silhouettes, rooflines, shopfronts, balconies, windows, shallow structural facade fins, and alleys; no obvious repeated wall pattern.
3. **Japanese identity gate:** left-hand traffic, road markings, tactile paving, signage, utility infrastructure and original Japanese storefront details read clearly.
4. **Material gate:** asphalt, concrete, glass, painted metal and brick have convincing roughness/normal response in dry and wet states.
5. **Lighting gate:** day/dusk/night are readable; signs are restrained; fog does not wash out the scene; wet reflections are not uniformly mirror-like.
6. **Gameplay gate:** driving at speed produces no snagging collision, missing road, invisible blocker or unsafe streaming boundary.
7. **Performance gate:** record frame-time percentiles, GPU/CPU time, memory and streaming hitches on each target tier. No performance claim without captures.
8. **Content gate:** all imported assets have recorded source, license, version and hashes; no paid or unclear-license content.

## Current state

The repository currently contains a UE 5.7 C++ foundation and configuration, not a completed authored Tokyo map. This document is the production specification for the first environment milestone. The actual .umap, PCG graphs, imported meshes, materials, HLODs and Data Layers must be created and visually tested in Unreal Editor. A text document or source-contract CI check is not a substitute for those assets.
