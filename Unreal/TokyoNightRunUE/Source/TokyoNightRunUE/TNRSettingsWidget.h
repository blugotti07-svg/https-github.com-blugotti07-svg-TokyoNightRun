#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "Input/Reply.h"
#include "TNRSettingsWidget.generated.h"

class USlider;
class UCheckBox;
class UTextBlock;
class UButton;
class UTNRPlatformSubsystem;
struct FKeyEvent;

UCLASS()
class TOKYONIGHTRUNUE_API UTNRSettingsWidget : public UUserWidget
{
    GENERATED_BODY()
protected:
    virtual void NativeConstruct() override;
    virtual FReply NativeOnKeyDown(const FGeometry& InGeometry, const FKeyEvent& InKeyEvent) override;
    virtual bool SupportsKeyboardFocus() const override { return true; }
private:
    enum class EKeyCapture : uint8 { None, Throttle, Brake, Handbrake, SteerLeft, SteerRight };
    EKeyCapture PendingCapture = EKeyCapture::None;
    UPROPERTY() TObjectPtr<UTNRPlatformSubsystem> Platform;
    UPROPERTY() TObjectPtr<USlider> SensitivitySlider;
    UPROPERTY() TObjectPtr<USlider> DeadZoneSlider;
    UPROPERTY() TObjectPtr<UCheckBox> InvertCheckBox;
    UPROPERTY() TObjectPtr<UTextBlock> StatusText;
    UFUNCTION() void SensitivityChanged(float Value);
    UFUNCTION() void DeadZoneChanged(float Value);
    UFUNCTION() void InvertChanged(bool bChecked);
    UFUNCTION() void ResetSettings();
    UFUNCTION() void CaptureThrottle();
    UFUNCTION() void CaptureBrake();
    UFUNCTION() void CaptureHandbrake();
    UFUNCTION() void CaptureSteerLeft();
    UFUNCTION() void CaptureSteerRight();
    void BeginCapture(EKeyCapture Capture, const FText& Prompt);
    void PersistSettings();
};
