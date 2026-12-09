# Platform build plan

The commands below build the current Vite/Capacitor prototype only. The release target is the shared Unreal Engine 5.7 project; see [PLATFORM_READINESS.md](PLATFORM_READINESS.md) for its platform matrix and release gates.

## Current deliverable
- PC: playable browser build via Vite.
- Android/iOS: shared responsive game code plus Capacitor configuration; native projects are generated locally with Capacitor CLI.
- iOS: no Mac is needed to write or test the web game, but Xcode on macOS is required for the final native build, provisioning and signing.

## Android (Windows supported)
Install Node.js 24 and Android Studio. Run:
```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```
Use Android Studio to select a device/emulator, profile GPU/thermal behavior, and build a signed APK/AAB.

## iOS (Mac required for final build)
On a Mac with Xcode:
```bash
npm install
npm run build
npx cap add ios
npx cap sync ios
npx cap open ios
```
Set the bundle identifier, signing team, deployment target and capabilities in Xcode. Test on physical iPhones and iPads.

## Performance acceptance checklist
- For release, complete the 30-minute mobile / 60-minute PC-console thermal soak in PLATFORM_READINESS.md; require sustained frame-time captures before claiming 60 FPS.
- Dynamic resolution and quality tiers for lower-end phones.
- Test touch safe areas, orientation, pause/resume and backgrounding.
- Verify memory use, battery draw, thermal throttling and WebGL context recovery.
- Replace placeholder geometry with optimized authored assets and LODs.
