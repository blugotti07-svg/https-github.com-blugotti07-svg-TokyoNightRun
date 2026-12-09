#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CoreDelegates.h"
#include "GenericPlatform/GenericPlatformMisc.h"
#include "GenericPlatform/GenericPlatformProperties.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/InputSettings.h"
#include "TimerManager.h"

const TCHAR* UTNRPlatformSubsystem::SaveSlotNameA = TEXT("TNR_PlayerProgress_A");
const TCHAR* UTNRPlatformSubsystem::SaveSlotNameB = TEXT("TNR_PlayerProgress_B");

void UTNRPlatformSubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
    Super::Initialize(Collection);
    BackgroundHandle = FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(this, &UTNRPlatformSubsystem::HandleApplicationWillEnterBackground);
    ForegroundHandle = FCoreDelegates::ApplicationHasEnteredForegroundDelegate.AddUObject(this, &UTNRPlatformSubsystem::HandleApplicationHasEnteredForeground);
    LoadProgress();
    RefreshThermalAndPerformanceProfile();
    if (GetWorld())
        GetWorld()->GetTimerManager().SetTimer(ThermalPollHandle, this, &UTNRPlatformSubsystem::RefreshThermalAndPerformanceProfile, 20.0f, true);
}

void UTNRPlatformSubsystem::Deinitialize()
{
    if (GetWorld()) GetWorld()->GetTimerManager().ClearTimer(ThermalPollHandle);
    if (BackgroundHandle.IsValid()) FCoreDelegates::ApplicationWillEnterBackgroundDelegate.Remove(BackgroundHandle);
    if (ForegroundHandle.IsValid()) FCoreDelegates::ApplicationHasEnteredForegroundDelegate.Remove(ForegroundHandle);
    SaveProgress();
    Super::Deinitialize();
}

UTNRSaveGame* UTNRPlatformSubsystem::LoadProgress()
{
    UTNRSaveGame* SaveA = Cast<UTNRSaveGame>(UGameplayStatics::LoadGameFromSlot(SaveSlotNameA, 0));
    UTNRSaveGame* SaveB = Cast<UTNRSaveGame>(UGameplayStatics::LoadGameFromSlot(SaveSlotNameB, 0));
    if (SaveA && SaveB)
        CurrentSave = SaveA->SaveGeneration >= SaveB->SaveGeneration ? SaveA : SaveB;
    else
        CurrentSave = SaveA ? SaveA : SaveB;

    // Migrate the original single-slot prototype save without discarding player progress.
    if (!CurrentSave)
        CurrentSave = Cast<UTNRSaveGame>(UGameplayStatics::LoadGameFromSlot(TEXT("TNR_PlayerProgress"), 0));
    if (!CurrentSave)
        CurrentSave = Cast<UTNRSaveGame>(UGameplayStatics::CreateSaveGameObject(UTNRSaveGame::StaticClass()));

    if (CurrentSave)
    {
        CurrentSave->SchemaVersion = FMath::Max(CurrentSave->SchemaVersion, 1);
        CurrentSave->SteeringSensitivity = FMath::Clamp(CurrentSave->SteeringSensitivity, 0.25f, 2.0f);
        CurrentSave->SteeringDeadZone = FMath::Clamp(CurrentSave->SteeringDeadZone, 0.0f, 0.4f);
        if (!CurrentSave->OwnedVehicleIds.Contains(TEXT("starter")))
            CurrentSave->OwnedVehicleIds.Insert(TEXT("starter"), 0);
        if (!CurrentSave->OwnedVehicleIds.Contains(CurrentSave->SelectedVehicleId))
            CurrentSave->SelectedVehicleId = TEXT("starter");
    }
    return CurrentSave;
}

bool UTNRPlatformSubsystem::CommitSaveToSlot(const FString& SlotName)
{
    return CurrentSave && UGameplayStatics::SaveGameToSlot(CurrentSave, SlotName, 0);
}

bool UTNRPlatformSubsystem::SaveProgress()
{
    if (!CurrentSave) return false;
    ++CurrentSave->SaveGeneration;
    const TCHAR* TargetSlot = (CurrentSave->SaveGeneration % 2 == 0) ? SaveSlotNameA : SaveSlotNameB;
    if (!CommitSaveToSlot(TargetSlot))
    {
        --CurrentSave->SaveGeneration;
        return false;
    }
    bSaveDirty = false;
    return true;
}

bool UTNRPlatformSubsystem::AddCoins(int64 Amount)
{
    if (!CurrentSave || Amount <= 0 || CurrentSave->Coins > MAX_int64 - Amount) return false;
    CurrentSave->Coins += Amount;
    bSaveDirty = true;
    if (SaveProgress()) return true;
    CurrentSave->Coins -= Amount;
    return false;
}

int64 UTNRPlatformSubsystem::GetVehiclePrice(const FString& VehicleId) const
{
    static const TMap<FString, int64> Prices = {
        { TEXT("starter"), 0 }, { TEXT("s13"), 12000 }, { TEXT("supra"), 45000 },
        { TEXT("rx7"), 38000 }, { TEXT("evo"), 32000 }, { TEXT("silvia_s15"), 28000 }
    };
    const int64* Price = Prices.Find(VehicleId);
    return Price ? *Price : INDEX_NONE;
}

