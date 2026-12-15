#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRArchitecturalDetail.generated.h"

class UProceduralMeshComponent;
class UMaterialInterface;

/**
 * Native, editor-placeable Japanese rooftop service housing.
 * Builds a chamfered, multi-tier octagonal silhouette into one static mesh
 * section; geometry is generated only during construction, not every frame.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRArchitecturalDetail : public AActor
{
    GENERATED_BODY()

public:
    ATNRArchitecturalDetail();

    virtual void OnConstruction(const FTransform& Transform) override;

protected:
    UPROPERTY(VisibleAnywhere, Category="Architecture")
    TObjectPtr<UProceduralMeshComponent> Mesh;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="40.0"))
    float BaseHalfExtent = 150.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="20.0"))
    float BodyHalfExtent = 118.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="10.0"))
    float CapHalfExtent = 82.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="1.0"))
    float BaseHeight = 24.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="1.0"))
    float BodyHeight = 176.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="1.0"))
    float CapHeight = 34.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Dimensions", meta=(ClampMin="1.0"))
    float Chamfer = 28.0f;

    UPROPERTY(EditAnywhere, Category="Architecture|Materials"))
    TObjectPtr<UMaterialInterface> SurfaceMaterial;

private:
    void RebuildMesh();
};
