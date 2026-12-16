#include "TNRArchitecturalDetail.h"

#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInterface.h"

namespace
{
    using FPoint2D = FVector2D;

    // Creates a convex regular polygon with two points at each chamfered corner.
    // Side count is bounded so editor-authored values cannot create pathological meshes.
    TArray<FPoint2D> MakeChamferedPolygon(float Radius, float ChamferSize, int32 RequestedSides, float AspectRatio, float RotationDegrees)
    {
        const int32 Sides = FMath::Clamp(RequestedSides, 6, 24);
        const float SafeRadius = FMath::Max(Radius, 10.0f);
        const float SafeAspect = FMath::Clamp(AspectRatio, 0.55f, 1.8f);
        const float Rotation = FMath::DegreesToRadians(RotationDegrees);
        const float CosRotation = FMath::Cos(Rotation);
        const float SinRotation = FMath::Sin(Rotation);
        TArray<FPoint2D> Corners;
        Corners.Reserve(Sides);

        for (int32 Index = 0; Index < Sides; ++Index)
        {
            const float Angle = (2.0f * PI * static_cast<float>(Index)) / static_cast<float>(Sides);
            const FPoint2D Ellipse(FMath::Cos(Angle) * SafeRadius * SafeAspect, FMath::Sin(Angle) * SafeRadius);
            Corners.Emplace(Ellipse.X * CosRotation - Ellipse.Y * SinRotation,
                Ellipse.X * SinRotation + Ellipse.Y * CosRotation);
        }

        TArray<FPoint2D> Outline;
        Outline.Reserve(Sides * 2);
        for (int32 Index = 0; Index < Sides; ++Index)
        {
            const FPoint2D& Previous = Corners[(Index + Sides - 1) % Sides];
            const FPoint2D& Current = Corners[Index];
            const FPoint2D& Next = Corners[(Index + 1) % Sides];
            const float EdgeLength = FVector2D::Distance(Current, Previous);
            const float ChamferFraction = FMath::Clamp(ChamferSize / FMath::Max(EdgeLength, 1.0f), 0.02f, 0.45f);

            Outline.Add(FMath::Lerp(Current, Previous, ChamferFraction));
            Outline.Add(FMath::Lerp(Current, Next, ChamferFraction));
        }
        return Outline;
    }

    void AppendPlanarUVs(const TArray<FVector>& Vertices, int32 FirstVertex, TArray<FVector2D>& UVs)
    {
        for (int32 Index = FirstVertex; Index < Vertices.Num(); ++Index)
        {
            const FVector& Vertex = Vertices[Index];
            UVs.Emplace(Vertex.X / 300.0f + 0.5f, Vertex.Y / 300.0f + 0.5f);
        }
    }

    void AppendExtrudedPolygon(
        const TArray<FPoint2D>& Outline,
        float BottomZ,
        float TopZ,
        TArray<FVector>& Vertices,
        TArray<int32>& Triangles,
        TArray<FVector2D>& UVs)
    {
        const int32 Count = Outline.Num();
        if (Count < 3 || TopZ <= BottomZ) return;

        const int32 Start = Vertices.Num();
        for (const FPoint2D& Point : Outline) Vertices.Emplace(Point.X, Point.Y, BottomZ);
        for (const FPoint2D& Point : Outline) Vertices.Emplace(Point.X, Point.Y, TopZ);

        const int32 BottomCenter = Vertices.Add(FVector(0.0f, 0.0f, BottomZ));
        const int32 TopCenter = Vertices.Add(FVector(0.0f, 0.0f, TopZ));

        for (int32 Index = 0; Index < Count; ++Index)
        {
            const int32 Next = (Index + 1) % Count;
            const int32 BottomA = Start + Index;
            const int32 BottomB = Start + Next;
            const int32 TopA = Start + Count + Index;
            const int32 TopB = Start + Count + Next;

            // Counter-clockwise outline: exterior side normals face outward.
            Triangles.Add(BottomA); Triangles.Add(BottomB); Triangles.Add(TopB);
            Triangles.Add(BottomA); Triangles.Add(TopB); Triangles.Add(TopA);
            Triangles.Add(BottomCenter); Triangles.Add(BottomB); Triangles.Add(BottomA);
            Triangles.Add(TopCenter); Triangles.Add(TopA); Triangles.Add(TopB);
        }

        AppendPlanarUVs(Vertices, Start, UVs);
    }

