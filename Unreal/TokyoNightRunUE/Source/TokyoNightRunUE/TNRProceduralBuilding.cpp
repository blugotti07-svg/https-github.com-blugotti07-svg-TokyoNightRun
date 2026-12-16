#include "TNRProceduralBuilding.h"

#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInterface.h"

namespace
{
    struct FBuildingSection
    {
        TArray<FVector> Vertices;
        TArray<int32> Triangles;
        TArray<FVector> Normals;
        TArray<FVector2D> UVs;
    };

    TArray<FVector2D> MakeBuildingFootprint(float Radius, float Chamfer, int32 RequestedSides, float AspectRatio, float RotationDegrees)
    {
        const int32 Sides = FMath::Clamp(RequestedSides, 6, 24);
        const float SafeRadius = FMath::Max(Radius, 250.0f);
        const float SafeAspect = FMath::Clamp(AspectRatio, 0.55f, 1.8f);
        const float Rotation = FMath::DegreesToRadians(RotationDegrees);
        const float CosRotation = FMath::Cos(Rotation);
        const float SinRotation = FMath::Sin(Rotation);
        TArray<FVector2D> Corners;
        Corners.Reserve(Sides);

        for (int32 Index = 0; Index < Sides; ++Index)
        {
            const float Angle = (2.0f * PI * Index) / Sides;
            const FVector2D Ellipse(FMath::Cos(Angle) * SafeRadius * SafeAspect, FMath::Sin(Angle) * SafeRadius);
            Corners.Emplace(Ellipse.X * CosRotation - Ellipse.Y * SinRotation,
                Ellipse.X * SinRotation + Ellipse.Y * CosRotation);
        }

        TArray<FVector2D> Outline;
        Outline.Reserve(Sides * 2);
        for (int32 Index = 0; Index < Sides; ++Index)
        {
            const FVector2D& Previous = Corners[(Index + Sides - 1) % Sides];
            const FVector2D& Current = Corners[Index];
            const FVector2D& Next = Corners[(Index + 1) % Sides];
            const float EdgeLength = FVector2D::Distance(Current, Previous);
            const float Alpha = FMath::Clamp(Chamfer / FMath::Max(EdgeLength, 1.0f), 0.02f, 0.4f);
            Outline.Add(FMath::Lerp(Current, Previous, Alpha));
            Outline.Add(FMath::Lerp(Current, Next, Alpha));
        }
        return Outline;
    }

    void AddQuad(FBuildingSection& Section, const FVector& A, const FVector& B,
        const FVector& C, const FVector& D, float URepeat, float VRepeat)
    {
        const FVector Normal = FVector::CrossProduct(B - A, C - A).GetSafeNormal();
        if (Normal.IsNearlyZero()) return;

        const int32 Start = Section.Vertices.Num();
        Section.Vertices.Add(A); Section.Vertices.Add(B); Section.Vertices.Add(C); Section.Vertices.Add(D);
        Section.Normals.Add(Normal); Section.Normals.Add(Normal); Section.Normals.Add(Normal); Section.Normals.Add(Normal);
        Section.UVs.Add(FVector2D(0.0f, 0.0f));
        Section.UVs.Add(FVector2D(URepeat, 0.0f));
        Section.UVs.Add(FVector2D(URepeat, VRepeat));
        Section.UVs.Add(FVector2D(0.0f, VRepeat));
        Section.Triangles.Add(Start); Section.Triangles.Add(Start + 1); Section.Triangles.Add(Start + 2);
        Section.Triangles.Add(Start); Section.Triangles.Add(Start + 2); Section.Triangles.Add(Start + 3);
    }

    FVector PointOnEdge(const FVector2D& A, const FVector2D& B, float T, float Offset)
    {
        const FVector2D Edge = B - A;
        const FVector2D Outward(Edge.Y, -Edge.X);
        return FVector(FMath::Lerp(A, B, T) + Outward.GetSafeNormal() * Offset, 0.0f);
    }

    void AddPolygonCap(FBuildingSection& Section, const TArray<FVector2D>& Outline, float Z)
    {
        if (Outline.Num() < 3) return;
        FVector2D Center = FVector2D::ZeroVector;
        for (const FVector2D& Point : Outline) Center += Point;
        Center /= static_cast<float>(Outline.Num());

        const int32 CenterIndex = Section.Vertices.Num();
        Section.Vertices.Emplace(Center.X, Center.Y, Z);
        Section.Normals.Add(FVector::UpVector);
        Section.UVs.Add(FVector2D(Center.X / 300.0f, Center.Y / 300.0f));

        const int32 RimStart = Section.Vertices.Num();
        for (const FVector2D& Point : Outline)
        {
            Section.Vertices.Emplace(Point.X, Point.Y, Z);
            Section.Normals.Add(FVector::UpVector);
            Section.UVs.Add(FVector2D(Point.X / 300.0f, Point.Y / 300.0f));
        }

        // Counter-clockwise outline produces upward-facing roof triangles.
        for (int32 Index = 0; Index < Outline.Num(); ++Index)
        {
            Section.Triangles.Add(CenterIndex);
            Section.Triangles.Add(RimStart + Index);
            Section.Triangles.Add(RimStart + ((Index + 1) % Outline.Num()));
        }
    }

