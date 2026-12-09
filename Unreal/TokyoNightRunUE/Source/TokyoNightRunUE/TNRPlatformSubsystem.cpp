#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CoreDelegates.h"

const TCHAR* UTNRPlatformSubsystem::SaveSlotName = TEXT("TNR_PlayerProgress");

void UTNRPlatformSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    BackgroundHandle = FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(
        this, &UTNRPlatformSubsystem::HandleApplicationWillEnterBackground);
    ForegroundHandle = FCoreDelegates::ApplicationHasEnteredForegroundDelegate.AddUObject(
        this, &UTNRPlatformSubsystem::HandleApplicationHasEnteredForeground);
    LoadProgress();
}

void UTNRPlatformSubsystem::Deinitialize()
{
    if (BackgroundHandle.IsValid())
        FCoreDelegates::ApplicationWillEnterBackgroundDelegate.Remove(BackgroundHandle);
    if (ForegroundHandle.IsValid())
        FCoreDelegates::ApplicationHasEnteredForegroundDelegate.Remove(ForegroundHandle);
    SaveProgress();
    Super::Deinitialize();
}

UTNRSaveGame* UTNRPlatformSubsystem::LoadProgress()
{
    if (UGameplayStatics::DoesSaveGameExist(SaveSlotName, 0))
    {
        USaveGame* Loaded = UGameplayStatics::LoadGameFromSlot(SaveSlotName, 0);
        CurrentSave = Cast<UTNRSaveGame>(Loaded);
    }

    if (!CurrentSave)
        CurrentSave = Cast<UTNRSaveGame>(UGameplayStatics::CreateSaveGameObject(UTNRSaveGame::StaticClass()));

    return CurrentSave;
}

bool UTNRPlatformSubsystem::SaveProgress()
{
    if (!CurrentSave)
        return false;
    return UGameplayStatics::SaveGameToSlot(CurrentSave, SaveSlotName, 0);
}

void UTNRPlatformSubsystem::HandleApplicationWillEnterBackground()
{
    bApplicationSuspended = true;
    SaveProgress();
    OnApplicationSuspended.Broadcast();
}

void UTNRPlatformSubsystem::HandleApplicationHasEnteredForeground()
{
    bApplicationSuspended = false;
    LoadProgress();
    OnApplicationResumed.Broadcast();
}
