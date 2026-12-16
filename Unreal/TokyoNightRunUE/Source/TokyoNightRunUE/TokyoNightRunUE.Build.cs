using UnrealBuildTool;

public class TokyoNightRunUEModule : ModuleRules
{
    public TokyoNightRunUEModule(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[]
        {
            "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "UMG", "Slate", "SlateCore",
            "ChaosVehicles", "ChaosVehiclesCore", "Chaos", "PhysicsCore", "PCG", "ProceduralMeshComponent"
        });
    }
}
