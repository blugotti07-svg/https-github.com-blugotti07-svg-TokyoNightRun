#pragma once

#include "CoreMinimal.h"
#include "ChaosWheeledVehiclePawn.h"
#include "TNRVehiclePawn.generated.h"

UCLASS()
class TOKYONIGHTRUNUE_API ATNRVehiclePawn : public AWheeledVehiclePawn
{
    GENERATED_BODY()

public:
    ATNRVehiclePawn();

    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

protected:
    void InputThrottle(float Value);
    void InputSteering(float Value);
    void InputBrake(float Value);
    void InputHandbrakePressed();
    void InputHandbrakeReleased();
};
