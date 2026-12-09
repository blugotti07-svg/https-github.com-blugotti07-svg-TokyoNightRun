#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "TNRPlatformSubsystem.generated.h"

class UTNRSaveGame;

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FTNRPlatformLifecycleEvent);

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

    UFUNCTION(BlueprintCallable, Category="Save")
    bool SaveProgress();

    UFUNCTION(BlueprintCallable, Category="Save")
    UTNRSaveGame* LoadProgress();

    UFUNCTION(BlueprintPure, Category="Save")
    UTNRSaveGame* GetCurrentSave() const { return CurrentSave; }

    UFUNCTION(BlueprintPure, Category="Platform")
    bool IsApplicationSuspended() const { return bApplicationSuspended; }

private:
    UPROPERTY()
    TObjectPtr<UTNRSaveGame> CurrentSave;

    bool bApplicationSuspended = false;
    FDelegateHandle BackgroundHandle;
    FDelegateHandle ForegroundHandle;

    void HandleApplicationWillEnterBackground();
    void HandleApplicationHasEnteredForeground();

    static const TCHAR* SaveSlotName;
};