    void AppendExtrudedPolygonRing(
        const TArray<FPoint2D>& Outer,
        const TArray<FPoint2D>& Inner,
        float BottomZ,
        float TopZ,
        TArray<FVector>& Vertices,
        TArray<int32>& Triangles,
        TArray<FVector2D>& UVs)
    {
        const int32 Count = Outer.Num();
        if (Count < 3 || Inner.Num() != Count || TopZ <= BottomZ) return;

        const int32 Start = Vertices.Num();
        for (const FPoint2D& Point : Outer) Vertices.Emplace(Point.X, Point.Y, BottomZ);
        for (const FPoint2D& Point : Outer) Vertices.Emplace(Point.X, Point.Y, TopZ);
        for (const FPoint2D& Point : Inner) Vertices.Emplace(Point.X, Point.Y, BottomZ);
        for (const FPoint2D& Point : Inner) Vertices.Emplace(Point.X, Point.Y, TopZ);

        for (int32 Index = 0; Index < Count; ++Index)
        {
            const int32 Next = (Index + 1) % Count;
            const int32 OuterBottomA = Start + Index;
            const int32 OuterBottomB = Start + Next;
            const int32 OuterTopA = Start + Count + Index;
            const int32 OuterTopB = Start + Count + Next;
            const int32 InnerBottomA = Start + Count * 2 + Index;
            const int32 InnerBottomB = Start + Count * 2 + Next;
            const int32 InnerTopA = Start + Count * 3 + Index;
            const int32 InnerTopB = Start + Count * 3 + Next;

            // Outer wall faces away from the structure; inner wall faces into the aperture.
            Triangles.Add(OuterBottomA); Triangles.Add(OuterBottomB); Triangles.Add(OuterTopB);
            Triangles.Add(OuterBottomA); Triangles.Add(OuterTopB); Triangles.Add(OuterTopA);
            Triangles.Add(InnerBottomB); Triangles.Add(InnerBottomA); Triangles.Add(InnerTopA);
            Triangles.Add(InnerBottomB); Triangles.Add(InnerTopA); Triangles.Add(InnerTopB);

            // Bridge both contours while preserving the open center.
            Triangles.Add(OuterTopA); Triangles.Add(OuterTopB); Triangles.Add(InnerTopB);
            Triangles.Add(OuterTopA); Triangles.Add(InnerTopB); Triangles.Add(InnerTopA);
            Triangles.Add(OuterBottomB); Triangles.Add(OuterBottomA); Triangles.Add(InnerBottomA);
            Triangles.Add(OuterBottomB); Triangles.Add(InnerBottomA); Triangles.Add(InnerBottomB);
        }

        AppendPlanarUVs(Vertices, Start, UVs);
    }

    void BuildVertexNormals(
        const TArray<FVector>& Vertices,
        const TArray<int32>& Triangles,
        TArray<FVector>& Normals)
    {
        Normals.Init(FVector::ZeroVector, Vertices.Num());
        for (int32 Index = 0; Index + 2 < Triangles.Num(); Index += 3)
        {
            const int32 A = Triangles[Index];
            const int32 B = Triangles[Index + 1];
            const int32 C = Triangles[Index + 2];
            if (!Vertices.IsValidIndex(A) || !Vertices.IsValidIndex(B) || !Vertices.IsValidIndex(C)) continue;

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
    const float SafeChamfer = FMath::Clamp(Chamfer, 1.0f, SafeCap * 0.35f);
    const int32 SafeSides = FMath::Clamp(PolygonSides, 6, 24);

    AppendExtrudedPolygon(MakeChamferedPolygon(SafeBase, SafeChamfer, SafeSides, PolygonAspectRatio, PolygonRotationDegrees),
        0.0f, SafeBaseHeight, Vertices, Triangles, UVs);
    AppendExtrudedPolygon(MakeChamferedPolygon(SafeBody, SafeChamfer * 0.78f, SafeSides, PolygonAspectRatio, PolygonRotationDegrees),
        SafeBaseHeight, SafeBaseHeight + SafeBodyHeight, Vertices, Triangles, UVs);
    AppendExtrudedPolygon(MakeChamferedPolygon(SafeCap, SafeChamfer * 0.58f, SafeSides, PolygonAspectRatio, PolygonRotationDegrees),
        SafeBaseHeight + SafeBodyHeight,
        SafeBaseHeight + SafeBodyHeight + SafeCapHeight,
        Vertices, Triangles, UVs);

    // A raised hollow crown adds a real opening instead of a dark, flat decal.
    AppendExtrudedPolygonRing(
        MakeChamferedPolygon(SafeCap * 0.82f, SafeChamfer * 0.42f, SafeSides, PolygonAspectRatio, PolygonRotationDegrees),
        MakeChamferedPolygon(SafeCap * 0.58f, SafeChamfer * 0.30f, SafeSides, PolygonAspectRatio, PolygonRotationDegrees),
        SafeBaseHeight + SafeBodyHeight + SafeCapHeight - 6.0f,
        SafeBaseHeight + SafeBodyHeight + SafeCapHeight + 20.0f,
        Vertices, Triangles, UVs);

    TArray<FVector> Normals;
    BuildVertexNormals(Vertices, Triangles, Normals);

    Mesh->ClearAllMeshSections();
    Mesh->CreateMeshSection(0, Vertices, Triangles, Normals, UVs,
        TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    if (SurfaceMaterial) Mesh->SetMaterial(0, SurfaceMaterial);
}
