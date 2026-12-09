#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TNRSettingsWidget.generated.h"

class USlider;
class UCheckBox;
class UTextBlock;
class UTNRPlatformSubsystem;

UCLASS()
class TOKYONIGHTRUNUE_API UTNRSettingsWidget : public UUserWidget
{
    GENERATED_BODY()
protected:
    virtual void NativeConstruct() override;
private:
    UPROPERTY() TObjectPtr<UTNRPlatformSubsystem> Platform;
    UPROPERTY() TObjectPtr<USlider> SensitivitySlider;
    UPROPERTY() TObjectPtr<USlider> DeadZoneSlider;
    UPROPERTY() TObjectPtr<UCheckBox> InvertCheckBox;
    UPROPERTY() TObjectPtr<UTextBlock> StatusText;
    UFUNCTION() void SensitivityChanged(float Value);
    UFUNCTION() void DeadZoneChanged(float Value);
    UFUNCTION() void InvertChanged(bool bChecked);
    UFUNCTION() void ResetSettings();
    void PersistSettings();
};
