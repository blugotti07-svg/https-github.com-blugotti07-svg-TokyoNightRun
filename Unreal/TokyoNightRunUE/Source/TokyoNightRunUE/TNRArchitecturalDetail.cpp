#include "TNRArchitecturalDetail.h"

#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInterface.h"

namespace
{
    using FPoint2D = FVector2D;

    TArray<FPoint2D> MakeChamferedOctagon(float HalfExtent, float ChamferSize)
    {
        const float C = FMath::Clamp(ChamferSize, 1.0f, HalfExtent * 0.8f);
        return {
            FPoint2D(-HalfExtent + C, -HalfExtent),
            FPoint2D( HalfExtent - C, -HalfExtent),
            FPoint2D( HalfExtent, -HalfExtent + C),
            FPoint2D( HalfExtent,  HalfExtent - C),
            FPoint2D( HalfExtent - C,  HalfExtent),
            FPoint2D(-HalfExtent + C,  HalfExtent),
            FPoint2D(-HalfExtent,  HalfExtent - C),
            FPoint2D(-HalfExtent, -HalfExtent + C)
        };
    }

    void AppendExtrudedOctagon(
        const TArray<FPoint2D>& Outline,
        float BottomZ,
        float TopZ,
        TArray<FVector>& Vertices,
        TArray<int32>& Triangles,
        TArray<FVector2D>& UVs)
    {
        if (Outline.Num() != 8 || TopZ <= BottomZ) return;

        const int32 Start = Vertices.Num();
        for (const FPoint2D& P : Outline) Vertices.Emplace(P.X, P.Y, BottomZ);
        for (const FPoint2D& P : Outline) Vertices.Emplace(P.X, P.Y, TopZ);

        const int32 BottomCenter = Vertices.Add(FVector(0.0f, 0.0f, BottomZ));
        const int32 TopCenter = Vertices.Add(FVector(0.0f, 0.0f, TopZ));

        for (int32 I = 0; I < 8; ++I)
        {
            const int32 Next = (I + 1) % 8;
            const int32 B0 = Start + I;
            const int32 B1 = Start + Next;
            const int32 T0 = Start + 8 + I;
            const int32 T1 = Start + 8 + Next;

            // Counter-clockwise outline gives outward-facing side normals.
            Triangles.Add(B0); Triangles.Add(B1); Triangles.Add(T1);
            Triangles.Add(B0); Triangles.Add(T1); Triangles.Add(T0);
            Triangles.Add(BottomCenter); Triangles.Add(B1); Triangles.Add(B0);
            Triangles.Add(TopCenter); Triangles.Add(T0); Triangles.Add(T1);
        }

        while (UVs.Num() < Vertices.Num())
        {
            const FVector& V = Vertices[UVs.Num()];
            UVs.Emplace(V.X / 300.0f + 0.5f, V.Y / 300.0f + 0.5f);
        }
    }

    void BuildVertexNormals(
        const TArray<FVector>& Vertices,
        const TArray<int32>& Triangles,
        TArray<FVector>& Normals)
    {
        Normals.Init(FVector::ZeroVector, Vertices.Num());
        for (int32 I = 0; I + 2 < Triangles.Num(); I += 3)
        {
            const int32 A = Triangles[I];
            const int32 B = Triangles[I + 1];
            const int32 C = Triangles[I + 2];
            const FVector FaceNormal = FVector::CrossProduct(
                Vertices[B] - Vertices[A], Vertices[C] - Vertices[A]).GetSafeNormal();
            Normals[A] += FaceNormal;
            Normals[B] += FaceNormal;
            Normals[C] += FaceNormal;
        }
        for (FVector& Normal : Normals) Normal.Normalize();
    }
}

ATNRArchitecturalDetail::ATNRArchitecturalDetail()
{
    PrimaryActorTick.bCanEverTick = false;
    Mesh = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("ArchitecturalDetailMesh"));
    SetRootComponent(Mesh);
    Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Mesh->SetCastShadow(true);
}

void ATNRArchitecturalDetail::OnConstruction(const FTransform& Transform)
{
    Super::OnConstruction(Transform);
    RebuildMesh();
}

void ATNRArchitecturalDetail::RebuildMesh()
{
    if (!Mesh) return;

    TArray<FVector> Vertices;
    TArray<int32> Triangles;
    TArray<FVector2D> UVs;

    const float SafeBase = FMath::Max(BaseHalfExtent, 40.0f);
    const float SafeBody = FMath::Clamp(BodyHalfExtent, 20.0f, SafeBase - 4.0f);
    const float SafeCap = FMath::Clamp(CapHalfExtent, 10.0f, SafeBody - 4.0f);
    const float SafeBaseHeight = FMath::Max(BaseHeight, 1.0f);
    const float SafeBodyHeight = FMath::Max(BodyHeight, 1.0f);
    const float SafeCapHeight = FMath::Max(CapHeight, 1.0f);

    AppendExtrudedOctagon(MakeChamferedOctagon(SafeBase, Chamfer),
        0.0f, SafeBaseHeight, Vertices, Triangles, UVs);
    AppendExtrudedOctagon(MakeChamferedOctagon(SafeBody, Chamfer * 0.78f),
        SafeBaseHeight, SafeBaseHeight + SafeBodyHeight, Vertices, Triangles, UVs);
    AppendExtrudedOctagon(MakeChamferedOctagon(SafeCap, Chamfer * 0.58f),
        SafeBaseHeight + SafeBodyHeight,
        SafeBaseHeight + SafeBodyHeight + SafeCapHeight,
        Vertices, Triangles, UVs);

    TArray<FVector> Normals;
    BuildVertexNormals(Vertices, Triangles, Normals);

    Mesh->ClearAllMeshSections();
    Mesh->CreateMeshSection(0, Vertices, Triangles, Normals, UVs,
        TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    if (SurfaceMaterial) Mesh->SetMaterial(0, SurfaceMaterial);
}
