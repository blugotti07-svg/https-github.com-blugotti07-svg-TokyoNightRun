#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRProceduralBuilding.generated.h"

class UProceduralMeshComponent;
class UMaterialInterface;

/**
 * Construction-time polygonal mid-rise building generator.
 * Produces independent wall, glass and trim sections plus a single convex
 * collision hull. It deliberately has no runtime tick.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRProceduralBuilding : public AActor
{
    GENERATED_BODY()

public:
    ATNRProceduralBuilding();
    virtual void OnConstruction(const FTransform& Transform) override;

protected:
    UPROPERTY(VisibleAnywhere, Category="Building")
    TObjectPtr<UProceduralMeshComponent> BuildingMesh;

    UPROPERTY(EditAnywhere, Category="Building|Footprint", meta=(ClampMin="250.0"))
    float FootprintRadius = 650.0f;

    UPROPERTY(EditAnywhere, Category="Building|Footprint", meta=(ClampMin="6", ClampMax="24", UIMin="6", UIMax="24"))
    int32 FootprintSides = 10;

    UPROPERTY(EditAnywhere, Category="Building|Footprint", meta=(ClampMin="1.0"))
    float CornerChamfer = 55.0f;

    UPROPERTY(EditAnywhere, Category="Building|Footprint", meta=(ClampMin="0.55", ClampMax="1.8"))
    float FootprintAspectRatio = 1.0f;

    UPROPERTY(EditAnywhere, Category="Building|Footprint", meta=(ClampMin="-180.0", ClampMax="180.0"))
    float FootprintRotationDegrees = 0.0f;

    UPROPERTY(EditAnywhere, Category="Building|Structure", meta=(ClampMin="2", ClampMax="24"))
    int32 FloorCount = 7;

    UPROPERTY(EditAnywhere, Category="Building|Structure", meta=(ClampMin="180.0"))
    float FloorHeight = 320.0f;

    UPROPERTY(EditAnywhere, Category="Building|Facade", meta=(ClampMin="0.0", ClampMax="50.0"))
    float FacadeOffset = 5.0f;

    UPROPERTY(EditAnywhere, Category="Building|Facade", meta=(ClampMin="0.1", ClampMax="0.38"))
    float WindowWidthFraction = 0.22f;

    UPROPERTY(EditAnywhere, Category="Building|Facade", meta=(ClampMin="0.1", ClampMax="0.65"))
    float WindowHeightFraction = 0.48f;

    UPROPERTY(EditAnywhere, Category="Building|Facade", meta=(ClampMin="0.025", ClampMax="0.12"))
    float FacadeFinWidthFraction = 0.055f;

    UPROPERTY(EditAnywhere, Category="Building|Facade", meta=(ClampMin="8.0", ClampMax="50.0"))
    float FacadeFinDepth = 22.0f;

    UPROPERTY(EditAnywhere, Category="Building|Balconies", meta=(ClampMin="0", ClampMax="12"))
    int32 BalconyEveryFloors = 3;

    UPROPERTY(EditAnywhere, Category="Building|Balconies", meta=(ClampMin="0.0", ClampMax="220.0"))
    float BalconyDepth = 95.0f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="0.58", ClampMax="0.78"))
    float RoofTerraceScale = 0.68f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="24.0", ClampMax="72.0"))
    float RoofTerraceHeight = 42.0f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="0.035", ClampMax="0.08"))
    float RoofEquipmentRadiusScale = 0.055f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="24.0", ClampMax="64.0"))
    float RoofEquipmentHeight = 44.0f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="0.18", ClampMax="0.28"))
    float RoofCrownScale = 0.24f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="40.0", ClampMax="220.0"))
    float RoofCrownHeight = 110.0f;

    UPROPERTY(EditAnywhere, Category="Building|Roof", meta=(ClampMin="-180.0", ClampMax="180.0"))
    float RoofCrownRotationDegrees = 12.0f;

    UPROPERTY(EditAnywhere, Category="Building|Materials")
    TObjectPtr<UMaterialInterface> WallMaterial;

    UPROPERTY(EditAnywhere, Category="Building|Materials")
    TObjectPtr<UMaterialInterface> GlassMaterial;

    UPROPERTY(EditAnywhere, Category="Building|Materials")
    TObjectPtr<UMaterialInterface> TrimMaterial;

    UPROPERTY(EditAnywhere, Category="Building|Materials")
    TObjectPtr<UMaterialInterface> RoofMaterial;

private:
    void RebuildBuilding();
};