    TArray<FVector2D> MakePolygonTier(const TArray<FVector2D>& BaseOutline, float Scale, float RotationDegrees)
    {
        TArray<FVector2D> Tier;
        Tier.Reserve(BaseOutline.Num());
        const float SafeScale = FMath::Clamp(Scale, 0.18f, 0.78f);
        const float Rotation = FMath::DegreesToRadians(RotationDegrees);
        const float CosRotation = FMath::Cos(Rotation);
        const float SinRotation = FMath::Sin(Rotation);
        for (const FVector2D& Point : BaseOutline)
        {
            const FVector2D Scaled = Point * SafeScale;
            Tier.Emplace(Scaled.X * CosRotation - Scaled.Y * SinRotation,
                Scaled.X * SinRotation + Scaled.Y * CosRotation);
        }
        return Tier;
    }

    TArray<FVector2D> MakeRegularPolygonAt(const FVector2D& Center, float Radius,
        int32 RequestedSides, float RotationDegrees)
    {
        const int32 Sides = FMath::Clamp(RequestedSides, 6, 12);
        const float SafeRadius = FMath::Max(Radius, 1.0f);
        const float Rotation = FMath::DegreesToRadians(RotationDegrees);
        TArray<FVector2D> Outline;
        Outline.Reserve(Sides);
        for (int32 Index = 0; Index < Sides; ++Index)
        {
            const float Angle = Rotation + (2.0f * PI * Index) / Sides;
            Outline.Emplace(Center.X + FMath::Cos(Angle) * SafeRadius,
                Center.Y + FMath::Sin(Angle) * SafeRadius);
        }
        return Outline;
    }

    void AddPolygonWalls(FBuildingSection& Section, const TArray<FVector2D>& Outline,
        float BottomZ, float TopZ, bool bReverseWinding = false)
    {
        if (Outline.Num() < 3 || TopZ <= BottomZ) return;
        for (int32 Index = 0; Index < Outline.Num(); ++Index)
        {
            const FVector2D& A = Outline[Index];
            const FVector2D& B = Outline[(Index + 1) % Outline.Num()];
            const FVector BottomA(A.X, A.Y, BottomZ);
            const FVector BottomB(B.X, B.Y, BottomZ);
            const FVector TopB(B.X, B.Y, TopZ);
            const FVector TopA(A.X, A.Y, TopZ);
            const float URepeat = FVector2D::Distance(A, B) / 300.0f;
            const float VRepeat = (TopZ - BottomZ) / 300.0f;
            if (bReverseWinding)
            {
                AddQuad(Section, BottomB, BottomA, TopA, TopB, URepeat, VRepeat);
            }
            else
            {
                AddQuad(Section, BottomA, BottomB, TopB, TopA, URepeat, VRepeat);
            }
        }
    }

    void AddPolygonRing(FBuildingSection& Section, const TArray<FVector2D>& Outer,
        const TArray<FVector2D>& Inner, float Z)
    {
        if (Outer.Num() < 3 || Outer.Num() != Inner.Num()) return;
        for (int32 Index = 0; Index < Outer.Num(); ++Index)
        {
            const FVector2D& OuterA = Outer[Index];
            const FVector2D& OuterB = Outer[(Index + 1) % Outer.Num()];
            const FVector2D& InnerB = Inner[(Index + 1) % Inner.Num()];
            const FVector2D& InnerA = Inner[Index];
            AddQuad(Section, FVector(OuterA.X, OuterA.Y, Z), FVector(OuterB.X, OuterB.Y, Z),
                FVector(InnerB.X, InnerB.Y, Z), FVector(InnerA.X, InnerA.Y, Z),
                FVector2D::Distance(OuterA, OuterB) / 300.0f, 1.0f);
        }
    }

    void AddWallRect(FBuildingSection& Walls, const FVector2D& A, const FVector2D& B,
        float T0, float T1, float BottomZ, float TopZ)
    {
        if (T1 - T0 <= KINDA_SMALL_NUMBER || TopZ - BottomZ <= KINDA_SMALL_NUMBER) return;
        const FVector BL = PointOnEdge(A, B, T0, 0.0f) + FVector(0,0,BottomZ);
        const FVector BR = PointOnEdge(A, B, T1, 0.0f) + FVector(0,0,BottomZ);
        const FVector TR = PointOnEdge(A, B, T1, 0.0f) + FVector(0,0,TopZ);
        const FVector TL = PointOnEdge(A, B, T0, 0.0f) + FVector(0,0,TopZ);
        const float Width = FVector::Distance(BL, BR);
        AddQuad(Walls, BL, BR, TR, TL, Width / 300.0f, (TopZ - BottomZ) / 300.0f);
    }

