# Live street crews, police intercepts and platform HUD

## Browser prototype implementation

- Six original, fictional drift crews have distinct districts, fictional vehicle IDs/names, paint colors, distinct body proportions, driving signatures and skill ratings.
- Six existing traffic actors are assigned crew identities and forced onto the drift-coupe profile and use lateral/yaw motion to read as active drift traffic without allocating extra vehicle meshes. The actors remain part of the existing traffic collision and adaptive-LOD systems.
- The featured crew at a live meet, or a roaming crew car, can be challenged when the player is within 92 world units. The current challenge is a 45-second drift session with selectable 250, 500, 1,000, 2,500 or 5,000-token wagers. The existing wallet is the token ledger; settlement is net +/- wager, with a 25% victory bonus.
- A wanted NPC is marked with a yellow overhead arrow and yellow map dot. A separate patrol vehicle follows it independently from the player's own police-heat system. A successful player collision stops the wanted NPC, awards 500 tokens and persists the Good Citizen achievement flag locally.
- The map, speed readout and challenge controls use platform-specific CSS profiles. Desktop and console keep the map in the lower-left peripheral area; touch devices move it below the top-left header and keep speed near the lower-right thumb zone. A connected gamepad switches the HUD profile to console.

## Known scope boundaries

- The current browser build is a local single-player simulation. It does not provide real online multiplayer, server-authoritative wagers, or a persistent cross-device leaderboard. Token balances and achievements are local storage only.
- NPC meet staging now includes four lightweight parked-car clones and a LIVE MEET sign at a nearby free-roam intersection, alongside roaming drift-crew traffic and the existing local meet activity. A fully autonomous multi-car gathering director, crew-specific dialogue, and persistent NPC schedules are follow-up work; do not describe those as complete.
- The browser prototype's police patrol follows the wanted NPC, but does not yet implement full pursuit tactics, roadblocks, coordinated backup, or arrest animations.
- Unreal Engine 5.7 source remains a separate scaffold. These browser behaviors have not yet been ported into UE C++/Blueprints, UMG, Chaos Vehicles or World Partition Data Layers.

## Validation contract

Run npm run build, node tests/street-activities.mjs, node tests/underground-culture.mjs, and the full npm run test:smoke suite. The hosted platform-validation workflow builds Android and iOS targets and checks the Unreal source contract, but does not compile the Unreal Editor project or validate real iOS hardware.
