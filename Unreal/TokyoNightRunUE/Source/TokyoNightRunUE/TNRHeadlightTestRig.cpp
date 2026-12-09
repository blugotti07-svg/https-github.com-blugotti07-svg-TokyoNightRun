#include "TNRHeadlightTestRig.h"

#include "Components/SceneComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"

ATNRHeadlightTestRig::ATNRHeadlightTestRig()
{
    PrimaryActorTick.bCanEverTick = true;

    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);

    BodyProxy = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyProxy"));
    BodyProxy->SetupAttachment(SceneRoot);
    BodyProxy->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    BodyProxy->SetRelativeLocation(FVector(0.0f, 0.0f, 65.0f));
    BodyProxy->SetRelativeScale3D(FVector(2.4f, 1.05f, 0.48f));

    LeftHeadlight = CreateDefaultSubobject<USpotLightComponent>(TEXT("LeftHeadlight"));
    LeftHeadlight->SetupAttachment(SceneRoot);
    LeftHeadlight->SetRelativeLocation(FVector(145.0f, -48.0f, 72.0f));
    LeftHeadlight->SetRelativeRotation(FRotator(0.0f, 0.0f, 0.0f));
    LeftHeadlight->SetIntensity(HeadlightIntensity);
    LeftHeadlight->SetInnerConeAngle(18.0f);
    LeftHeadlight->SetOuterConeAngle(HeadlightOuterCone);
    LeftHeadlight->SetAttenuationRadius(4200.0f);
    LeftHeadlight->SetCastShadows(false);

    RightHeadlight = CreateDefaultSubobject<USpotLightComponent>(TEXT("RightHeadlight"));
    RightHeadlight->SetupAttachment(SceneRoot);
    RightHeadlight->SetRelativeLocation(FVector(145.0f, 48.0f, 72.0f));
    RightHeadlight->SetRelativeRotation(FRotator(0.0f, 0.0f, 0.0f));
    RightHeadlight->SetIntensity(HeadlightIntensity);
    RightHeadlight->SetInnerConeAngle(18.0f);
    RightHeadlight->SetOuterConeAngle(HeadlightOuterCone);
    RightHeadlight->SetAttenuationRadius(4200.0f);
    RightHeadlight->SetCastShadows(false);
}

void ATNRHeadlightTestRig::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    MotionPhase = FMath::Fmod(MotionPhase + DeltaSeconds * TravelSpeed, 1.0f);
    const float Angle = MotionPhase * 2.0f * PI;
    const float PathX = FMath::Sin(Angle) * TravelDistance;
    const float PathVelocity = FMath::Cos(Angle);
    const float Heading = (PathVelocity >= 0.0f) ? 0.0f : 180.0f;

    // Sinusoidal travel turns around smoothly at each end instead of teleporting
    // from one endpoint to the other when the phase wraps.
    SetActorLocation(PathCenter + FVector(PathX, 0.0f, 0.0f));
    SetActorRotation(FRotator(0.0f, Heading, 0.0f));
}