    void AddWindow(FBuildingSection& Glass, FBuildingSection& Trim,
        const FVector2D& A, const FVector2D& B, float CenterT,
        float BottomZ, float WidthFraction, float Height, float Offset)
    {
        const float HalfWidth = WidthFraction * 0.5f;
        const float LeftT = CenterT - HalfWidth;
        const float RightT = CenterT + HalfWidth;
        const float Frame = FMath::Max(4.0f, Height * 0.035f);
        const float FrameOffset = FMath::Max(Offset, 0.0f) + 1.5f;
        const float GlassInset = -8.0f;

        const FVector BLZ = PointOnEdge(A, B, LeftT, FrameOffset) + FVector(0,0,BottomZ);
        const FVector BRZ = PointOnEdge(A, B, RightT, FrameOffset) + FVector(0,0,BottomZ);
        const FVector TLZ = PointOnEdge(A, B, LeftT, FrameOffset) + FVector(0,0,BottomZ + Height);
        const FVector TRZ = PointOnEdge(A, B, RightT, FrameOffset) + FVector(0,0,BottomZ + Height);
        const FVector InsetBL = PointOnEdge(A, B, LeftT + 0.012f, GlassInset) + FVector(0,0,BottomZ + Frame);
        const FVector InsetBR = PointOnEdge(A, B, RightT - 0.012f, GlassInset) + FVector(0,0,BottomZ + Frame);
        const FVector InsetTL = PointOnEdge(A, B, LeftT + 0.012f, GlassInset) + FVector(0,0,BottomZ + Height - Frame);
        const FVector InsetTR = PointOnEdge(A, B, RightT - 0.012f, GlassInset) + FVector(0,0,BottomZ + Height - Frame);

        AddQuad(Glass, InsetBL, InsetBR, InsetTR, InsetTL, 1.0f, 1.0f);
        AddQuad(Trim, BLZ, BRZ, InsetBR, InsetBL, 1.0f, 0.08f);
        AddQuad(Trim, InsetTL, InsetTR, TRZ, TLZ, 1.0f, 0.08f);
        AddQuad(Trim, BLZ, InsetBL, InsetTL, TLZ, 0.08f, 1.0f);
        AddQuad(Trim, InsetBR, BRZ, TRZ, InsetTR, 0.08f, 1.0f);

        // Real glazing divisions: one vertical mullion and a split transom.
        // All bars sit on the same forward frame plane, ahead of the inset glass.
        const float MullionHalfWidth = FMath::Clamp(WidthFraction * 0.035f, 0.004f, 0.012f);
        const float MullionLeft = CenterT - MullionHalfWidth;
        const float MullionRight = CenterT + MullionHalfWidth;
        const float GlassBottom = BottomZ + Frame;
        const float GlassTop = BottomZ + Height - Frame;
        const FVector MullionBL = PointOnEdge(A, B, MullionLeft, FrameOffset) + FVector(0,0,GlassBottom);
        const FVector MullionBR = PointOnEdge(A, B, MullionRight, FrameOffset) + FVector(0,0,GlassBottom);
        const FVector MullionTR = PointOnEdge(A, B, MullionRight, FrameOffset) + FVector(0,0,GlassTop);
        const FVector MullionTL = PointOnEdge(A, B, MullionLeft, FrameOffset) + FVector(0,0,GlassTop);
        AddQuad(Trim, MullionBL, MullionBR, MullionTR, MullionTL, 1.0f, 1.0f);

        const float TransomHalfHeight = FMath::Max(3.0f, Height * 0.018f);
        const float TransomCenterZ = BottomZ + Height * 0.58f;
        const float TransomBottom = TransomCenterZ - TransomHalfHeight;
        const float TransomTop = TransomCenterZ + TransomHalfHeight;
        const FVector TransomLeftBL = PointOnEdge(A, B, LeftT + 0.012f, FrameOffset) + FVector(0,0,TransomBottom);
        const FVector TransomLeftBR = PointOnEdge(A, B, MullionLeft, FrameOffset) + FVector(0,0,TransomBottom);
        const FVector TransomLeftTR = PointOnEdge(A, B, MullionLeft, FrameOffset) + FVector(0,0,TransomTop);
        const FVector TransomLeftTL = PointOnEdge(A, B, LeftT + 0.012f, FrameOffset) + FVector(0,0,TransomTop);
        AddQuad(Trim, TransomLeftBL, TransomLeftBR, TransomLeftTR, TransomLeftTL, 1.0f, 0.08f);

        const FVector TransomRightBL = PointOnEdge(A, B, MullionRight, FrameOffset) + FVector(0,0,TransomBottom);
        const FVector TransomRightBR = PointOnEdge(A, B, RightT - 0.012f, FrameOffset) + FVector(0,0,TransomBottom);
        const FVector TransomRightTR = PointOnEdge(A, B, RightT - 0.012f, FrameOffset) + FVector(0,0,TransomTop);
        const FVector TransomRightTL = PointOnEdge(A, B, MullionRight, FrameOffset) + FVector(0,0,TransomTop);
        AddQuad(Trim, TransomRightBL, TransomRightBR, TransomRightTR, TransomRightTL, 1.0f, 0.08f);
    }

