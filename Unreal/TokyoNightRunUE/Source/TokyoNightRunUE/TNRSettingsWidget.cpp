#include "TNRSettingsWidget.h"
#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "TNRVehiclePawn.h"
#include "Blueprint/WidgetTree.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Components/Slider.h"
#include "Components/CheckBox.h"
#include "Components/TextBlock.h"
#include "Components/Button.h"

void UTNRSettingsWidget::NativeConstruct()
{
    Super::NativeConstruct();
    if (UGameInstance* GI=GetGameInstance()) Platform=GI->GetSubsystem<UTNRPlatformSubsystem>();
    if (!WidgetTree) return;
    UVerticalBox* Root=WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(),TEXT("SettingsRoot"));
    WidgetTree->RootWidget=Root;
    UTextBlock* Header=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
    Header->SetText(FText::FromString(TEXT("CONTROLS  /  ACCESSIBILITY")));
    Root->AddChildToVerticalBox(Header);
    SensitivitySlider=WidgetTree->ConstructWidget<USlider>(USlider::StaticClass(),TEXT("SteeringSensitivity"));
    SensitivitySlider->SetMinValue(0.25f); SensitivitySlider->SetMaxValue(2.f);
    DeadZoneSlider=WidgetTree->ConstructWidget<USlider>(USlider::StaticClass(),TEXT("SteeringDeadZone"));
    DeadZoneSlider->SetMinValue(0.f); DeadZoneSlider->SetMaxValue(0.4f);
    InvertCheckBox=WidgetTree->ConstructWidget<UCheckBox>(UCheckBox::StaticClass(),TEXT("InvertSteering"));
    UTextBlock* SensLabel=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); SensLabel->SetText(FText::FromString(TEXT("STEERING SENSITIVITY")));
    UTextBlock* DeadLabel=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); DeadLabel->SetText(FText::FromString(TEXT("STEERING DEAD ZONE")));
    UTextBlock* InvertLabel=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); InvertLabel->SetText(FText::FromString(TEXT("INVERT STEERING")));
    Root->AddChildToVerticalBox(SensLabel); Root->AddChildToVerticalBox(SensitivitySlider);
    Root->AddChildToVerticalBox(DeadLabel); Root->AddChildToVerticalBox(DeadZoneSlider);
    Root->AddChildToVerticalBox(InvertLabel); Root->AddChildToVerticalBox(InvertCheckBox);
    StatusText=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); Root->AddChildToVerticalBox(StatusText);
    UButton* Reset=WidgetTree->ConstructWidget<UButton>(UButton::StaticClass(),TEXT("ResetSettings"));
    UTextBlock* ResetLabel=WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass()); ResetLabel->SetText(FText::FromString(TEXT("RESET TO DEFAULTS"))); Reset->SetContent(ResetLabel);
    Root->AddChildToVerticalBox(Reset); Reset->OnClicked.AddDynamic(this,&UTNRSettingsWidget::ResetSettings);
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
    if (Platform->SaveProgress() && StatusText) StatusText->SetText(FText::FromString(TEXT("SETTINGS SAVED")));
}
void UTNRSettingsWidget::ResetSettings()
{
    if (SensitivitySlider) SensitivitySlider->SetValue(1.f);
    if (DeadZoneSlider) DeadZoneSlider->SetValue(0.04f);
    if (InvertCheckBox) InvertCheckBox->SetIsChecked(false);
    PersistSettings();
}
