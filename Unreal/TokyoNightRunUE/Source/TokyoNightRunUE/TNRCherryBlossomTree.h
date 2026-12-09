#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "TNRCherryBlossomTree.generated.h"

class UInstancedStaticMeshComponent;
class USceneComponent;
class UStaticMesh;
class UStaticMeshComponent;

/**
 * Wind-driven sakura tree.
 *
 * Branches use inexpensive sinusoidal rotation; detached petals use a small
 * custom ballistic simulation in one instanced mesh component. This avoids
 * enabling rigid-body simulation on every branch or petal.
 */
UCLASS(BlueprintType)
class TOKYONIGHTRUNUE_API ATNRCherryBlossomTree : public AActor
{
    GENERATED_BODY()

public:
    ATNRCherryBlossomTree();

    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void OnConstruction(const FTransform& Transform) override;

protected:
    UPROPERTY(VisibleAnywhere, Category="Sakura")
    TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY(VisibleAnywhere, Category="Sakura")
    TObjectPtr<UStaticMeshComponent> Trunk;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<USceneComponent> BranchPivotA;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<USceneComponent> BranchPivotB;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<USceneComponent> BranchPivotC;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<USceneComponent> BranchPivotD;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<UStaticMeshComponent> BranchA;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<UStaticMeshComponent> BranchB;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<UStaticMeshComponent> BranchC;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Branches")
    TObjectPtr<UStaticMeshComponent> BranchD;

    UPROPERTY(VisibleAnywhere, Category="Sakura|Petals")
    TObjectPtr<UInstancedStaticMeshComponent> PetalInstances;

    UPROPERTY(EditAnywhere, Category="Sakura|Meshes")
    TObjectPtr<UStaticMesh> TrunkMesh;

    UPROPERTY(EditAnywhere, Category="Sakura|Meshes")
    TObjectPtr<UStaticMesh> BranchMesh;

    UPROPERTY(EditAnywhere, Category="Sakura|Meshes")
    TObjectPtr<UStaticMesh> PetalMesh;

    UPROPERTY(EditAnywhere, Category="Sakura|Wind", meta=(ClampMin="0.0", ClampMax="35.0"))
    float BranchSwayDegrees = 5.5f;

    UPROPERTY(EditAnywhere, Category="Sakura|Wind", meta=(ClampMin="0.0", ClampMax="4.0"))
    float WindStrength = 1.0f;

    UPROPERTY(EditAnywhere, Category="Sakura|Wind", meta=(ClampMin="0.05", ClampMax="5.0"))
    float GustFrequency = 0.42f;

    UPROPERTY(EditAnywhere, Category="Sakura|Petals", meta=(ClampMin="0", ClampMax="160"))
    int32 PetalCount = 48;

    UPROPERTY(EditAnywhere, Category="Sakura|Petals", meta=(ClampMin="0.0", ClampMax="2000.0"))
    float PetalGravity = 210.0f;

    UPROPERTY(EditAnywhere, Category="Sakura|Petals", meta=(ClampMin="0.0", ClampMax="1800.0"))
    float PetalWindDrift = 260.0f;

private:
    struct FPetalState
    {
        FVector Position = FVector::ZeroVector;
        FVector Velocity = FVector::ZeroVector;
        float Phase = 0.0f;
        float Spin = 0.0f;
    };

    TArray<FPetalState> Petals;
    float WindTime = 0.0f;

    void BuildPetals();
    void ResetPetal(int32 Index, bool bInitial);
    void UpdateBranchSway(float Gust);
    void UpdatePetals(float DeltaSeconds, float Gust);
};