    void AddFacadeFin(FBuildingSection& Trim, const FVector2D& A, const FVector2D& B,
        float CenterT, float WidthFraction, float BottomZ, float TopZ, float Depth)
    {
        if (TopZ <= BottomZ || Depth <= 1.0f) return;
        const float HalfWidth = FMath::Clamp(WidthFraction, 0.025f, 0.12f) * 0.5f;
        const float LeftT = FMath::Clamp(CenterT - HalfWidth, 0.02f, 0.98f);
        const float RightT = FMath::Clamp(CenterT + HalfWidth, 0.02f, 0.98f);
        if (RightT - LeftT <= KINDA_SMALL_NUMBER) return;

        // A shallow projecting pier between paired windows adds real facade depth
        // without covering either opening or requiring a separate actor.
        const FVector InnerL = PointOnEdge(A, B, LeftT, 0.0f) + FVector(0,0,BottomZ);
        const FVector InnerR = PointOnEdge(A, B, RightT, 0.0f) + FVector(0,0,BottomZ);
        const FVector OuterL = PointOnEdge(A, B, LeftT, Depth) + FVector(0,0,BottomZ);
        const FVector OuterR = PointOnEdge(A, B, RightT, Depth) + FVector(0,0,BottomZ);
        const FVector InnerLT = InnerL + FVector(0,0,TopZ - BottomZ);
        const FVector InnerRT = InnerR + FVector(0,0,TopZ - BottomZ);
        const FVector OuterLT = OuterL + FVector(0,0,TopZ - BottomZ);
        const FVector OuterRT = OuterR + FVector(0,0,TopZ - BottomZ);

        AddQuad(Trim, OuterL, OuterR, OuterRT, OuterLT, 1.0f, (TopZ - BottomZ) / 300.0f);
        AddQuad(Trim, InnerL, OuterL, OuterLT, InnerLT, 0.12f, (TopZ - BottomZ) / 300.0f);
        AddQuad(Trim, OuterR, InnerR, InnerRT, OuterRT, 0.12f, (TopZ - BottomZ) / 300.0f);
        AddQuad(Trim, InnerLT, OuterLT, OuterRT, InnerRT, 1.0f, 0.12f);
    }

    void AddBalconyPrism(FBuildingSection& Trim, const FVector2D& A, const FVector2D& B,
        float T0, float T1, float FrontOffset, float BackOffset, float BottomZ, float TopZ, bool bCloseTopAndBottom)
    {
        if (T1 - T0 <= KINDA_SMALL_NUMBER || TopZ - BottomZ <= KINDA_SMALL_NUMBER) return;
        const FVector FL = PointOnEdge(A, B, T0, FrontOffset);
        const FVector FR = PointOnEdge(A, B, T1, FrontOffset);
        const FVector BR = PointOnEdge(A, B, T1, BackOffset);
        const FVector BL = PointOnEdge(A, B, T0, BackOffset);
        const FVector FTL = FL + FVector(0,0,TopZ);
        const FVector FTR = FR + FVector(0,0,TopZ);
        const FVector BTR = BR + FVector(0,0,TopZ);
        const FVector BTL = BL + FVector(0,0,TopZ);
        const FVector FBL = FL + FVector(0,0,BottomZ);
        const FVector FBR = FR + FVector(0,0,BottomZ);
        const FVector BBR = BR + FVector(0,0,BottomZ);
        const FVector BBL = BL + FVector(0,0,BottomZ);

        AddQuad(Trim, FBL, FBR, FTR, FTL, 1.0f, (TopZ-BottomZ)/300.0f);
        AddQuad(Trim, BBR, BBL, BTL, BTR, 1.0f, (TopZ-BottomZ)/300.0f);
        AddQuad(Trim, BBL, FBL, FTL, BTL, 0.12f, (TopZ-BottomZ)/300.0f);
        AddQuad(Trim, FBR, BBR, BTR, FTR, 0.12f, (TopZ-BottomZ)/300.0f);
        if (bCloseTopAndBottom)
        {
            AddQuad(Trim, FTL, FTR, BTR, BTL, 1.0f, 0.12f);
            AddQuad(Trim, FBL, BBL, BBR, FBR, 1.0f, 0.12f);
        }
    }

