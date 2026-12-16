#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRStaticMeshBatch.generated.h"

class UHierarchicalInstancedStaticMeshComponent;
class UStaticMesh;
class USceneComponent;

/**
 * Editor-authored static-prop batch for the native Tokyo district.
 * Repeated meshes share one HISM component per source mesh, reducing actor and
 * draw-call overhead. Instances are created during editor authoring, never ticked.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRStaticMeshBatch : public AActor
{
    GENERATED_BODY()

public:
    ATNRStaticMeshBatch();

    UFUNCTION(BlueprintCallable, Category="TNR|District")
    void AddMeshInstance(UStaticMesh* Mesh, const FTransform& WorldTransform);

    UFUNCTION(BlueprintCallable, Category="TNR|District")
    int32 GetTotalInstanceCount() const;

private:
    UPROPERTY(VisibleAnywhere, Transient, Category="TNR|District")
    TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY(Transient)
    TArray<TObjectPtr<UHierarchicalInstancedStaticMeshComponent>> InstanceComponents;

    TMap<UStaticMesh*, UHierarchicalInstancedStaticMeshComponent*> ComponentsByMesh;
};
