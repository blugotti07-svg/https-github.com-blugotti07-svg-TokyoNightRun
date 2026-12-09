#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "InputCoreTypes.h"
#include "TimerManager.h"
#include "TNRPlatformSubsystem.generated.h"

class UTNRSaveGame;

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FTNRPlatformLifecycleEvent);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FTNRDeviceProfileChanged, int32, QualityLevel);

UCLASS()
class TOKYONIGHTRUNUE_API UTNRPlatformSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()

public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;

    UPROPERTY(BlueprintAssignable, Category="Platform")
    FTNRPlatformLifecycleEvent OnApplicationSuspended;
    UPROPERTY(BlueprintAssignable, Category="Platform")
    FTNRPlatformLifecycleEvent OnApplicationResumed;
    UPROPERTY(BlueprintAssignable, Category="Platform")
    FTNRDeviceProfileChanged OnAdaptiveQualityChanged;

    UFUNCTION(BlueprintCallable, Category="Save")
    bool SaveProgress();
    UFUNCTION(BlueprintCallable, Category="Save")
    UTNRSaveGame* LoadProgress();
    UFUNCTION(BlueprintPure, Category="Save")
    UTNRSaveGame* GetCurrentSave() const { return CurrentSave; }

    UFUNCTION(BlueprintCallable, Category="Garage")
    bool AddCoins(int64 Amount);
    UFUNCTION(BlueprintCallable, Category="Garage")
    bool BuyVehicle(const FString& VehicleId);
    UFUNCTION(BlueprintPure, Category="Garage")
    int64 GetVehiclePrice(const FString& VehicleId) const;
    UFUNCTION(BlueprintCallable, Category="Garage")
    bool SelectVehicle(const FString& VehicleId);
    UFUNCTION(BlueprintCallable, Category="Progress")
    void SetLastDistrict(const FString& DistrictId);

    UFUNCTION(BlueprintCallable, Category="Input|Accessibility")
    bool RemapAxisKey(FName AxisName, FKey NewKey, float Scale);
    UFUNCTION(BlueprintCallable, Category="Input|Accessibility")
    bool RemapActionKey(FName ActionName, FKey NewKey);

    UFUNCTION(BlueprintPure, Category="Platform")
    FString GetDeviceDescription() const;
    UFUNCTION(BlueprintPure, Category="Platform")
    bool IsApplicationSuspended() const { return bApplicationSuspended; }
    UFUNCTION(BlueprintPure, Category="Platform")
    int32 GetAdaptiveQualityLevel() const { return AdaptiveQualityLevel; }

private:
    UPROPERTY()
    TObjectPtr<UTNRSaveGame> CurrentSave;

    bool bApplicationSuspended = false;
    bool bSaveDirty = false;
    int32 AdaptiveQualityLevel = 2;
    FDelegateHandle BackgroundHandle;
    FDelegateHandle ForegroundHandle;
    FTimerHandle ThermalPollHandle;

    void HandleApplicationWillEnterBackground();
    void HandleApplicationHasEnteredForeground();
    void RefreshThermalAndPerformanceProfile();
    bool CommitSaveToSlot(const FString& SlotName);

    static const TCHAR* SaveSlotNameA;
    static const TCHAR* SaveSlotNameB;
};