    void AddBalcony(FBuildingSection& Trim, const FVector2D& A, const FVector2D& B,
        float CenterT, float Z, float WidthFraction, float Depth)
    {
        if (Depth <= 1.0f) return;
        const float LeftT = CenterT - WidthFraction * 0.5f;
        const float RightT = CenterT + WidthFraction * 0.5f;
        const FVector InnerL = PointOnEdge(A, B, LeftT, 0.0f) + FVector(0,0,Z);
        const FVector InnerR = PointOnEdge(A, B, RightT, 0.0f) + FVector(0,0,Z);
        const FVector OuterL = PointOnEdge(A, B, LeftT, Depth) + FVector(0,0,Z);
        const FVector OuterR = PointOnEdge(A, B, RightT, Depth) + FVector(0,0,Z);
        AddQuad(Trim, InnerL, OuterL, OuterR, InnerR, 1.0f, 1.0f);

        // Replace the old solid front panel with a real open balustrade:
        // continuous top/bottom rails plus seven individually bounded posts.
        const float RailHeight = 92.0f;
        const float RailDepth = 14.0f;
        const float FrontOffset = Depth;
        const float BackOffset = FMath::Max(0.0f, Depth - RailDepth);
        AddBalconyPrism(Trim, A, B, LeftT, RightT, FrontOffset, BackOffset,
            Z + 80.0f, Z + RailHeight, true);
        AddBalconyPrism(Trim, A, B, LeftT, RightT, FrontOffset, BackOffset,
            Z + 12.0f, Z + 20.0f, true);

        constexpr int32 BalusterCount = 7;
        const float BalusterHalfWidth = FMath::Min(0.006f, (RightT - LeftT) * 0.04f);
        for (int32 Index = 0; Index < BalusterCount; ++Index)
        {
            const float Alpha = static_cast<float>(Index) / static_cast<float>(BalusterCount - 1);
            const float Center = FMath::Lerp(LeftT + BalusterHalfWidth, RightT - BalusterHalfWidth, Alpha);
            AddBalconyPrism(Trim, A, B, Center - BalusterHalfWidth, Center + BalusterHalfWidth,
                FrontOffset, BackOffset, Z + 20.0f, Z + 80.0f, false);
        }

        // Side returns remain solid only along the short balcony depth edges.
        const FVector SideRailL = InnerL + FVector(0,0,RailHeight);
        const FVector SideRailR = InnerR + FVector(0,0,RailHeight);
        const FVector OuterTopL = OuterL + FVector(0,0,RailHeight);
        const FVector OuterTopR = OuterR + FVector(0,0,RailHeight);
        AddQuad(Trim, InnerL, OuterL, OuterTopL, SideRailL, 0.2f, 1.0f);
        AddQuad(Trim, OuterR, InnerR, SideRailR, OuterTopR, 0.2f, 1.0f);
    }

    // Octagonal balcony brackets/supports add real structural depth to selected
    // long facade bays. They are part of the construction-time mesh, not actors.
    void AddPolygonBalconySupports(FBuildingSection& Trim, const FVector2D& A, const FVector2D& B,
        float CenterT, float WidthFraction, float Depth, float FloorBase, float RotationDegrees)
    {
        if (Depth <= 1.0f || WidthFraction <= 0.02f) return;
        const FVector2D Edge = B - A;
        const FVector2D Outward(Edge.Y, -Edge.X);
        const FVector2D OutwardNormal = Outward.GetSafeNormal();
        const float HalfSpan = FMath::Clamp(WidthFraction, 0.05f, 0.8f) * 0.42f;
        const float SupportRadius = FMath::Clamp(Depth * 0.16f, 12.0f, 22.0f);
        const float SupportBottom = FMath::Max(0.0f, FloorBase - 72.0f);
        const float SupportTop = FloorBase + 18.0f;

        for (int32 SupportIndex = 0; SupportIndex < 2; ++SupportIndex)
        {
            const float Direction = SupportIndex == 0 ? -1.0f : 1.0f;
            const float T = FMath::Clamp(CenterT + Direction * HalfSpan, 0.02f, 0.98f);
            const FVector2D Center = FMath::Lerp(A, B, T) + OutwardNormal * (Depth * 0.72f);
            const TArray<FVector2D> Support = MakeRegularPolygonAt(
                Center, SupportRadius, 8, RotationDegrees);
            AddPolygonWalls(Trim, Support, SupportBottom, SupportTop);
        }
    }

}

ATNRProceduralBuilding::ATNRProceduralBuilding()
{
    PrimaryActorTick.bCanEverTick = false;
    BuildingMesh = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("PolygonalBuildingMesh"));
    SetRootComponent(BuildingMesh);
    BuildingMesh->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
    BuildingMesh->SetCollisionObjectType(ECC_WorldStatic);
    BuildingMesh->SetCollisionResponseToAllChannels(ECR_Block);
    BuildingMesh->SetCastShadow(true);
}

