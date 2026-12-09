#include "TNRSettingsWidget.h"
#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "TNRVehiclePawn.h"
#include "Blueprint/WidgetTree.h"
#include "Components/VerticalBox.h"
#include "Components/Slider.h"
#include "Components/CheckBox.h"
#include "Components/TextBlock.h"
#include "Components/Button.h"
#include "InputCoreTypes.h"
#include "Input/Events.h"

void UTNRSettingsWidget::NativeConstruct()
{
    Super::NativeConstruct();
    if (UGameInstance* GI=GetGameInstance()) Platform=GI->GetSubsystem<UTNRPlatformSubsystem>();
    if (!WidgetTree) return;
    UVerticalBox* Root=WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(),TEXT("SettingsRoot"));
    WidgetTree->RootWidget=Root;
    auto AddLabel=[this,Root](const TCHAR* Text)
    {
        UTextBlock* Label=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
        Label->SetText(FText::FromString(Text)); Root->AddChildToVerticalBox(Label);
    };
    auto AddButton=[this,Root](const TCHAR* Name,const TCHAR* Label)
    {
        UButton* Button=WidgetTree->ConstructWidget<UButton>(UButton::StaticClass(),Name);
        UTextBlock* Text=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
        Text->SetText(FText::FromString(Label)); Button->SetContent(Text); Root->AddChildToVerticalBox(Button);
        return Button;
    };
    AddLabel(TEXT("CONTROLS  /  ACCESSIBILITY"));
    AddLabel(TEXT("STEERING SENSITIVITY"));
    SensitivitySlider=WidgetTree->ConstructWidget<USlider>(USlider::StaticClass(),TEXT("SteeringSensitivity"));
    SensitivitySlider->SetMinValue(0.25f); SensitivitySlider->SetMaxValue(2.f); Root->AddChildToVerticalBox(SensitivitySlider);
    AddLabel(TEXT("STEERING DEAD ZONE"));
    DeadZoneSlider=WidgetTree->ConstructWidget<USlider>(USlider::StaticClass(),TEXT("SteeringDeadZone"));
    DeadZoneSlider->SetMinValue(0.f); DeadZoneSlider->SetMaxValue(0.4f); Root->AddChildToVerticalBox(DeadZoneSlider);
    AddLabel(TEXT("INVERT STEERING"));
    InvertCheckBox=WidgetTree->ConstructWidget<UCheckBox>(UCheckBox::StaticClass(),TEXT("InvertSteering"));
    Root->AddChildToVerticalBox(InvertCheckBox);
    AddLabel(TEXT("KEYBOARD / CONTROLLER BINDINGS — SELECT A CONTROL, THEN PRESS A KEY"));
    AddButton(TEXT("BindThrottle"),TEXT("REMAP ACCELERATE"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::CaptureThrottle);
    AddButton(TEXT("BindBrake"),TEXT("REMAP BRAKE"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::CaptureBrake);
    AddButton(TEXT("BindHandbrake"),TEXT("REMAP HANDBRAKE"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::CaptureHandbrake);
    AddButton(TEXT("BindSteerLeft"),TEXT("REMAP STEER LEFT"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::CaptureSteerLeft);
    AddButton(TEXT("BindSteerRight"),TEXT("REMAP STEER RIGHT"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::CaptureSteerRight);
    StatusText=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); Root->AddChildToVerticalBox(StatusText);
    AddButton(TEXT("ResetSettingsButton"),TEXT("RESET ACCESSIBILITY SETTINGS"))->OnClicked.AddDynamic(this,&UTNRSettingsWidget::ResetSettings);
    if (Platform) if (UTNRSaveGame* Save=Platform->GetCurrentSave())
    {
        SensitivitySlider->SetValue(Save->SteeringSensitivity);
        DeadZoneSlider->SetValue(Save->SteeringDeadZone);
        InvertCheckBox->SetIsChecked(Save->bInvertSteering);
    }
    SensitivitySlider->OnValueChanged.AddDynamic(this,&UTNRSettingsWidget::SensitivityChanged);
    DeadZoneSlider->OnValueChanged.AddDynamic(this,&UTNRSettingsWidget::DeadZoneChanged);
    InvertCheckBox->OnCheckStateChanged.AddDynamic(this,&UTNRSettingsWidget::InvertChanged);
}
void UTNRSettingsWidget::CaptureThrottle(){BeginCapture(EKeyCapture::Throttle,FText::FromString(TEXT("PRESS A KEY FOR ACCELERATE — ESC CANCELS")));}
void UTNRSettingsWidget::CaptureBrake(){BeginCapture(EKeyCapture::Brake,FText::FromString(TEXT("PRESS A KEY FOR BRAKE — ESC CANCELS")));}
void UTNRSettingsWidget::CaptureHandbrake(){BeginCapture(EKeyCapture::Handbrake,FText::FromString(TEXT("PRESS A KEY FOR HANDBRAKE — ESC CANCELS")));}
void UTNRSettingsWidget::CaptureSteerLeft(){BeginCapture(EKeyCapture::SteerLeft,FText::FromString(TEXT("PRESS A KEY FOR STEER LEFT — ESC CANCELS")));}
void UTNRSettingsWidget::CaptureSteerRight(){BeginCapture(EKeyCapture::SteerRight,FText::FromString(TEXT("PRESS A KEY FOR STEER RIGHT — ESC CANCELS")));}
void UTNRSettingsWidget::BeginCapture(EKeyCapture Capture,const FText& Prompt)
{
    PendingCapture=Capture;
    if(StatusText) StatusText->SetText(Prompt);
    SetKeyboardFocus();
}
FReply UTNRSettingsWidget::NativeOnKeyDown(const FGeometry& InGeometry,const FKeyEvent& InKeyEvent)
{
    const FKey Key=InKeyEvent.GetKey();
    if(PendingCapture==EKeyCapture::None) return Super::NativeOnKeyDown(InGeometry,InKeyEvent);
    if(Key==EKeys::Escape)
    {
        PendingCapture=EKeyCapture::None;
        if(StatusText) StatusText->SetText(FText::FromString(TEXT("KEY BINDING CANCELLED")));
        return FReply::Handled();
    }
    if(!Platform) return FReply::Handled();
    bool bApplied=false;
    switch(PendingCapture)
    {
        case EKeyCapture::Throttle: bApplied=Platform->RemapAxisKey(TEXT("Throttle"),Key,1.f); break;
        case EKeyCapture::Brake: bApplied=Platform->RemapAxisKey(TEXT("Brake"),Key,1.f); break;
        case EKeyCapture::Handbrake: bApplied=Platform->RemapActionKey(TEXT("Handbrake"),Key); break;
        case EKeyCapture::SteerLeft: bApplied=Platform->RemapAxisKey(TEXT("Steering"),Key,-1.f); break;
        case EKeyCapture::SteerRight: bApplied=Platform->RemapAxisKey(TEXT("Steering"),Key,1.f); break;
        default: break;
    }
    PendingCapture=EKeyCapture::None;
    if(StatusText) StatusText->SetText(bApplied
        ? FText::Format(FText::FromString(TEXT("BINDING SAVED: {0}")),FText::FromName(Key.GetFName()))
        : FText::FromString(TEXT("COULD NOT SAVE THIS BINDING")));
    return FReply::Handled();
}
void UTNRSettingsWidget::SensitivityChanged(float){PersistSettings();}
void UTNRSettingsWidget::DeadZoneChanged(float){PersistSettings();}
void UTNRSettingsWidget::InvertChanged(bool){PersistSettings();}
void UTNRSettingsWidget::PersistSettings()
{
    if (!Platform || !Platform->GetCurrentSave()) return;
    UTNRSaveGame* Save=Platform->GetCurrentSave();
    Save->SteeringSensitivity=SensitivitySlider->GetValue();
    Save->SteeringDeadZone=DeadZoneSlider->GetValue();
    Save->bInvertSteering=InvertCheckBox->IsChecked();
    if (APlayerController* PC = GetOwningPlayer())
        if (ATNRVehiclePawn* Vehicle = Cast<ATNRVehiclePawn>(PC->GetPawn()))
            Vehicle->SetSteeringAccessibility(Save->SteeringSensitivity, Save->SteeringDeadZone, Save->bInvertSteering);
    if (Platform->SaveProgress() && StatusText) StatusText->SetText(FText::FromString(TEXT("ACCESSIBILITY SETTINGS SAVED")));
}
void UTNRSettingsWidget::ResetSettings()
{
    PendingCapture=EKeyCapture::None;
    if (SensitivitySlider) SensitivitySlider->SetValue(1.f);
    if (DeadZoneSlider) DeadZoneSlider->SetValue(0.04f);
    if (InvertCheckBox) InvertCheckBox->SetIsChecked(false);
    PersistSettings();
}
