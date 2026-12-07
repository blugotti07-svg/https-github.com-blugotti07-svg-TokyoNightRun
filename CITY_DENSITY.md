# Tokyo city density and koi decoration

## World dimensions
- Free roam: 21 × 21 street axes, 441 intersections, a 1,400 m × 1,400 m navigable street grid.
- Free-roam buildings: 1,600 instanced building shells across the city blocks, with radial distance LOD and a bounded visible budget.
- Scrolling regional scenery: 16 streamed districts with Japanese storefront strips, signs, vending machines, lamps, pedestrian signals, crosswalks and district landmarks.
- Expressway/free-roam traffic pool: 24 original procedural NPC cars; mobile active traffic is capped at 18 and further constrained by measured device tier, memory, Low Power Mode and thermal state.
- Free-roam pedestrians: 112 desktop / 64 mobile instanced figures, animated on a 20 Hz crowd update. Expressway pedestrians remain a separate collision-aware population.
- Free-roam street dressing: instanced shop signs, awnings and vending machines, 84 streetlamp poles/heads and pavement light pools, 4 mobile / 8 desktop local accent lights, 441 intersections and batched lane markings.

## Vehicle silhouettes
The player vehicle is an original widebody fastback drift coupe with a tapered multi-station shell, sculpted hood, front canards, wide fenders, low roof, side skirts, diffuser, rear wing, larger stance and independent wheel suspension. Traffic cycles through original sedan, SUV, drift-coupe and hatchback profiles with sculpted hood/deck panels and beveled fastback roofs. Some drift coupes have restrained neon underglow. All shapes, colors and liveries are procedural and fictional; there are no real vehicle badges or exact production-car replicas.

## Koi ponds
Eight ponds are placed across the free-roam district and expressway scenery. Each includes a shallow stone basin, reflective water, rock edging, lily pads, subtle ripple rings and animated koi. Fish use low-poly procedural meshes with orange/white patterning, circular swim paths and tail motion.

## Performance model
- Building instances share three materials and one base geometry. LOD uses a radial cutoff rather than sorting all 1,600 buildings every update.
- The free-roam crowd uses instanced torso/head meshes; 64–112 people cost two crowd draw calls.
- Shop signs, awnings and vending machines use four instanced draw calls rather than individual meshes.
- Lane markings and crosswalks are batched; collision queries skip the building scan while the vehicle is on a road.
- Reflection cubemap updates render one face at a time across multiple frames instead of six faces in one hitch.
- The minimap updates at 10 Hz and the free-roam crowd at 20 Hz. Traffic, shadow maps, render scale, particles and simulation cadence remain controlled by the adaptive hardware budget.
- Apple GPU-family, thermal-state and Low Power Mode budgets are consumed when the native Capacitor performance plugin is registered. WebGL in WKWebView is still scheduled by iOS; this layer does not pin A-series CPU cores or override OS power management.
- 60 FPS is a target only. Profile representative iPhones, Android devices and PC GPUs before locking the default density.


## Mobile frame budget
- Mobile district facade maps are 512×1024 (desktop 1024×2048); mobile sidewalk maps are 512×512.
- Mobile city buildings/props do not cast into the global shadow pass. The player vehicle and sparse landmark geometry retain selective shadows.
- Mobile uses the static procedural sky environment for reflections; dynamic cubemap scene captures remain a desktop feature to avoid periodic extra scene renders and battery cost.
- Free-roam collision uses a per-block spatial broadphase for building bounds, and the sidewalk crowd remains instanced.

## Instanced street atmosphere
- Eight koi ponds share nine instance batches for bases, water, rims, rocks, lilies, flowers, ripples, fish bodies and tails.
- Six shared instance batches render the 16 neon bar fronts; puddles use one batch; the 18-wheel gravel truck uses two wheel batches.
- Pedestrians, storefront dressing, traffic LOD and lane markings retain bounded rendering budgets.
