#include "TNRVehiclePawn.h"
#include "TNRPlatformSubsystem.h"
#include "TNRMobileControlsWidget.h"
#include "TNRGarageWidget.h"
#include "TNRSettingsWidget.h"
#include "InputCoreTypes.h"
#include "TNRSaveGame.h"
#include "Blueprint/UserWidget.h"
#include "GameFramework/PlayerController.h"
#include "GenericPlatform/GenericPlatformProperties.h"
#include "ChaosVehicleMovementComponent.h"
#include "ChaosWheeledVehicleMovementComponent.h"
#include "Components/InputComponent.h"
#include "Components/WorldPartitionStreamingSourceComponent.h"

ATNRVehiclePawn::ATNRVehiclePawn(const FObjectInitializer& ObjectInitializer)
    : Super(ObjectInitializer)
{
    DistrictStreamingSource = CreateDefaultSubobject<UWorldPartitionStreamingSourceComponent>(TEXT("DistrictStreamingSource"));
    MobileControlsWidgetClass = UTNRMobileControlsWidget::StaticClass();
}

void ATNRVehiclePawn::BeginPlay()
{
    Super::BeginPlay();
    // S / brake input automatically selects reverse after the vehicle has slowed
    // to a stop. Keep the shared Brake axis for keyboard and gamepad.
    if (auto* WheeledMovement = Cast<UChaosWheeledVehicleMovementComponent>(GetVehicleMovementComponent()))
        WheeledMovement->TransmissionSetup.bUseAutoReverse = true;
    if (DistrictStreamingSource) DistrictStreamingSource->EnableStreamingSource();
    if (UGameInstance* GI = GetGameInstance())
        if (UTNRPlatformSubsystem* Platform = GI->GetSubsystem<UTNRPlatformSubsystem>())
        {
            Platform->OnApplicationSuspended.AddDynamic(this, &ATNRVehiclePawn::HandleApplicationSuspended);
            Platform->OnApplicationResumed.AddDynamic(this, &ATNRVehiclePawn::HandleApplicationResumed);
            if (UTNRSaveGame* Save = Platform->GetCurrentSave())
            {
                SteeringSensitivity = FMath::Clamp(Save->SteeringSensitivity, 0.25f, 2.0f);
                SteeringDeadZone = FMath::Clamp(Save->SteeringDeadZone, 0.0f, 0.4f);
                bInvertSteering = Save->bInvertSteering;
            }
        }

    CreateMobileControls();
}

void ATNRVehiclePawn::PossessedBy(AController* NewController)
{
    Super::PossessedBy(NewController);
    CreateMobileControls();
}

void ATNRVehiclePawn::OnRep_Controller()
{
    Super::OnRep_Controller();
    CreateMobileControls();
}

void ATNRVehiclePawn::CreateMobileControls()
{
    if (!FPlatformProperties::IsMobilePlatform() || !MobileControlsWidgetClass || ActiveMobileControls) return;
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC || !PC->IsLocalController()) return;
    ActiveMobileControls = CreateWidget<UTNRMobileControlsWidget>(PC, MobileControlsWidgetClass);
    if (ActiveMobileControls) ActiveMobileControls->AddToViewport(100);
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
    PlayerInputComponent->BindKey(EKeys::F1, IE_Pressed, this, &ATNRVehiclePawn::ToggleGarage);
    PlayerInputComponent->BindKey(EKeys::F2, IE_Pressed, this, &ATNRVehiclePawn::ToggleSettings);
    PlayerInputComponent->BindKey(EKeys::Gamepad_Special_Right, IE_Pressed, this, &ATNRVehiclePawn::ToggleGarage);
}

