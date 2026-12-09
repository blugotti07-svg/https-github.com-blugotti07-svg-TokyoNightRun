#include "TNRMobileControlsWidget.h"
#include "TNRVehiclePawn.h"
#include "Blueprint/WidgetTree.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/Button.h"
#include "Components/Slider.h"
#include "Components/TextBlock.h"

void UTNRMobileControlsWidget::NativeConstruct()
{
    Super::NativeConstruct();
    VehiclePawn = Cast<ATNRVehiclePawn>(GetOwningPlayerPawn());
    if (!WidgetTree) return;

    UCanvasPanel* Root = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("TouchControlsRoot"));
    WidgetTree->RootWidget = Root;

    auto AddButton = [this, Root](const TCHAR* Name, const TCHAR* Label, FVector2D Position, FVector2D Size)
    {
        UButton* Button = WidgetTree->ConstructWidget<UButton>(UButton::StaticClass(), Name);
        UTextBlock* Text = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
        Text->SetText(FText::FromString(Label));
        Text->SetJustification(ETextJustify::Center);
        Button->SetContent(Text);
        if (UCanvasPanelSlot* Slot = Root->AddChildToCanvas(Button))
        {
            Slot->SetAnchors(FAnchors(1.f, 1.f));
            Slot->SetAlignment(FVector2D(1.f, 1.f));
            Slot->SetPosition(Position);
            Slot->SetSize(Size);
        }
        return Button;
    };

    SteeringSlider = WidgetTree->ConstructWidget<USlider>(USlider::StaticClass(), TEXT("SteeringSlider"));
    SteeringSlider->SetMinValue(0.f);
    SteeringSlider->SetMaxValue(1.f);
    SteeringSlider->SetValue(0.5f);
    SteeringSlider->OnValueChanged.AddDynamic(this, &UTNRMobileControlsWidget::SteeringChanged);
    SteeringSlider->OnMouseCaptureEnd.AddDynamic(this, &UTNRMobileControlsWidget::SteeringReleased);
    if (UCanvasPanelSlot* Slot = Root->AddChildToCanvas(SteeringSlider))
    {
        Slot->SetAnchors(FAnchors(0.f, 1.f));
        Slot->SetAlignment(FVector2D(0.f, 1.f));
        Slot->SetPosition(FVector2D(36.f, -110.f));
        Slot->SetSize(FVector2D(330.f, 64.f));
    }

    ThrottleButton = AddButton(TEXT("ThrottleButton"), TEXT("ACCELERATE"), FVector2D(-34.f, -36.f), FVector2D(180.f, 100.f));
    BrakeButton = AddButton(TEXT("BrakeButton"), TEXT("BRAKE"), FVector2D(-228.f, -36.f), FVector2D(170.f, 100.f));
    HandbrakeButton = AddButton(TEXT("HandbrakeButton"), TEXT("HANDBRAKE"), FVector2D(-228.f, -154.f), FVector2D(170.f, 88.f));

    ThrottleButton->OnPressed.AddDynamic(this, &UTNRMobileControlsWidget::ThrottlePressed);
    ThrottleButton->OnReleased.AddDynamic(this, &UTNRMobileControlsWidget::ThrottleReleased);
    BrakeButton->OnPressed.AddDynamic(this, &UTNRMobileControlsWidget::BrakePressed);
    BrakeButton->OnReleased.AddDynamic(this, &UTNRMobileControlsWidget::BrakeReleased);
    HandbrakeButton->OnPressed.AddDynamic(this, &UTNRMobileControlsWidget::HandbrakePressed);
    HandbrakeButton->OnReleased.AddDynamic(this, &UTNRMobileControlsWidget::HandbrakeReleased);
}

void UTNRMobileControlsWidget::ThrottlePressed() { if (VehiclePawn) VehiclePawn->SetTouchThrottle(1.f); }
void UTNRMobileControlsWidget::ThrottleReleased() { if (VehiclePawn) VehiclePawn->SetTouchThrottle(0.f); }
void UTNRMobileControlsWidget::BrakePressed() { if (VehiclePawn) VehiclePawn->SetTouchBrake(1.f); }
void UTNRMobileControlsWidget::BrakeReleased() { if (VehiclePawn) VehiclePawn->SetTouchBrake(0.f); }
void UTNRMobileControlsWidget::HandbrakePressed() { if (VehiclePawn) VehiclePawn->SetTouchHandbrake(true); }
void UTNRMobileControlsWidget::HandbrakeReleased() { if (VehiclePawn) VehiclePawn->SetTouchHandbrake(false); }
void UTNRMobileControlsWidget::SteeringChanged(float Value) { if (VehiclePawn) VehiclePawn->SetTouchSteering((Value - 0.5f) * 2.f); }
void UTNRMobileControlsWidget::SteeringReleased()
{
    if (SteeringSlider) SteeringSlider->SetValue(0.5f);
    if (VehiclePawn) VehiclePawn->SetTouchSteering(0.f);
}
