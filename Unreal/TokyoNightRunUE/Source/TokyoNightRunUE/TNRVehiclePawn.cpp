#include "TNRVehiclePawn.h"
#include "ChaosVehicleMovementComponent.h"
#include "Components/InputComponent.h"
#include "Components/WorldPartitionStreamingSourceComponent.h"

ATNRVehiclePawn::ATNRVehiclePawn(const FObjectInitializer& ObjectInitializer)
    : Super(ObjectInitializer)
{
    // Mesh, wheel classes and axle offsets are authored in a child Blueprint.
    // The vehicle also acts as a runtime World Partition streaming source.
    DistrictStreamingSource = CreateDefaultSubobject<UWorldPartitionStreamingSourceComponent>(TEXT("DistrictStreamingSource"));
}

void ATNRVehiclePawn::BeginPlay()
{
    Super::BeginPlay();
    if (DistrictStreamingSource) DistrictStreamingSource->EnableStreamingSource();
}

void ATNRVehiclePawn::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);
    check(PlayerInputComponent);
    PlayerInputComponent->BindAxis("Throttle", this, &ATNRVehiclePawn::InputThrottle);
    PlayerInputComponent->BindAxis("Steering", this, &ATNRVehiclePawn::InputSteering);
    PlayerInputComponent->BindAxis("Brake", this, &ATNRVehiclePawn::InputBrake);
    PlayerInputComponent->BindAction("Handbrake", IE_Pressed, this, &ATNRVehiclePawn::InputHandbrakePressed);
    PlayerInputComponent->BindAction("Handbrake", IE_Released, this, &ATNRVehiclePawn::InputHandbrakeReleased);
}

void ATNRVehiclePawn::InputThrottle(float Value)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetThrottleInput(FMath::Clamp(Value, 0.f, 1.f));
}

void ATNRVehiclePawn::InputSteering(float Value)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetSteeringInput(FMath::Clamp(Value, -1.f, 1.f));
}

void ATNRVehiclePawn::InputBrake(float Value)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetBrakeInput(FMath::Clamp(Value, 0.f, 1.f));
}

void ATNRVehiclePawn::InputHandbrakePressed()
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetHandbrakeInput(true);
}

void ATNRVehiclePawn::InputHandbrakeReleased()
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetHandbrakeInput(false);
}
