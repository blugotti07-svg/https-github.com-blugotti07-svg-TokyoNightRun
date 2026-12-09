#include "TNRWetRoadController.h"

#include "Components/PrimitiveComponent.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"

ATNRWetRoadController::ATNRWetRoadController()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickInterval = 0.1f;
}

void ATNRWetRoadController::BeginPlay()
{
    Super::BeginPlay();
    RefreshWetRoadMaterials();
    ApplyWeatherParameters();
    SetActorTickEnabled(false);
}

void ATNRWetRoadController::SetWeatherTargets(float NewRainIntensity, float NewWetness, float NewPuddleAmount)
{
    TargetRainIntensity = FMath::Clamp(NewRainIntensity, 0.0f, 1.0f);
    TargetWetness = FMath::Clamp(NewWetness, 0.0f, 1.0f);
    TargetPuddleAmount = FMath::Clamp(NewPuddleAmount, 0.0f, 1.0f);
    SetActorTickEnabled(
        !FMath::IsNearlyEqual(CurrentRainIntensity, TargetRainIntensity, 0.001f) ||
        !FMath::IsNearlyEqual(CurrentWetness, TargetWetness, 0.001f) ||
        !FMath::IsNearlyEqual(CurrentPuddleAmount, TargetPuddleAmount, 0.001f));
}

void ATNRWetRoadController::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    CurrentRainIntensity = FMath::FInterpTo(CurrentRainIntensity, TargetRainIntensity, DeltaSeconds, TransitionSpeed);
    CurrentWetness = FMath::FInterpTo(CurrentWetness, TargetWetness, DeltaSeconds, TransitionSpeed);
    CurrentPuddleAmount = FMath::FInterpTo(CurrentPuddleAmount, TargetPuddleAmount, DeltaSeconds, TransitionSpeed);

    MaterialUpdateAccumulator += DeltaSeconds;
    if (MaterialUpdateAccumulator >= 0.1f)
    {
        MaterialUpdateAccumulator = 0.0f;
        ApplyWeatherParameters();
    }

    const bool bTransitionComplete =
        FMath::IsNearlyEqual(CurrentRainIntensity, TargetRainIntensity, 0.001f) &&
        FMath::IsNearlyEqual(CurrentWetness, TargetWetness, 0.001f) &&
        FMath::IsNearlyEqual(CurrentPuddleAmount, TargetPuddleAmount, 0.001f);

    if (bTransitionComplete)
    {
        CurrentRainIntensity = TargetRainIntensity;
        CurrentWetness = TargetWetness;
        CurrentPuddleAmount = TargetPuddleAmount;
        ApplyWeatherParameters();
        SetActorTickEnabled(false);
    }
}

void ATNRWetRoadController::RefreshWetRoadMaterials()
{
    WetRoadMaterials.Reset();

    if (WetRoadActorTag.IsNone())
    {
        return;
    }

    for (TActorIterator<AActor> ActorIt(GetWorld()); ActorIt; ++ActorIt)
    {
        AActor* RoadActor = *ActorIt;
        if (!IsValid(RoadActor) || !RoadActor->ActorHasTag(WetRoadActorTag))
        {
            continue;
        }

        TArray<UPrimitiveComponent*> PrimitiveComponents;
        RoadActor->GetComponents<UPrimitiveComponent>(PrimitiveComponents);

        for (UPrimitiveComponent* Primitive : PrimitiveComponents)
        {
            if (!IsValid(Primitive))
            {
                continue;
            }

            const int32 MaterialCount = Primitive->GetNumMaterials();
            for (int32 MaterialIndex = 0; MaterialIndex < MaterialCount; ++MaterialIndex)
            {
                UMaterialInterface* ExistingMaterial = Primitive->GetMaterial(MaterialIndex);
                if (!ExistingMaterial)
                {
                    continue;
                }

                UMaterialInstanceDynamic* DynamicMaterial = Cast<UMaterialInstanceDynamic>(ExistingMaterial);
                if (!DynamicMaterial)
                {
                    DynamicMaterial = Primitive->CreateAndSetMaterialInstanceDynamic(MaterialIndex);
                }

                if (DynamicMaterial)
                {
                    WetRoadMaterials.AddUnique(DynamicMaterial);
                }
            }
        }
    }

    ApplyWeatherParameters();
}

void ATNRWetRoadController::ApplyWeatherParameters()
{
    for (int32 Index = WetRoadMaterials.Num() - 1; Index >= 0; --Index)
    {
        UMaterialInstanceDynamic* Material = WetRoadMaterials[Index];
        if (!IsValid(Material))
        {
            WetRoadMaterials.RemoveAtSwap(Index);
            continue;
        }

        Material->SetScalarParameterValue(RainIntensityParameter, CurrentRainIntensity);
        Material->SetScalarParameterValue(WetnessParameter, CurrentWetness);
        Material->SetScalarParameterValue(PuddleAmountParameter, CurrentPuddleAmount);
    }
}