bool UTNRPlatformSubsystem::BuyVehicle(const FString& VehicleId)
{
    if (!CurrentSave || VehicleId.IsEmpty() || VehicleId == TEXT("starter")) return false;
    const int64 Price = GetVehiclePrice(VehicleId);
    if (Price < 0 || CurrentSave->OwnedVehicleIds.Contains(VehicleId) || CurrentSave->Coins < Price) return false;

    const int64 PreviousCoins = CurrentSave->Coins;
    const FString PreviousSelection = CurrentSave->SelectedVehicleId;
    CurrentSave->Coins -= Price;
    CurrentSave->OwnedVehicleIds.Add(VehicleId);
    CurrentSave->SelectedVehicleId = VehicleId;
    bSaveDirty = true;
    if (SaveProgress()) return true;

    // Roll back the in-memory transaction if persistence fails.
    CurrentSave->Coins = PreviousCoins;
    CurrentSave->OwnedVehicleIds.Remove(VehicleId);
    CurrentSave->SelectedVehicleId = PreviousSelection;
    return false;
}

bool UTNRPlatformSubsystem::SelectVehicle(const FString& VehicleId)
{
    if (!CurrentSave || !CurrentSave->OwnedVehicleIds.Contains(VehicleId)) return false;
    const FString PreviousSelection = CurrentSave->SelectedVehicleId;
    CurrentSave->SelectedVehicleId = VehicleId;
    bSaveDirty = true;
    if (SaveProgress()) return true;
    CurrentSave->SelectedVehicleId = PreviousSelection;
    return false;
}

void UTNRPlatformSubsystem::SetLastDistrict(const FString& DistrictId)
{
    if (!CurrentSave || DistrictId.IsEmpty() || CurrentSave->LastDistrictId == DistrictId) return;
    const FString PreviousDistrict = CurrentSave->LastDistrictId;
    CurrentSave->LastDistrictId = DistrictId;
    bSaveDirty = true;
    if (!SaveProgress()) CurrentSave->LastDistrictId = PreviousDistrict;
}

bool UTNRPlatformSubsystem::RemapAxisKey(FName AxisName, FKey NewKey, float Scale)
{
    if (AxisName.IsNone() || !NewKey.IsValid() || !FMath::IsFinite(Scale) || FMath::Abs(Scale) < KINDA_SMALL_NUMBER) return false;
    UInputSettings* Settings = UInputSettings::GetInputSettings();
    if (!Settings) return false;
    const TArray<FInputAxisKeyMapping> Existing = Settings->GetAxisMappings();
    for (const FInputAxisKeyMapping& Mapping : Existing)
        if (Mapping.AxisName == AxisName && FMath::Sign(Mapping.Scale) == FMath::Sign(Scale)) Settings->RemoveAxisMapping(Mapping, false);
    Settings->AddAxisMapping(FInputAxisKeyMapping(AxisName, NewKey, FMath::Clamp(Scale, -1.0f, 1.0f)), true);
    Settings->SaveKeyMappings();
    Settings->SaveConfig();
    return true;
}

bool UTNRPlatformSubsystem::RemapActionKey(FName ActionName, FKey NewKey)
{
    if (ActionName.IsNone() || !NewKey.IsValid()) return false;
    UInputSettings* Settings = UInputSettings::GetInputSettings();
    if (!Settings) return false;
    const TArray<FInputActionKeyMapping> Existing = Settings->GetActionMappings();
    for (const FInputActionKeyMapping& Mapping : Existing)
        if (Mapping.ActionName == ActionName) Settings->RemoveActionMapping(Mapping, false);
    Settings->AddActionMapping(FInputActionKeyMapping(ActionName, NewKey), true);
    Settings->SaveKeyMappings();
    Settings->SaveConfig();
    return true;
}

FString UTNRPlatformSubsystem::GetDeviceDescription() const
{
    return FString::Printf(TEXT("%s | %s"), *FPlatformMisc::GetDeviceMakeAndModel(), *FPlatformMisc::GetOSVersion());
}

void UTNRPlatformSubsystem::RefreshThermalAndPerformanceProfile()
{
    if (!FPlatformProperties::IsMobilePlatform()) return;

    const EDeviceThermalState ThermalState = FPlatformMisc::GetDeviceThermalState();
    const float ThermalLevel = ThermalState == EDeviceThermalState::Unsupported
        ? FPlatformMisc::GetDeviceTemperatureLevel()
        : static_cast<float>(ThermalState);

    int32 TargetQuality = 2;
    if (ThermalLevel >= 4.0f) TargetQuality = 0;
    else if (ThermalLevel >= 3.0f) TargetQuality = 1;

    if (TargetQuality == AdaptiveQualityLevel) return;
    AdaptiveQualityLevel = TargetQuality;
    if (UGameUserSettings* UserSettings = UGameUserSettings::GetGameUserSettings())
    {
        UserSettings->SetOverallScalabilityLevel(AdaptiveQualityLevel);
        UserSettings->ApplySettings(false);
    }
    OnAdaptiveQualityChanged.Broadcast(AdaptiveQualityLevel);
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
    RefreshThermalAndPerformanceProfile();
    OnApplicationResumed.Broadcast();
}
