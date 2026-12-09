#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/CoreDelegates.h"
#include "GenericPlatform/GenericPlatformMisc.h"
#include "GenericPlatform/GenericPlatformProperties.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/InputSettings.h"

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

    if (!CurrentSave)
        CurrentSave = Cast<UTNRSaveGame>(UGameplayStatics::CreateSaveGameObject(UTNRSaveGame::StaticClass()));

    if (CurrentSave)
    {
        CurrentSave->SchemaVersion = FMath::Max(CurrentSave->SchemaVersion, 1);\n        CurrentSave->SteeringSensitivity = FMath::Clamp(CurrentSave->SteeringSensitivity, 0.25f, 2.0f);\n        CurrentSave->SteeringDeadZone = FMath::Clamp(CurrentSave->SteeringDeadZone, 0.0f, 0.4f);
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
    return SaveProgress();
}

bool UTNRPlatformSubsystem::BuyVehicle(const FString& VehicleId, int64 Price)
{
    if (!CurrentSave || VehicleId.IsEmpty() || VehicleId == TEXT("starter") || Price < 0) return false;
    if (CurrentSave->OwnedVehicleIds.Contains(VehicleId)) return false;
    if (CurrentSave->Coins < Price) return false;
    CurrentSave->Coins -= Price;
    CurrentSave->OwnedVehicleIds.Add(VehicleId);
    CurrentSave->SelectedVehicleId = VehicleId;
    bSaveDirty = true;
    return SaveProgress();
}

bool UTNRPlatformSubsystem::SelectVehicle(const FString& VehicleId)
{
    if (!CurrentSave || !CurrentSave->OwnedVehicleIds.Contains(VehicleId)) return false;
    CurrentSave->SelectedVehicleId = VehicleId;
    bSaveDirty = true;
    return SaveProgress();
}

void UTNRPlatformSubsystem::SetLastDistrict(const FString& DistrictId)
{
    if (!CurrentSave || DistrictId.IsEmpty() || CurrentSave->LastDistrictId == DistrictId) return;
    CurrentSave->LastDistrictId = DistrictId;
    bSaveDirty = true;
}

bool UTNRPlatformSubsystem::RemapAxisKey(FName AxisName, FKey NewKey, float Scale)
{
    if (AxisName.IsNone() || !NewKey.IsValid() || !FMath::IsFinite(Scale) || FMath::Abs(Scale) < KINDA_SMALL_NUMBER) return false;
    UInputSettings* Settings = UInputSettings::GetInputSettings();
    if (!Settings) return false;
    const TArray<FInputAxisKeyMapping> Existing = Settings->GetAxisMappings();
    for (const FInputAxisKeyMapping& Mapping : Existing)
        if (Mapping.AxisName == AxisName) Settings->RemoveAxisMapping(Mapping, false);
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
    const bool bMobile = FPlatformProperties::IsMobilePlatform();
    if (!bMobile) return;

    const float Thermal = FPlatformMisc::GetDeviceThermalState() == EDeviceThermalState::Unsupported
        ? FPlatformMisc::GetDeviceTemperatureLevel()
        : static_cast<float>(FPlatformMisc::GetDeviceThermalState());

    int32 TargetQuality = 2;
    if (Thermal >= 4.0f) TargetQuality = 0;
    else if (Thermal >= 3.0f) TargetQuality = 1;
    else if (Thermal >= 2.0f) TargetQuality = 2;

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
