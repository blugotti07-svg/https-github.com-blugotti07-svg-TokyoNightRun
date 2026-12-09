# Tokyo Night Run — rendering quality configuration

## What is now configured

- Lumen dynamic global illumination and Lumen reflections remain enabled in the project renderer settings.
- Virtual Shadow Maps are enabled for high-quality dynamic shadowing.
- Nanite, virtual textures and texture streaming are enabled.
- Hardware ray tracing support and Compute Skin Cache support are enabled at the project level.
- The Windows platform config selects DirectX 12 + Shader Model 6 and enables runtime hardware ray tracing on supported hardware.
- Unsupported Windows hardware can use Lumen's software ray tracing fallback. Mobile does not inherit the Windows ray-tracing setting.

## Windows desktop requirements

Hardware ray tracing requires a supported DX12/SM6 GPU and OS/driver stack. The current target RTX 5080 is in the supported GPU family, but actual availability still depends on the local UE 5.7 installation, driver, project shader platform and runtime device.

In Unreal Editor, verify:
1. Edit > Project Settings > Platforms > Windows: Default RHI is DirectX 12 and D3D12 Targeted Shader Formats includes SM6.
2. Edit > Project Settings > Engine > Rendering: Support Compute Skin Cache and Support Hardware Ray Tracing are enabled.
3. Engine > Rendering > Lumen: Use Hardware Ray Tracing When Available is enabled.
4. Restart the editor after changing hardware ray tracing support.
5. In a representative city block, inspect Lumen Overview, Lumen Scene, Reflections, Surface Cache coverage and Virtual Shadow Map visualizations; compare hardware and software tracing captures.
6. Capture the same wet-night driving route in Surface Cache and optional Hit Lighting for Reflections. Record GPU frame time, ray-tracing scene update time, reflection stability and visible material detail.

The Windows config enables ray tracing at runtime, but the editor verification above is still required. If UE 5.7 rewrites or rejects a config value, use the Project Settings UI and commit the editor-generated configuration.

## Quality intent

### Materials and textures
- Use high-quality PBR base color, normal and roughness maps; add metallic/AO only where physically appropriate.
- Keep roughness authored as a real material property, not a brightness control. Use tiled micro-normal detail for asphalt and concrete, with larger-scale breakup so repeated patterns do not read as plastic.
- Build separate dry and wet asphalt material states. Wetness should lower roughness and increase specular response gradually; puddle masks should be localized and irregular, with tire paths and aggregate retaining visible breakup. Avoid a single uniformly low-roughness road surface.
- Use 2K maps for hero storefronts and near-field road surfaces, 1K for ordinary building modules and smaller maps for distant/background assets.
- Use virtual textures for large surface sets where they reduce memory pressure; do not assume virtual texturing automatically improves every asset.
- Set texture groups and mip bias per platform. Inspect streaming pool over-budget warnings during district transitions.
- Use anisotropic filtering on roads and sidewalks; avoid globally forcing maximum-resolution mips.

### Shadows
- Keep Virtual Shadow Maps enabled for desktop deferred rendering.
- Author sensible light source sizes and avoid excessive overlapping movable shadow-casting lights.
- Use contact shadows and ambient occlusion selectively; they should reinforce contact, not create dark outlines everywhere.
- Mobile uses its own reduced shadow path and must not inherit desktop VSM assumptions.

### Lumen and reflections
- Use Lumen for dynamic diffuse bounce and reflections on desktop.
- Start with Surface Cache (`r.Lumen.HardwareRayTracing.LightingMode=0`) for the stable performance baseline. Epic documents this as the default lower-cost ray lighting mode.
- Treat Hit Lighting for Reflections (`r.Lumen.HardwareRayTracing.LightingMode=2`) as an optional, targeted upgrade. Prefer a Post Process Volume override for a specific showcase area or reflection-heavy camera rather than enabling it across the whole open world. Compare GPU time and image quality against Surface Cache before exposing it as an Ultimate/Cinematic option.
- Validate wet-road reflections with moving headlights, fixed streetlights, storefront emissives and passing traffic at night. Reflections should follow the light sources and road shape while remaining broken by roughness, puddle boundaries and tire tracks.
- Use accurate material roughness: wet asphalt should be reflective but broken by aggregate, puddles and tire paths; glass should reflect the environment without becoming a perfect mirror.
- Add reflection captures for mobile and fallback paths, with careful placement and update policy.
- Use a Post Process Volume in the authored map to set exposure, Lumen scene detail/quality, reflection roughness cutoff, color grading and local exposure. Project defaults alone cannot make the scene look accurate without correct lights, material values, geometry and exposure.

