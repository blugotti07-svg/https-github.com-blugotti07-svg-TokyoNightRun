# Vehicle damage and glass simulation

## Per-vehicle damage state
Every player/traffic vehicle tracks collision count and cumulative abrasion. Collision marks are generated at the impact location with per-impact variation in scratch count, length, direction, exposed-metal chips and opacity. The abrasion level is tracked separately per vehicle and progressively raises paint roughness, lowers clearcoat and subtly changes the surface color.

## Localized panel deformation
The body shell, hood, deck/trunk and side panels use subdivided geometry. A collision transforms the world impact point into each panel's local space and deforms nearby vertices along their surface normals. A smooth radial falloff, crease lip and per-impact ripple seed make each dent different. This is a real-time arcade deformation approximation, not an engineering crash solver.

## Lighting and detachable components
Front and rear bumpers are independent parts. The nearest impacted headlight or taillight can detach separately. Wheels can also detach from NPC cars after sufficiently strong impacts. Detached parts receive a velocity impulse, gravity, drag, angular velocity and ground bounces.

## Windshield and rear window
Player and NPC cars have separate front windshield and rear-window panes. A high-energy front/rear impact hides the pane and creates a short-lived spiderweb crack overlay. After the crack phase, the pane breaks into 16–28 triangular fragments. Each fragment receives an impact-directed impulse, angular velocity, gravity, drag and bounce response. The rear pane is present on the current procedural sedan, SUV, hatchback and drift-coupe fleet.

## Known limits
- Damage is visual and gameplay-oriented, not calibrated against real vehicle crash tests.
- Glass shards are rigid triangular pieces; no stress-field fracture or laminated-glass membrane is simulated.
- Side windows, mirrors, interior airbags and occupant injury systems are not part of this damage pass.
- Debris counts, collision severity and glass break thresholds require playtesting and mobile thermal profiling.