void ATNRVehiclePawn::ApplyThrottle(float Value)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetThrottleInput(FMath::Clamp(Value, 0.f, 1.f));
}
void ATNRVehiclePawn::ApplySteering(float Value)
{
    float Adjusted = FMath::Clamp(Value, -1.f, 1.f);
    if (FMath::Abs(Adjusted) < SteeringDeadZone) Adjusted = 0.f;
    else Adjusted = FMath::Sign(Adjusted) * (FMath::Abs(Adjusted) - SteeringDeadZone) / (1.f - SteeringDeadZone);
    Adjusted = FMath::Clamp(Adjusted * SteeringSensitivity * (bInvertSteering ? -1.f : 1.f), -1.f, 1.f);
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetSteeringInput(Adjusted);
}
void ATNRVehiclePawn::ApplyBrake(float Value)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetBrakeInput(FMath::Clamp(Value, 0.f, 1.f));
}
void ATNRVehiclePawn::ApplyHandbrake(bool bPressed)
{
    if (auto* Movement = GetVehicleMovementComponent()) Movement->SetHandbrakeInput(bPressed);
}
void ATNRVehiclePawn::InputThrottle(float Value) { ApplyThrottle(Value); }
void ATNRVehiclePawn::InputSteering(float Value) { ApplySteering(Value); }
void ATNRVehiclePawn::InputBrake(float Value) { ApplyBrake(Value); }
void ATNRVehiclePawn::InputHandbrakePressed() { ApplyHandbrake(true); }
void ATNRVehiclePawn::InputHandbrakeReleased() { ApplyHandbrake(false); }

void ATNRVehiclePawn::SetTouchThrottle(float Value) { ApplyThrottle(Value); }
void ATNRVehiclePawn::SetTouchBrake(float Value) { ApplyBrake(Value); }
void ATNRVehiclePawn::SetTouchSteering(float Value) { ApplySteering(Value); }
void ATNRVehiclePawn::SetTouchHandbrake(bool bPressed) { ApplyHandbrake(bPressed); }
void ATNRVehiclePawn::ResetTouchControls()
{
    ApplyThrottle(0.f);
    ApplyBrake(0.f);
    ApplySteering(0.f);
    ApplyHandbrake(false);
}

void ATNRVehiclePawn::SetSteeringAccessibility(float Sensitivity, float DeadZone, bool bInvert)
{
    SteeringSensitivity = FMath::Clamp(Sensitivity, 0.25f, 2.0f);
    SteeringDeadZone = FMath::Clamp(DeadZone, 0.0f, 0.4f);
    bInvertSteering = bInvert;
    if (UGameInstance* GI = GetGameInstance())
        if (UTNRPlatformSubsystem* Platform = GI->GetSubsystem<UTNRPlatformSubsystem>())
            if (UTNRSaveGame* Save = Platform->GetCurrentSave())
            {
                Save->SteeringSensitivity = SteeringSensitivity;
                Save->SteeringDeadZone = SteeringDeadZone;
                Save->bInvertSteering = bInvertSteering;
                Platform->SaveProgress();
            }
}

void ATNRVehiclePawn::HandleApplicationSuspended()
{
    bPausedForApplicationLifecycle = true;
    ResetTouchControls();
    if (DistrictStreamingSource) DistrictStreamingSource->DisableStreamingSource();
    if (GetVehicleMovementComponent()) GetVehicleMovementComponent()->SetComponentTickEnabled(false);
}

void ATNRVehiclePawn::HandleApplicationResumed()
{
    if (DistrictStreamingSource) DistrictStreamingSource->EnableStreamingSource();
    if (GetVehicleMovementComponent()) GetVehicleMovementComponent()->SetComponentTickEnabled(true);
    bPausedForApplicationLifecycle = false;
}

void ATNRVehiclePawn::ToggleGarage()
{
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC || !PC->IsLocalController()) return;
    if (GarageWidget) { GarageWidget->RemoveFromParent(); GarageWidget = nullptr; return; }
    if (SettingsWidget) { SettingsWidget->RemoveFromParent(); SettingsWidget = nullptr; }
    GarageWidget = CreateWidget<UTNRGarageWidget>(PC, UTNRGarageWidget::StaticClass());
    if (GarageWidget) { GarageWidget->AddToViewport(200); PC->SetInputMode(FInputModeGameAndUI()); PC->bShowMouseCursor = true; }
}
void ATNRVehiclePawn::ToggleSettings()
{
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC || !PC->IsLocalController()) return;
    if (SettingsWidget) { SettingsWidget->RemoveFromParent(); SettingsWidget = nullptr; return; }
    if (GarageWidget) { GarageWidget->RemoveFromParent(); GarageWidget = nullptr; }
    SettingsWidget = CreateWidget<UTNRSettingsWidget>(PC, UTNRSettingsWidget::StaticClass());
    if (SettingsWidget) { SettingsWidget->AddToViewport(200); PC->SetInputMode(FInputModeGameAndUI()); PC->bShowMouseCursor = true; }
}
