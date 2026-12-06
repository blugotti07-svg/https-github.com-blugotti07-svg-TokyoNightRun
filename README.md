# Tokyo Night Run

A browser-playable 3D night-driving prototype, with a Windows/PC development path and Capacitor configuration for Android and iOS. The current project is an early vertical slice, not a finished commercial game.

## Repository

The active development line is committed directly to `main`. The repository is private, matching the private GitHub setup used for the earlier game-render project.

## First boot: driver creation

- The first screen asks the player for a username and age, then lets them choose skin tone, hairstyle, hair color and outfit color.
- The prototype stores this profile in browser/device local storage only. It does not create an online account or transmit age/profile data. After the first setup, the saved driver is loaded automatically on later boots.
- The customized avatar appears beside a parked vehicle only during a wheel-removal action. The player cannot freely exit the car or walk around the world.

## Loading screen

- Original in-game-inspired car artwork, beginner driving tips, a white tip text treatment, black/red theme and a thin bright-red progress line with a 0–100% indicator.

## Graphics settings

Five selectable presets are available: LOW, MEDIUM, HIGH, VERY HIGH and ULTIMATE. They adjust render resolution, shadow-map resolution, fog and effects. ULTIMATE is experimental and may be too demanding for some devices; no preset guarantees 60 FPS.

The renderer currently uses Three.js WebGL. These settings do not add hardware ray tracing. Real ray tracing would require a different rendering path and compatible desktop/mobile hardware.

## Current gameplay

- Drive through a procedural neon Tokyo night environment with rain, traffic and a chase camera.
- Park nearby and hold E to remove a wheel; each wheel earns 100 points and exposes concrete support blocks.
- Wheel theft can trigger a police pursuit. A pull-over deducts 1,000 points; the custom stop treatment is original and does not copy GTA branding or assets.
- Start a taxi fare with T for 400 points or a street race with G for 750 points.
- Character customization is visual; the driver appears beside the target car during tyre theft only.

## World interactions and damage

- Pedestrians have simple walking and stumble/knockback states when struck. This is a non-graphic arcade response, not a full human biomechanics simulation.
- Roadside lamps can tip/fall after impacts. Fire hydrants can be knocked loose and move under a basic gravity/impulse model.
- Player, traffic and parked-car body meshes use subdivided geometry so impacts can deform different surface areas into visible dents. Each impact creates a different deformation pattern.
- Collision response, pedestrian motion, suspension, tire behavior and prop destruction are still simplified game physics. They need tuning and testing.

## Run on Windows / PC

Install Node.js 20+, then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Do not open `index.html` directly because ES modules need an HTTP server.

Controls: W/Up accelerate, S/Down brake, A/D or arrows steer, Space handbrake, E hold to remove a wheel, T start a taxi fare, G start a street race, R toggle rain, F fullscreen.

## Android

Windows is supported. Install Android Studio and Node.js 20+, then run:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Build and sign an APK/AAB in Android Studio.

## iOS

The web game and Capacitor configuration can be prepared on Windows. A native iOS build, provisioning and signing still require macOS and Xcode. When a Mac is available:

```bash
npm install
npm run build
npx cap add ios
npx cap sync ios
npx cap open ios
```

## Performance and status

60 FPS is a target, not a guarantee. Device profiling, thermal testing and tuning on actual phones/PCs are still required. The current cars and city are procedural placeholders. Detailed authored vehicle assets, advanced tire/suspension simulation, audio, persistent online services, save-data management, QA and store packaging remain future work.
