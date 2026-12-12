# White-haze regression verification

The runtime fog density is written by three independent paths in `src/main.js`:

1. The day/night controller.
2. The graphics-preset handler.
3. The per-frame weather update.

All three paths must retain the reduced `0.0007` ceiling and the wetness/daylight scaling. A correction to only the initial scene setup is insufficient: changing a graphics preset or entering a weather update can otherwise restore the previous heavier fog.

## Automated contract

Run:

```sh
npm run test:smoke
```

The performance contract checks that the old `0.0013` runtime cap is absent and that both the preset and per-frame weather assignments use the reduced formula. The startup contract also checks the day/night path.

## Manual visual check in Microsoft Edge

After opening the playable build:

1. Start a drive in a daylight scene and inspect the distant skyline and road horizon.
2. Switch between LOW, MEDIUM, HIGH, VERY HIGH, and ULTIMATE; the horizon should not wash out after a preset change.
3. Drive through dry, light-rain, and heavy-rain conditions; weather should not restore a bright white veil.
4. Advance through dusk/night and back to daylight; preserve intended atmospheric depth without flattening building contrast.
5. Capture the same camera position and quality preset before/after each transition for a direct comparison.

Automated source checks and browser startup tests do not prove the visual result. A real gameplay capture is still required to confirm the haze is gone, and hosted software-renderer timings are not a substitute for local GPU measurements.
