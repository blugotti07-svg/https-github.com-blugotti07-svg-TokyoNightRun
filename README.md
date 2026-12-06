# Tokyo Night Run

A cross-platform 3D night-driving vertical slice. The current build is a browser-playable PC prototype with responsive touch controls and a Capacitor path for Android and iOS.

## Play on PC

Install Node.js 20+, then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173). Do not open index.html directly because ES modules need an HTTP server.

Controls: W/Up accelerate, S/Down brake, A/D or arrows steer, Space handbrake, R toggle rain, F fullscreen.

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

The web game and Capacitor configuration can be prepared on Windows. A native iOS build, provisioning and signing require Xcode on macOS. When a Mac is available, run:

```bash
npm install
npm run build
npx cap add ios
npx cap sync ios
npx cap open ios
```

Configure the Apple Developer signing team in Xcode.

## Rendering and performance

Three.js WebGL; procedural city blocks, neon signage, road markings, roadside lights, rain particles and traffic; chase camera; simplified acceleration, braking, steering and wet-grip model. The renderer caps device pixel ratio at 1.8.

60 FPS is a target, not a guarantee. Device profiling, quality tiers and real-device thermal testing are still required. This WebGL build does not implement hardware ray tracing; it uses conventional real-time lighting, emissive neon, fog and material reflections. A future desktop renderer can add a ray-traced path where supported.

## Status

This is an early playable vertical slice, not a finished commercial game. The car and city are procedural placeholders. Detailed licensed vehicle assets, authored Tokyo roads, advanced tire/suspension simulation, collision response, audio, menus, save data, accessibility, QA and store packaging remain future work.
