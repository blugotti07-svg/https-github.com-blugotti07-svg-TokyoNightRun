#include "TNRCherryBlossomTree.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"

ATNRCherryBlossomTree::ATNRCherryBlossomTree()
{
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.TickInterval = 0.0f;

    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);

    Trunk = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Trunk"));
    Trunk->SetupAttachment(SceneRoot);
    Trunk->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);

    const auto MakePivot = [this](const TCHAR* Name, const FVector& Location)
    {
        USceneComponent* Pivot = CreateDefaultSubobject<USceneComponent>(Name);
        Pivot->SetupAttachment(SceneRoot);
        Pivot->SetRelativeLocation(Location);
        return Pivot;
    };

    BranchPivotA = MakePivot(TEXT("BranchPivotA"), FVector(0, 0, 330));
    BranchPivotB = MakePivot(TEXT("BranchPivotB"), FVector(0, 0, 410));
    BranchPivotC = MakePivot(TEXT("BranchPivotC"), FVector(0, 0, 470));
    BranchPivotD = MakePivot(TEXT("BranchPivotD"), FVector(0, 0, 385));

    const auto MakeBranch = [](USceneComponent* Parent, const TCHAR* Name, const FRotator& Rotation)
    {
        UStaticMeshComponent* Branch = CreateDefaultSubobject<UStaticMeshComponent>(Name);
        Branch->SetupAttachment(Parent);
        Branch->SetRelativeRotation(Rotation);
        Branch->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        return Branch;
    };

    BranchA = MakeBranch(BranchPivotA, TEXT("BranchA"), FRotator(0, 0, -18));
    BranchB = MakeBranch(BranchPivotB, TEXT("BranchB"), FRotator(0, 0, 165));
    BranchC = MakeBranch(BranchPivotC, TEXT("BranchC"), FRotator(0, 0, 55));
    BranchD = MakeBranch(BranchPivotD, TEXT("BranchD"), FRotator(0, 0, -105));

    PetalInstances = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("PetalInstances"));
    PetalInstances->SetupAttachment(SceneRoot);
    PetalInstances->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    PetalInstances->SetCastShadow(false);
    PetalInstances->SetCullDistances(0, 9000);
}

void ATNRCherryBlossomTree::OnConstruction(const FTransform& Transform)
{
    Super::OnConstruction(Transform);

    if (TrunkMesh) Trunk->SetStaticMesh(TrunkMesh);
    if (BranchMesh)
    {
        BranchA->SetStaticMesh(BranchMesh);
        BranchB->SetStaticMesh(BranchMesh);
        BranchC->SetStaticMesh(BranchMesh);
        BranchD->SetStaticMesh(BranchMesh);
    }
    if (PetalMesh) PetalInstances->SetStaticMesh(PetalMesh);
}

void ATNRCherryBlossomTree::BeginPlay()
{
    Super::BeginPlay();
    BuildPetals();
}

void ATNRCherryBlossomTree::BuildPetals()
{
    PetalInstances->ClearInstances();
    Petals.SetNum(PetalCount);
    for (int32 Index = 0; Index < PetalCount; ++Index)
    {
        ResetPetal(Index, true);
        const FPetalState& Petal = Petals[Index];
        const FRotator Rotation(0.0f, Petal.Phase * 360.0f, Petal.Spin * 30.0f);
        const FVector Scale(0.7f + FMath::Frac(Petal.Phase * 7.13f) * 0.55f);
        PetalInstances->AddInstance(FTransform(Rotation, Petal.Position, Scale));
    }
}

void ATNRCherryBlossomTree::ResetPetal(int32 Index, bool bInitial)
{
    FPetalState& Petal = Petals[Index];
    const float Angle = FMath::FRandRange(0.0f, 2.0f * PI);
    const float Radius = FMath::FRandRange(80.0f, 330.0f);
    Petal.Position = FVector(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius,
                             FMath::FRandRange(300.0f, 650.0f));
    Petal.Velocity = FVector(FMath::FRandRange(-35.0f, 35.0f),
                             FMath::FRandRange(-35.0f, 35.0f),
                             bInitial ? FMath::FRandRange(-18.0f, 5.0f) : FMath::FRandRange(-35.0f, -5.0f));
    Petal.Phase = FMath::FRand();
    Petal.Spin = FMath::FRandRange(-1.0f, 1.0f);
}

void ATNRCherryBlossomTree::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    WindTime += DeltaSeconds;
    const float GustWave = 0.5f + 0.5f * FMath::Sin(WindTime * GustFrequency * 2.0f * PI);
    const float Gust = WindStrength * (0.58f + 0.42f * GustWave);
    UpdateBranchSway(Gust);
    UpdatePetals(DeltaSeconds, Gust);
}

void ATNRCherryBlossomTree::UpdateBranchSway(float Gust)
{
    const float SlowWind = FMath::Sin(WindTime * 1.15f) * BranchSwayDegrees * Gust;
    const float FastWind = FMath::Sin(WindTime * 1.83f + 0.7f) * BranchSwayDegrees * 0.24f * Gust;
    BranchPivotA->SetRelativeRotation(FRotator(0, 0, SlowWind));
    BranchPivotB->SetRelativeRotation(FRotator(0, 0, -SlowWind * 0.78f + FastWind));
    BranchPivotC->SetRelativeRotation(FRotator(0, 0, SlowWind * 0.56f - FastWind));
    BranchPivotD->SetRelativeRotation(FRotator(0, 0, -SlowWind * 0.62f));
}

void ATNRCherryBlossomTree::UpdatePetals(float DeltaSeconds, float Gust)
{
    if (!PetalMesh || Petals.IsEmpty()) return;

    const float Dt = FMath::Min(DeltaSeconds, 0.05f);
    for (int32 Index = 0; Index < Petals.Num(); ++Index)
    {
        FPetalState& Petal = Petals[Index];
        const float Flutter = FMath::Sin(WindTime * 5.0f + Petal.Phase * 31.0f);
        Petal.Velocity.X += (PetalWindDrift * Gust * 0.32f + Flutter * 28.0f) * Dt;
        Petal.Velocity.Y += (Flutter * 22.0f) * Dt;
        Petal.Velocity.Z -= PetalGravity * Dt;
        Petal.Velocity *= FMath::Exp(-0.12f * Dt);
        Petal.Position += Petal.Velocity * Dt;

        if (Petal.Position.Z < 8.0f || Petal.Position.Size2D() > 1200.0f)
        {
            ResetPetal(Index, false);
        }

        const FRotator Rotation(Petal.Velocity.Y * 0.025f,
                                Petal.Phase * 360.0f + WindTime * 70.0f,
                                Petal.Velocity.X * 0.035f + Petal.Spin * 20.0f);
        const FTransform InstanceTransform(Rotation, Petal.Position,
                                           FVector(0.7f + FMath::Frac(Petal.Phase * 7.13f) * 0.55f));
        PetalInstances->UpdateInstanceTransform(Index, InstanceTransform, false, false, true);
    }
}
