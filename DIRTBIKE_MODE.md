# Dirtbike mode

Tokyo Night Run now includes a separate original dirtbike vehicle path alongside the street cars.

## Vehicle and rider

- Procedural motocross-inspired bodywork with high-gloss clearcoated plastic shrouds, tank and fenders.
- Detailed frame tubes, swingarm, fork legs, suspension, engine casing, exhaust, front number plate, deep tread tyres, alloy hubs and spokes, and brake hardware.
- Original rider rig with a full-face motocross helmet and visor, jersey/chest protection, riding pants, boots and gloves.
- No manufacturer logos, copied model names or one-to-one branded vehicle body designs are used.

## Handling and controls

- Dirtbike mode has its own acceleration and top-speed envelope.
- Hold **Q** or the on-screen **WHEELIE** control to raise the front wheel. The front end pivots around the rear axle and uses a damped balance response.
- Press **E** or the on-screen **EMOTE** control while holding a wheelie to perform a rider gesture and earn a small points reward, with a cooldown to prevent button-spam farming.
- Press **C** or **1P VIEW** for a first-person cockpit view. The cockpit includes a digital speed display, handlebars, gloves and mirrors.
- The HUD is a compact translucent overlay so it obscures less of the scene.

## Racing and currency

- Dirtbikes can enter the existing street race event.
- The dedicated **DIRTBIKE RACE** event switches to the expressway course and runs a 1,100 m timed sprint. A successful finish awards 1,400 points; a timed-out run can earn a distance-based partial reward.
- Taxi side jobs remain car-only.

## Reflections, shadows and speed display

- Body plastics use clearcoat, low roughness and the procedural Tokyo environment map for glossy neon reflections.
- Mirror glass uses a low-resolution dynamic cube-camera capture, updated periodically while the bike is active (every 48 frames on web and 72 on native mobile). The reflective mirror panels and their housings cast/receive shadows when the platform shadow budget allows.
- The mirror capture is an environment reflection, not a separately calibrated rear-view video feed.
- The digital dashboard changes to red and displays an overspeed warning above 120 mph.

## Performance notes

- Dynamic mirror captures are deliberately low resolution (64 px on the web profile, 32 px on native mobile profiles) and update every 24 frames to control GPU cost.
- The bike's geometry is procedural and suitable as a gameplay prototype. Final production quality would still benefit from authored, optimized vehicle meshes, physically based material texture sets, and device-by-device profiling.
- 60 FPS remains a target; it must be verified on physical devices under sustained thermal load.