void ATNRProceduralBuilding::OnConstruction(const FTransform& Transform)
{
    Super::OnConstruction(Transform);
    RebuildBuilding();
}

void ATNRProceduralBuilding::RebuildBuilding()
{
    if (!BuildingMesh) return;

    const int32 Sides = FMath::Clamp(FootprintSides, 6, 24);
    const int32 Floors = FMath::Clamp(FloorCount, 2, 24);
    const float Radius = FMath::Max(FootprintRadius, 250.0f);
    const float SafeFloorHeight = FMath::Max(FloorHeight, 180.0f);
    const float Height = Floors * SafeFloorHeight;
    const float SafeWindowWidth = FMath::Clamp(WindowWidthFraction, 0.1f, 0.38f);
    const float SafeWindowHeight = FMath::Clamp(WindowHeightFraction, 0.1f, 0.65f);
    const TArray<FVector2D> Footprint = MakeBuildingFootprint(Radius, CornerChamfer, Sides, FootprintAspectRatio, FootprintRotationDegrees);

    FBuildingSection Walls;
    FBuildingSection Glass;
    FBuildingSection Trim;
    FBuildingSection Roof;

    TArray<FVector> CollisionHull;
    CollisionHull.Reserve(Footprint.Num() * 2);
    for (const FVector2D& Point : Footprint) CollisionHull.Emplace(Point.X, Point.Y, 0.0f);
    for (const FVector2D& Point : Footprint) CollisionHull.Emplace(Point.X, Point.Y, Height);

    // A stepped, faceted polygon plinth lifts the facade clear of the street.
    // Nested contours create two real ledges rather than a texture-only base band.
    TArray<FVector2D> BasePlinthOuter;
    TArray<FVector2D> BasePlinthMid;
    BasePlinthOuter.Reserve(Footprint.Num());
    BasePlinthMid.Reserve(Footprint.Num());
    for (const FVector2D& Point : Footprint)
    {
        BasePlinthOuter.Add(Point * 1.035f);
        BasePlinthMid.Add(Point * 1.018f);
    }
    AddPolygonWalls(Trim, BasePlinthOuter, 0.0f, 28.0f);
    AddPolygonRing(Trim, BasePlinthOuter, BasePlinthMid, 28.0f);
    AddPolygonWalls(Trim, BasePlinthMid, 28.0f, 56.0f);
    AddPolygonRing(Trim, BasePlinthMid, Footprint, 56.0f);

    for (int32 Side = 0; Side < Footprint.Num(); ++Side)
    {
        const FVector2D& A = Footprint[Side];
        const FVector2D& B = Footprint[(Side + 1) % Footprint.Num()];
        const float EdgeLength = FVector2D::Distance(A, B);

        for (int32 Floor = 0; Floor < Floors; ++Floor)
        {
            const float FloorBase = Floor * SafeFloorHeight;
            const float FloorTop = FloorBase + SafeFloorHeight;
            const float WindowBottom = FloorBase + SafeFloorHeight * 0.23f;
            const float WindowHeight = SafeFloorHeight * SafeWindowHeight;
            const float WindowTop = WindowBottom + WindowHeight;
            const float WindowOffset = FMath::Max(FacadeOffset, 0.0f);
            const float WindowHalfWidth = SafeWindowWidth * 0.5f;
            const float Window1Left = 0.29f - WindowHalfWidth;
            const float Window1Right = 0.29f + WindowHalfWidth;
            const float Window2Left = 0.71f - WindowHalfWidth;
            const float Window2Right = 0.71f + WindowHalfWidth;

            // Four wall panels leave two real openings per floor; glass is inset behind the facade plane.
            AddWallRect(Walls, A, B, 0.0f, Window1Left, FloorBase, FloorTop);
            AddWallRect(Walls, A, B, Window1Right, Window2Left, FloorBase, FloorTop);
            AddWallRect(Walls, A, B, Window2Right, 1.0f, FloorBase, FloorTop);
            AddWallRect(Walls, A, B, Window1Left, Window2Right, FloorBase, WindowBottom);
            AddWallRect(Walls, A, B, Window1Left, Window2Right, WindowTop, FloorTop);

            AddWindow(Glass, Trim, A, B, 0.29f, WindowBottom,
                SafeWindowWidth, WindowHeight, WindowOffset);
            AddWindow(Glass, Trim, A, B, 0.71f, WindowBottom,
                SafeWindowWidth, WindowHeight, WindowOffset);

            // Long facade edges alternate with short chamfer edges in the footprint.
            // Keep one shallow structural pier in the clear center bay between windows.
            if (Side % 2 == 1)
            {
                const float FinBottom = FloorBase + 18.0f;
                const float FinTop = FloorTop - 18.0f;
                const float ClearWindowBay = FMath::Max(0.02f, 0.42f - SafeWindowWidth);
                const float SafeFinWidth = FMath::Min(
                    FMath::Clamp(FacadeFinWidthFraction, 0.025f, 0.12f), ClearWindowBay * 0.75f);
                AddFacadeFin(Trim, A, B, 0.5f, SafeFinWidth,
                    FinBottom, FinTop, FMath::Clamp(FacadeFinDepth, 8.0f, 50.0f));
            }

            if (BalconyEveryFloors > 0 && BalconyDepth > 1.0f &&
                (Floor + 1) % BalconyEveryFloors == 0)
            {
                const float BalconyWidthFraction = SafeWindowWidth * 1.8f;
                AddBalcony(Trim, A, B, 0.5f, FloorBase + 18.0f,
                    BalconyWidthFraction, BalconyDepth);
                // Alternate long facade bays carry paired octagonal support piers.
                if (Side % 4 == 1)
                {
                    AddPolygonBalconySupports(Trim, A, B, 0.5f,
                        BalconyWidthFraction, BalconyDepth, FloorBase, FootprintRotationDegrees);
                }
            }

            // Recessed slab lines break the facade into readable floor plates.
            const float BandZ = FloorBase + SafeFloorHeight - 12.0f;
            const FVector BandA(A.X,A.Y,BandZ);
            const FVector BandB(B.X,B.Y,BandZ);
            const FVector BandC(B.X,B.Y,BandZ + 10.0f);
            const FVector BandD(A.X,A.Y,BandZ + 10.0f);
            AddQuad(Trim, BandA, BandB, BandC, BandD, EdgeLength / 300.0f, 0.08f);
        }
    }

    // Faceted rainwater downspouts follow each chamfered building corner.
    // The small outward offset keeps the octagonal shafts visible without
    // introducing separate ticking actors or changing the main collision hull.
    for (int32 Side = 0; Side < Footprint.Num(); Side += 2)
    {
        const FVector2D& A = Footprint[Side];
        const FVector2D& B = Footprint[(Side + 1) % Footprint.Num()];
        const FVector2D Edge = B - A;
        const FVector2D Outward(Edge.Y, -Edge.X);
        const FVector2D Center = (A + B) * 0.5f + Outward.GetSafeNormal() * 12.0f;
        const TArray<FVector2D> Downspout = MakeRegularPolygonAt(
            Center, 10.0f, 8, FootprintRotationDegrees);
        AddPolygonWalls(Trim, Downspout, 0.0f, Height);
        AddPolygonCap(Roof, Downspout, 0.0f);
        AddPolygonCap(Roof, Downspout, Height);
    }

    // A continuous open-channel polygon gutter follows the roof perimeter.
    // The outer and inner octagonal-like contours form the channel walls; the
    // annular floor is a real mesh surface, not a decal. Its lower edge feeds
    // the corner downspouts above, and it is built only during construction.
    TArray<FVector2D> GutterOuter;
    TArray<FVector2D> GutterInner;
    GutterOuter.Reserve(Footprint.Num());
    GutterInner.Reserve(Footprint.Num());
    for (const FVector2D& Point : Footprint)
    {
        GutterOuter.Add(Point * 1.012f);
        GutterInner.Add(Point * 0.988f);
    }
    const float GutterBottomZ = Height - 42.0f;
    const float GutterWallTopZ = Height - 26.0f;
    AddPolygonWalls(Roof, GutterOuter, GutterBottomZ, GutterWallTopZ, true);
    AddPolygonWalls(Roof, GutterInner, GutterBottomZ, GutterWallTopZ);
    AddPolygonRing(Roof, GutterOuter, GutterInner, GutterBottomZ);

    // A polygonal parapet cap creates a stepped roof silhouette without a flat decal.
    const float ParapetBase = Height - 42.0f;
    const float ParapetTop = Height;

    // Close the roof with a real polygon surface so elevated camera angles
    // cannot see through the building interior.
    AddPolygonCap(Roof, Footprint, ParapetBase);

    // A second polygonal terrace adds a stepped roof deck around the service core.
    const TArray<FVector2D> RoofTerrace = MakePolygonTier(Footprint, RoofTerraceScale, 7.0f);
    const float TerraceTop = ParapetTop + FMath::Clamp(RoofTerraceHeight, 24.0f, 72.0f);
    AddPolygonWalls(Trim, RoofTerrace, ParapetTop, TerraceTop);

    // Add a raised polygonal service core for rooftop HVAC/antenna dressing.
    TArray<FVector2D> ServiceCore;
    ServiceCore.Reserve(Footprint.Num());
    for (const FVector2D& Point : Footprint) ServiceCore.Add(Point * 0.34f);
    AddPolygonRing(Roof, RoofTerrace, ServiceCore, TerraceTop);
    const float ServiceCoreTop = TerraceTop + 112.0f;
    AddPolygonWalls(Trim, ServiceCore, TerraceTop, ServiceCoreTop);
    AddPolygonCap(Roof, ServiceCore, ServiceCoreTop);

    // Four compact octagonal HVAC housings add readable rooftop infrastructure.
    // Their centers and radii are scaled from the narrowest footprint axis so they
    // remain inside the service core even on elongated, rotated buildings.
    const float MinFootprintRadius = Radius * FMath::Min(FMath::Clamp(FootprintAspectRatio, 0.55f, 1.8f), 1.0f);
    const float EquipmentOffset = MinFootprintRadius * 0.18f;
    const float EquipmentRadius = MinFootprintRadius * FMath::Clamp(RoofEquipmentRadiusScale, 0.035f, 0.065f);
    const float EquipmentTop = ServiceCoreTop + FMath::Clamp(RoofEquipmentHeight, 24.0f, 64.0f);
    const FVector2D EquipmentCenters[] = {
        FVector2D(EquipmentOffset, 0.0f), FVector2D(-EquipmentOffset, 0.0f),
        FVector2D(0.0f, EquipmentOffset), FVector2D(0.0f, -EquipmentOffset)
    };
    const float BuildingRotation = FMath::DegreesToRadians(FootprintRotationDegrees);
    for (const FVector2D& LocalCenter : EquipmentCenters)
    {
        const FVector2D Center(
            LocalCenter.X * FMath::Cos(BuildingRotation) - LocalCenter.Y * FMath::Sin(BuildingRotation),
            LocalCenter.X * FMath::Sin(BuildingRotation) + LocalCenter.Y * FMath::Cos(BuildingRotation));
        const TArray<FVector2D> EquipmentBase = MakeRegularPolygonAt(
            Center, EquipmentRadius, 8, FootprintRotationDegrees);
        const TArray<FVector2D> EquipmentCap = MakeRegularPolygonAt(
            Center, EquipmentRadius * 0.76f, 8, FootprintRotationDegrees);
        AddPolygonWalls(Trim, EquipmentBase, ServiceCoreTop, EquipmentTop);
        AddPolygonCap(Roof, EquipmentBase, EquipmentTop);
        AddPolygonWalls(Trim, EquipmentCap, EquipmentTop, EquipmentTop + 12.0f);
        AddPolygonCap(Roof, EquipmentCap, EquipmentTop + 12.0f);
    }

    // A smaller, independently rotated polygon lantern sits above the service core.
    // Its scale is bounded so it remains within the narrowest supported footprint.
    const TArray<FVector2D> RoofCrown = MakePolygonTier(ServiceCore,
        FMath::Clamp(RoofCrownScale, 0.18f, 0.28f), RoofCrownRotationDegrees);
    const float CrownBaseZ = ServiceCoreTop + 18.0f;
    const float CrownTopZ = CrownBaseZ + FMath::Clamp(RoofCrownHeight, 40.0f, 220.0f);
    AddPolygonWalls(Roof, RoofCrown, CrownBaseZ, CrownTopZ);
    AddPolygonCap(Roof, RoofCrown, CrownTopZ);
    for (int32 Side = 0; Side < Footprint.Num(); ++Side)
    {
        const FVector2D& A = Footprint[Side];
        const FVector2D& B = Footprint[(Side + 1) % Footprint.Num()];
        const FVector OuterA(A.X,A.Y,ParapetBase);
        const FVector OuterB(B.X,B.Y,ParapetBase);
        const FVector OuterC(B.X,B.Y,ParapetTop);
        const FVector OuterD(A.X,A.Y,ParapetTop);
        AddQuad(Trim, OuterA, OuterB, OuterC, OuterD, 1.0f, 0.2f);
    }

    BuildingMesh->ClearAllMeshSections();
    BuildingMesh->ClearCollisionConvexMeshes();
    BuildingMesh->CreateMeshSection(0, Walls.Vertices, Walls.Triangles, Walls.Normals,
        Walls.UVs, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    BuildingMesh->CreateMeshSection(1, Glass.Vertices, Glass.Triangles, Glass.Normals,
        Glass.UVs, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    BuildingMesh->CreateMeshSection(2, Trim.Vertices, Trim.Triangles, Trim.Normals,
        Trim.UVs, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    BuildingMesh->CreateMeshSection(3, Roof.Vertices, Roof.Triangles, Roof.Normals,
        Roof.UVs, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
    BuildingMesh->AddCollisionConvexMesh(CollisionHull);

    if (WallMaterial) BuildingMesh->SetMaterial(0, WallMaterial);
    if (GlassMaterial) BuildingMesh->SetMaterial(1, GlassMaterial);
    if (TrimMaterial) BuildingMesh->SetMaterial(2, TrimMaterial);
    if (RoofMaterial) BuildingMesh->SetMaterial(3, RoofMaterial);
    else if (TrimMaterial) BuildingMesh->SetMaterial(3, TrimMaterial);
}
