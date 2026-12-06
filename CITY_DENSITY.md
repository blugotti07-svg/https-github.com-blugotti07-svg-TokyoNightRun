# Tokyo city density and koi decoration

## World dimensions
- Free roam: 9 × 9 street axes, 81 intersections, 800 m × 800 m bounded map.
- Free-roam buildings: 256 procedural instances across 64 blocks, with distance-ranked visibility.
- Scrolling city: nine 200 m districts, for a 1.8 km loop before district chunks recycle.
- Expressway traffic: 18 procedural NPC cars; active count is constrained by the device profile.
- Free-roam pedestrians: 48 desktop / 24 mobile instanced figures. Expressway pedestrians are separate animated characters, with adaptive simulation cadence.

## Traffic silhouettes
The NPC fleet cycles through original sedan, SUV, drift-coupe and hatchback profiles. Some drift coupes have restrained neon underglow. All shapes, colors and liveries are procedural and fictional. There are no real vehicle badges, copied movie characters, copied film liveries or exact production-car replicas.

## Koi ponds
Eight ponds are placed across the free-roam district and expressway scenery. Each includes a shallow stone basin, reflective water, rock edging, lily pads, subtle ripple rings and animated koi. Fish use low-poly procedural meshes with orange/white patterning, circular swim paths and tail motion.

## Performance model
- Building instances share three materials and one base box geometry.
- The free-roam crowd uses instanced torso/head meshes rather than one draw call per person.
- Building visibility is ranked by distance; mobile receives a smaller visible building budget and fewer fish per pond.
- Traffic activity, shadow maps, render scale, particles and simulation cadence remain controlled by the adaptive hardware budget.
- 60 FPS is a target only. Profile representative iPhones, Android devices and PC GPUs before locking the default density.
