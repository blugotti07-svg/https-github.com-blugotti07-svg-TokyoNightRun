# Tokyo Night Run world effects

## Neon nightlife
Sixteen roadside bar/izakaya frontage units use original blue emissive signage, canopy lighting, and restrained blue point-light pools. These are procedural scene objects and do not use third-party logos or copied sign artwork.

## Distant fireworks
Three pooled particle bursts cycle through neon cyan, pink, violet, gold and mint colors. Each burst has a visible ascending rocket followed by an expanding particle explosion. They spawn high above the distant horizon ahead of the player. The third-person camera places them farther away and smaller; the dirtbike cockpit view moves them closer and increases their apparent scale. Particle counts are reduced on mobile.

## Wind-driven flags
Seven subdivided cloth flags are pinned along one edge and use a lightweight Verlet cloth simulation with wind force, gravity, structural/shear constraints and a fixed pole edge. The cloth meshes cast and receive shadows when the active quality tier enables shadow mapping.

## Water and wet-road effects
Roadside puddle meshes use a low-roughness clearcoat material. Driving through them at speed spawns pooled ballistic droplets with gravity, directional streaking, drag, energy loss and a small ground rebound. Wet burnouts add lateral water spray. The road's wetness system also increases clearcoat and lowers roughness as rain accumulates.

## Gravel truck and spill trail
An original articulated gravel truck appears in free roam and expressway driving. It has three tractor axles and six trailer axles: eighteen wheels total. Its rear tailgate opens during the spill cycle. Instanced gravel pieces pour from the back, fall under gravity, bounce and settle into a visible trail. A passing vehicle kicks settled pieces into the air, with a small secondary spray.

## Performance
- Fireworks use three pooled Points objects.
- Water droplets use a fixed-capacity InstancedMesh pool.
- Gravel uses a fixed-capacity InstancedMesh pool (150 pieces on mobile, 280 on desktop).
- Flag geometry is subdivided but kept small.
- Bar point lights are low range and use a restrained count.
- These effects are prototypes that need device profiling; they are not claims of a measured 60 FPS on every supported phone.


## Koi ponds
Eight decorative ponds are distributed across the free-roam and expressway areas. Each has a stone basin and edging, reflective clear-coated water, lily pads, subtle animated ripple rings and swimming orange/white koi with tail-fin motion. Fish count is reduced on mobile.

## Expanded population and map
The free-roam grid has expanded to 81 intersections and 256 procedural building instances. A 24-person mobile / 48-person desktop instanced crowd walks along sidewalks. The city belt now contains nine districts and a 1.8 km recycling loop. NPC traffic includes original sedan, SUV, hatchback and drift-coupe silhouettes; selected drift cars use restrained neon underglow.
