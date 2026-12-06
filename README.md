# Tokyo Night Run

A cross-platform 3D night-driving vertical slice. The current build is a browser-playable PC prototype with responsive touch controls and a Capacitor path for Android and iOS.

## Play on PC

Install Node.js 20+, then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173). Do not open index.html directly because ES modules need an HTTP server.

Controls: W/Up accelerate, S/Down brake, A/D or arrows steer, Space handbrake, E hold to remove a wheel, T start a taxi fare, G start a street race, R toggle rain, F fullscreen. On mobile, use the on-screen ACTION, TAXI and RACE buttons.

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

## Street Hustle gameplay\n\n- Parked cars spawn along the roadside. Stop nearby and hold E to remove a wheel; each wheel is worth 100 points. Removed wheels reveal concrete support blocks under the car.\n- Wheel theft can trigger a police pursuit. Escape by keeping moving long enough, or stop and accept the original pull-over sequence and 1,000-point fine. The stop screen and typography are original and do not reproduce GTA branding or assets.\n- Start a taxi fare with T and drive the route distance to collect 400 points.\n- Start an underground race with G and complete the course distance to earn 750 points.\n- Points are shown in the on-screen bank.\n\nThese are early arcade mission systems; they are not yet a full open-world mission framework.\n\n## Rendering and performance

Three.js WebGL; procedural city blocks, neon signage, road markings, roadside lights, rain particles and traffic; chase camera; simplified acceleration, braking, steering and wet-grip model. The renderer caps device pixel ratio at 1.8.

60 FPS is a target, not a guarantee. Device profiling, quality tiers and real-device thermal testing are still required. This WebGL build does not implement hardware ray tracing; it uses conventional real-time lighting, emissive neon, fog and material reflections. A future desktop renderer can add a ray-traced path where supported.

## Status

This is an early playable vertical slice, not a finished commercial game. The car and city are procedural placeholders. Detailed licensed vehicle assets, authored Tokyo roads, advanced tire/suspension simulation, collision response, audio, menus, save data, accessibility, QA and store packaging remain future work.
