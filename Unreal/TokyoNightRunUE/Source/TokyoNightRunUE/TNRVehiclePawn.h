#pragma once

#include "CoreMinimal.h"
#include "WheeledVehiclePawn.h"
#include "TNRVehiclePawn.generated.h"

class UWorldPartitionStreamingSourceComponent;
class UTNRPlatformSubsystem;
class UTNRMobileControlsWidget;
class UTNRGarageWidget;
class UTNRSettingsWidget;

UCLASS()
class TOKYONIGHTRUNUE_API ATNRVehiclePawn : public AWheeledVehiclePawn
{
    GENERATED_BODY()

public:
    explicit ATNRVehiclePawn(const FObjectInitializer& ObjectInitializer = FObjectInitializer::Get());
    virtual void BeginPlay() override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;
    virtual void PossessedBy(AController* NewController) override;
    virtual void OnRep_Controller() override;

    UFUNCTION(BlueprintCallable, Category="Mobile Controls")
    void SetTouchThrottle(float Value);
    UFUNCTION(BlueprintCallable, Category="Mobile Controls")
    void SetTouchBrake(float Value);
    UFUNCTION(BlueprintCallable, Category="Mobile Controls")
    void SetTouchSteering(float Value);
    UFUNCTION(BlueprintCallable, Category="Mobile Controls")
    void SetTouchHandbrake(bool bPressed);
    UFUNCTION(BlueprintCallable, Category="Mobile Controls")
    void ResetTouchControls();

    UFUNCTION(BlueprintCallable, Category="Accessibility")
    void SetSteeringAccessibility(float Sensitivity, float DeadZone, bool bInvert);

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="World Partition", meta=(AllowPrivateAccess="true"))
    TObjectPtr<UWorldPartitionStreamingSourceComponent> DistrictStreamingSource;

    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category="Mobile Controls")
    TSubclassOf<UTNRMobileControlsWidget> MobileControlsWidgetClass;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Accessibility", meta=(ClampMin="0.25",ClampMax="2.0"))
    float SteeringSensitivity = 1.0f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Accessibility", meta=(ClampMin="0.0",ClampMax="0.4"))
    float SteeringDeadZone = 0.04f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Accessibility")
    bool bInvertSteering = false;

    void InputThrottle(float Value);
    void InputSteering(float Value);
    void InputBrake(float Value);
    void InputHandbrakePressed();
    void InputHandbrakeReleased();

private:
    UFUNCTION()
    void HandleApplicationSuspended();
    UFUNCTION()
    void HandleApplicationResumed();
    bool bPausedForApplicationLifecycle = false;
    UPROPERTY()
    TObjectPtr<UTNRMobileControlsWidget> ActiveMobileControls;
    void CreateMobileControls();
    UPROPERTY() TObjectPtr<UTNRGarageWidget> GarageWidget;
    UPROPERTY() TObjectPtr<UTNRSettingsWidget> SettingsWidget;
    void ToggleGarage();
    void ToggleSettings();
    void ApplyThrottle(float Value);
    void ApplySteering(float Value);
    void ApplyBrake(float Value);
    void ApplyHandbrake(bool bPressed);
};
