#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TNRMobileControlsWidget.generated.h"

class UButton;
class USlider;
class ATNRVehiclePawn;

UCLASS()
class TOKYONIGHTRUNUE_API UTNRMobileControlsWidget : public UUserWidget
{
    GENERATED_BODY()

protected:
    virtual void NativeConstruct() override;

private:
    UPROPERTY()
    TObjectPtr<ATNRVehiclePawn> VehiclePawn;
    UPROPERTY()
    TObjectPtr<UButton> ThrottleButton;
    UPROPERTY()
    TObjectPtr<UButton> BrakeButton;
    UPROPERTY()
    TObjectPtr<UButton> HandbrakeButton;
    UPROPERTY()
    TObjectPtr<USlider> SteeringSlider;

    UFUNCTION()
    void ThrottlePressed();
    UFUNCTION()
    void ThrottleReleased();
    UFUNCTION()
    void BrakePressed();
    UFUNCTION()
    void BrakeReleased();
    UFUNCTION()
    void HandbrakePressed();
    UFUNCTION()
    void HandbrakeReleased();
    UFUNCTION()
    void SteeringChanged(float Value);
    UFUNCTION()
    void SteeringReleased();
};
