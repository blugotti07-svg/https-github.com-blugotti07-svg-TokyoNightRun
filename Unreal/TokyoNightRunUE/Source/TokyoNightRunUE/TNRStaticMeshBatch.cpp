#include "TNRStaticMeshBatch.h"

#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/StaticMesh.h"

ATNRStaticMeshBatch::ATNRStaticMeshBatch()
{
    PrimaryActorTick.bCanEverTick = false;
    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("DistrictBatchRoot"));
    SetRootComponent(SceneRoot);
}

void ATNRStaticMeshBatch::AddMeshInstance(UStaticMesh* Mesh, const FTransform& WorldTransform)
{
    if (!IsValid(Mesh))
    {
        return;
    }

    UHierarchicalInstancedStaticMeshComponent* Component = nullptr;
    if (UHierarchicalInstancedStaticMeshComponent** Existing = ComponentsByMesh.Find(Mesh))
    {
        Component = *Existing;
    }
    else
    {
        Component = NewObject<UHierarchicalInstancedStaticMeshComponent>(
            this, NAME_None, RF_Transactional);
        if (!Component)
        {
            return;
        }

        Component->SetupAttachment(SceneRoot);
        Component->SetStaticMesh(Mesh);
        Component->SetMobility(EComponentMobility::Static);
        Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Component->SetGenerateOverlapEvents(false);
        Component->SetCanEverAffectNavigation(false);
        Component->SetCastShadow(true);
        AddInstanceComponent(Component);
        Component->RegisterComponent();

        InstanceComponents.Add(Component);
        ComponentsByMesh.Add(Mesh, Component);
    }

    Component->AddInstance(WorldTransform, true);
}

int32 ATNRStaticMeshBatch::GetTotalInstanceCount() const
{
    int32 Total = 0;
    for (const TObjectPtr<UHierarchicalInstancedStaticMeshComponent>& Component : InstanceComponents)
    {
        if (Component)
        {
            Total += Component->GetInstanceCount();
        }
    }
    return Total;
}
