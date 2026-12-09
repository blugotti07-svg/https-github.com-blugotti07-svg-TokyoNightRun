#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "TNRGarageWidget.generated.h"

class UVerticalBox;
class UTextBlock;
class UTNRPlatformSubsystem;

UCLASS()
class TOKYONIGHTRUNUE_API UTNRGarageWidget : public UUserWidget
{
    GENERATED_BODY()
protected:
    virtual void NativeConstruct() override;
private:
    UPROPERTY() TObjectPtr<UVerticalBox> VehicleList;
    UPROPERTY() TObjectPtr<UTextBlock> StatusText;
    UPROPERTY() TObjectPtr<UTNRPlatformSubsystem> Platform;
    void RefreshGarage();
    UFUNCTION() void BuyS13();
    UFUNCTION() void BuySupra();
    UFUNCTION() void BuyRX7();
    UFUNCTION() void BuyEvo();
    UFUNCTION() void BuySilvia();
    UFUNCTION() void SelectStarter();
    UFUNCTION() void SelectS13();
    UFUNCTION() void SelectSupra();
    UFUNCTION() void SelectRX7();
    UFUNCTION() void SelectEvo();
    UFUNCTION() void SelectSilvia();
    void PurchaseOrSelect(const FString& VehicleId);
};
