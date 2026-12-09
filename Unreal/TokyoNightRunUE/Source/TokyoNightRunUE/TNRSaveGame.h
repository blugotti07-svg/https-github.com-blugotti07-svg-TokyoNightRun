#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "TNRSaveGame.generated.h"

UCLASS()
class TOKYONIGHTRUNUE_API UTNRSaveGame : public USaveGame
{
    GENERATED_BODY()

public:
    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    int32 SchemaVersion = 1;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    int64 SaveGeneration = 0;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    int64 Coins = 0;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    FString SelectedVehicleId = TEXT("starter");

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    TArray<FString> OwnedVehicleIds = { TEXT("starter") };

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Progress")
    FString LastDistrictId = TEXT("shibuya");

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Settings")
    int32 GraphicsQuality = 2;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Settings")
    bool bInvertSteering = false;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Settings")
    float SteeringSensitivity = 1.0f;

    UPROPERTY(SaveGame, BlueprintReadWrite, Category="Settings")
    float SteeringDeadZone = 0.04f;
};
