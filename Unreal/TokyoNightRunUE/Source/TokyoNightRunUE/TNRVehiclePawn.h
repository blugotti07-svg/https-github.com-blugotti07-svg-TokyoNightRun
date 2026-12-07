#pragma once

#include "CoreMinimal.h"
#include "WheeledVehiclePawn.h"
#include "TNRVehiclePawn.generated.h"

UCLASS()
class UWorldPartitionStreamingSourceComponent;

UCLASS()
class TOKYONIGHTRUNUE_API ATNRVehiclePawn : public AWheeledVehiclePawn
{
    GENERATED_BODY()

public:
    explicit ATNRVehiclePawn(const FObjectInitializer& ObjectInitializer = FObjectInitializer::Get());

    virtual void BeginPlay() override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="World Partition", meta=(AllowPrivateAccess="true"))
    TObjectPtr<UWorldPartitionStreamingSourceComponent> DistrictStreamingSource;



    void InputThrottle(float Value);
    void InputSteering(float Value);
    void InputBrake(float Value);
    void InputHandbrakePressed();
    void InputHandbrakeReleased();
};
