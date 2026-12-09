#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRWetRoadController.generated.h"

class UMaterialInstanceDynamic;
class UPrimitiveComponent;

/**
 * Runtime wet-road material driver.
 *
 * Place one controller in the level. Tag road actors with "TNR_WetRoad" and
 * expose the scalar parameters below in their road materials. Call
 * RefreshWetRoadMaterials after a streamed district adds its road actors.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRWetRoadController : public AActor
{
    GENERATED_BODY()

public:
    ATNRWetRoadController();

    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;

    UFUNCTION(BlueprintCallable, Category="Weather|Roads")
    void SetWeatherTargets(float NewRainIntensity, float NewWetness, float NewPuddleAmount);

    UFUNCTION(BlueprintCallable, Category="Weather|Roads")
    void RefreshWetRoadMaterials();

    UFUNCTION(BlueprintPure, Category="Weather|Roads")
    float GetCurrentWetness() const { return CurrentWetness; }

protected:
    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Weather|Roads")
    FName WetRoadActorTag = TEXT("TNR_WetRoad");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Weather|Roads")
    FName RainIntensityParameter = TEXT("TNR_RainIntensity");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Weather|Roads")
    FName WetnessParameter = TEXT("TNR_Wetness");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Weather|Roads")
    FName PuddleAmountParameter = TEXT("TNR_PuddleAmount");

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Weather|Roads", meta=(ClampMin="0.1", ClampMax="10.0"))
    float TransitionSpeed = 1.8f;

private:
    UPROPERTY(Transient)
    TArray<TObjectPtr<UMaterialInstanceDynamic>> WetRoadMaterials;

    float CurrentRainIntensity = 0.0f;
    float CurrentWetness = 0.0f;
    float CurrentPuddleAmount = 0.0f;
    float TargetRainIntensity = 0.0f;
    float TargetWetness = 0.0f;
    float TargetPuddleAmount = 0.0f;
    float MaterialUpdateAccumulator = 0.0f;

    void ApplyWeatherParameters();
};
