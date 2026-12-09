#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRHeadlightTestRig.generated.h"

class USceneComponent;
class USpotLightComponent;
class UStaticMeshComponent;

/**
 * Lightweight moving-headlight rig for the isolated wet-road validation map.
 * It is a lighting test prop, not a production vehicle or a substitute for
 * the Chaos vehicle pawn.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRHeadlightTestRig : public AActor
{
    GENERATED_BODY()

public:
    ATNRHeadlightTestRig();

    virtual void Tick(float DeltaSeconds) override;

protected:
    UPROPERTY(VisibleAnywhere, Category="Test Rig")
    TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY(VisibleAnywhere, Category="Test Rig")
    TObjectPtr<UStaticMeshComponent> BodyProxy;

    UPROPERTY(VisibleAnywhere, Category="Test Rig")
    TObjectPtr<USpotLightComponent> LeftHeadlight;

    UPROPERTY(VisibleAnywhere, Category="Test Rig")
    TObjectPtr<USpotLightComponent> RightHeadlight;

    UPROPERTY(EditAnywhere, Category="Test Rig|Motion", meta=(ClampMin="100.0"))
    float TravelDistance = 1800.0f;

    UPROPERTY(EditAnywhere, Category="Test Rig|Motion", meta=(ClampMin="0.01"))
    float TravelSpeed = 0.22f;

    UPROPERTY(EditAnywhere, Category="Test Rig|Motion")
    FVector PathCenter = FVector::ZeroVector;

    UPROPERTY(EditAnywhere, Category="Test Rig|Lighting", meta=(ClampMin="0.0"))
    float HeadlightIntensity = 18000.0f;

    UPROPERTY(EditAnywhere, Category="Test Rig|Lighting", meta=(ClampMin="1.0", ClampMax="179.0"))
    float HeadlightOuterCone = 38.0f;

private:
    float MotionPhase = 0.0f;
};