### Runtime wet-road controller (source scaffold)

The C++ actor `ATNRWetRoadController` provides the runtime bridge between weather state and road material instances:

- Place one `TNRWetRoadController` actor in the authored level.
- Add the actor tag `TNR_WetRoad` to each road actor whose materials should respond to rain.
- Add scalar parameters `TNR_RainIntensity`, `TNR_Wetness` and `TNR_PuddleAmount` to those road materials. The controller does not create the material graph or invent puddle masks; the material must use these values to blend its authored dry/wet roughness, normal and puddle detail.
- Call `SetWeatherTargets(RainIntensity, Wetness, PuddleAmount)` from the weather/time-of-day Blueprint or C++ system. Values are clamped to 0–1 and interpolated smoothly.
- Call `RefreshWetRoadMaterials()` after a streamed district adds road actors, so newly loaded road sections are registered.

The controller updates registered dynamic material instances at a 10 Hz cadence while a transition is active and disables its own tick when settled. This is source implementation only: no road material assets, puddle masks, street-light actors, authored level, or UE Editor render captures have been committed yet. A source-contract test checks the controller's registration, interpolation and parameter-update paths; that static test is not a UE 5.7 compile or visual validation.

## Lighting accuracy
- Use a physically scaled directional sun, sky atmosphere, skylight and local lights with plausible intensity, temperature and inverse-square falloff.
- Calibrate exposure using neutral grey and known reference surfaces before artistic grading; lock exposure during reference comparisons so auto-exposure does not hide lighting/material errors.
- Tune headlight and streetlight intensity, source size, color temperature and attenuation independently. Do not compensate for weak lighting by raising global exposure or emissive brightness.
- Keep emissive signs within a controlled luminance range and ensure they illuminate nearby surfaces naturally.
- Avoid excessive bloom, overexposed whites, crushed blacks and fog that washes out the road.
- Build separate day, dusk, night and rain lighting states. Use wetness material parameters and local puddle masks rather than simply increasing reflection intensity.

## Mobile rendering path

Epic's Mobile Renderer does not support Lumen. Android and iOS must use mobile-compatible lighting, reflection captures, reduced material complexity and device-specific scalability. A desktop renderer path on Android Vulkan is a separate, carefully measured option and must not be assumed to work across all target phones.

The Android and iOS DeviceProfiles remain separate. Do not enable global desktop hardware ray tracing for mobile. Use baked/static environment lighting where suitable, mobile reflection captures, restrained dynamic lights and carefully budgeted shadow casters.

## Performance guardrails

- A 60 FPS target allows 16.67 ms per frame; high-end visuals must fit the measured CPU and GPU budgets.
- Hardware ray tracing adds scene-update cost. Keep the ray tracing scene lean: use HLODs, culling, simplified ray-tracing representations and exclude tiny decorative meshes that do not contribute meaningful reflections or GI.
- Avoid large overlapping hidden/interior meshes, duplicate coplanar surfaces, dense wires, layered kitbash geometry and foliage in the ray-tracing scene unless they materially affect the image. Disable ray-tracing visibility on sky shells and other oversized non-contributors.
- Track ray-tracing instance counts and scene-update cost as each district is added; set a project-specific budget from measured blockout captures rather than assuming a universal safe instance limit.
- Profile ray-tracing active instances and GPU passes in the actual city block. Dense wires, fences, foliage and repeated props can inflate instance cost.
- Capture Unreal Insights traces and GPU profiles at day/night/rain, during driving and district transitions.
- Keep desktop Ultimate, desktop High, mobile High and mobile Balanced independent. Lower mobile texture sizes, reflection complexity, shadow distance, local light count, effects and view distance as needed.

## Verification boundary

The repository configuration has been changed, but this is not proof that UE 5.7 has accepted every setting or that the final environment looks correct. No UE editor render, ray-tracing visualization, packaged build or hardware performance capture has been performed by this commit. Verify in the local editor and on physical target devices before describing ray tracing or quality as visually validated.
