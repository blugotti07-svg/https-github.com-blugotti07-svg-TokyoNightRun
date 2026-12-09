# Wet-night road material and lighting test specification

Status: authoring contract only. This file does not create Unreal material assets, actors, lights, a map, or a rendered test. Values below are starting ranges to tune in UE 5.7, not measured final settings.

## 1. Road material graph contract

Create a master opaque asphalt material with these scalar parameters, matching `ATNRWetRoadController` exactly:

- `TNR_RainIntensity`: 0–1 weather input
- `TNR_Wetness`: 0–1 road-surface water film
- `TNR_PuddleAmount`: 0–1 strength of the localized puddle mask

Keep separate texture inputs for asphalt base color, macro normal, micro normal, dry roughness, aggregate breakup and puddle mask. Do not use base-color darkening as the primary wetness effect.

### Roughness path

1. Sample authored dry roughness; retain its spatial variation.
2. Build a wet-film roughness target from wetness, starting around 0.40–0.55 rather than forcing the whole road to a mirror-like value.
3. Blend dry roughness toward the wet target using `TNR_Wetness`, then add subtle aggregate and tire-path breakup.
4. For puddles only, use the puddle mask multiplied by `TNR_PuddleAmount` to locally lower roughness further. Keep a non-zero roughness floor (initial target 0.22–0.30) and preserve fine normal detail.
5. Clamp the final roughness to a tested range (initial target 0.22–0.90). Never set the whole wet road to zero roughness.

Conceptually:

```
WetMask       = saturate(PuddleMask * TNR_PuddleAmount)
FilmWetness   = saturate(TNR_Wetness * (0.65 + 0.35 * TNR_RainIntensity))
FilmRoughness = lerp(DryRoughness, 0.48, FilmWetness)
PuddleRough   = lerp(FilmRoughness, 0.26, WetMask)
FinalRough    = clamp(PuddleRough + AggregateBreakup + TirePathBreakup, 0.22, 0.90)
```

The numeric constants are initial art-direction values. Calibrate them against the actual asphalt textures, light sizes, exposure and camera distance.

### Puddle and tire-path masks

- Use a low-frequency irregular mask (vertex color, RVT blend, or a dedicated mask texture) rather than uniform noise at pixel scale.
- Keep puddles in depressions, gutters, road seams and uneven patches; avoid evenly distributed spots.
- Tire paths should be separate from the puddle mask. They can have a slightly smoother, darker film, but retain aggregate and normal breakup.
- Blend normal detail rather than flattening it when wet. Keep the macro road shape and micro aggregate visible in grazing light.
- Use world-aligned tiling only where seams and texel density remain controlled. Validate UV scale on long road sections.
- Wetness may darken base color modestly, but preserve albedo identity and avoid a global black overlay.

### Material validation gates

- Dry and wet states must remain recognizably the same asphalt.
- A moving white headlight highlight must travel across the road surface and break up with aggregate, puddles and tire tracks.
- Reflections must not appear as a sharp continuous mirror across the entire road.
- Puddle highlights should be localized and visibly distinct from rough damp asphalt.
- No obvious tiling, swimming, shimmering or abrupt material-state pop during rain transitions.
- Confirm scalar parameters are present on every road material used by actors tagged `TNR_WetRoad`.

## 2. Night lighting test block

Build a small isolated test block before scaling to the open world:

- One straight asphalt lane, one curved lane section, one intersection and one sidewalk.
- Three road material states: dry, damp and puddled, with identical geometry and camera exposure.
- Two static streetlights with physically sized source geometry and plausible falloff.
- One storefront with restrained emissive signage and nearby receiving surfaces.
- One drivable test vehicle with two independently controlled headlights.
- A neutral grey reference card and a rough concrete sample for exposure/material comparison.
- A fixed camera plus a vehicle-follow camera. Lock exposure for A/B captures.

Use movable lights only where needed. Streetlights should illuminate pavement and nearby facades rather than relying on emissive meshes alone. Keep emissive sign luminance controlled so signs do not wash out the street.

## 3. Moving-headlight and reflection test sequence

1. Capture dry asphalt with streetlights only.
2. Set wetness to a low damp value; capture the same view without changing exposure.
3. Raise wetness and puddle amount; confirm only masked puddle regions become distinctly smoother.
4. Drive the test car slowly toward and past the fixed camera. Confirm headlight highlights move continuously across road geometry.
5. Repeat while steering through the curved lane to inspect highlight distortion and normal response.
6. Repeat with rain intensity changing gradually. Confirm no abrupt parameter jumps or visible material registration gaps.
7. Repeat with passing traffic headlights if traffic lights are available.
8. Compare Lumen Hardware Ray Tracing Surface Cache baseline against optional Hit Lighting for Reflections in a localized Post Process Volume.
9. Record GPU frame time, Lumen/reflection cost, ray-tracing scene update time, reflection stability and visual quality for each mode.
10. Repeat at day, dusk and night exposure states to catch over-darkening and exposure compensation.

## 4. Light authoring guardrails

- Use actual light components for illumination; emissive signs and bulb meshes are visual sources, not substitutes for light.
- Set streetlight and headlight intensity, source size, color temperature and attenuation independently.
- Avoid zero-sized point sources and excessively small bright emitters that create harsh, unstable highlights.
- Ensure headlights illuminate the road and roadside geometry with plausible beam direction and cutoff; use a separate low-cost visual lens emissive only as needed.
- Keep overlapping shadow-casting movable lights limited. Profile shadow and reflection cost with the representative traffic count.
- Do not raise global exposure to compensate for weak local lighting.
- Keep fog density low enough that road markings, storefront materials and distant building silhouettes remain legible.

## 5. Performance and platform split

- Desktop baseline: Lumen Surface Cache mode; compare Hit Lighting only in the isolated showcase block after profiling.
- Desktop ray-tracing scene: include road, major building shells, vehicle bodies and meaningful reflective contributors; exclude tiny decorative clutter unless it materially changes the result.
- Mobile: do not assume Lumen or desktop hardware ray tracing. Use a simpler wetness response, reflection captures or authored reflection probes, fewer dynamic shadow-casting lights and reduced material layers.
- Profile a representative moving vehicle and streetlight configuration at the 16.67 ms frame budget for 60 FPS; do not infer performance from editor stills.

## 6. Completion evidence required

This milestone is not complete until all of the following exist:

- Authored and committed Unreal material assets with the three controller parameters wired into the graph.
- A puddle/tire-path mask implementation and tested material instances.
- An authored UE level containing road geometry, streetlights, storefront light source, test vehicle and fixed camera.
- UE 5.7 editor compile/load success and no material shader errors.
- Before/after captures at fixed exposure for dry, damp and puddled road states.
- A moving-headlight capture showing stable reflections on straight and curved road.
- GPU timing comparison for Surface Cache and optional Hit Lighting.
- Separate mobile visual/performance validation; desktop captures do not count as mobile proof.

Until these artifacts and captures exist, describe this as a specification and source integration, not a finished wet-night scene.
