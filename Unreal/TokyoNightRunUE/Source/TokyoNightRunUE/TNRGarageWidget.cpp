#include "TNRGarageWidget.h"
#include "TNRPlatformSubsystem.h"
#include "TNRSaveGame.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/Button.h"
#include "Components/ScrollBox.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Components/HorizontalBox.h"
#include "Components/HorizontalBoxSlot.h"

void UTNRGarageWidget::NativeConstruct()
{
    Super::NativeConstruct();
    if (UGameInstance* GI = GetGameInstance()) Platform = GI->GetSubsystem<UTNRPlatformSubsystem>();
    if (!WidgetTree) return;
    UVerticalBox* Root = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(), TEXT("GarageRoot"));
    WidgetTree->RootWidget = Root;
    UTextBlock* Header = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
    Header->SetText(FText::FromString(TEXT("TOKYO NIGHT RUN  /  GARAGE")));
    Root->AddChildToVerticalBox(Header);
    StatusText = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass(), TEXT("GarageStatus"));
    Root->AddChildToVerticalBox(StatusText);
    UScrollBox* Scroll = WidgetTree->ConstructWidget<UScrollBox>(UScrollBox::StaticClass(), TEXT("VehicleScroll"));
    Root->AddChildToVerticalBox(Scroll);
    VehicleList = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass(), TEXT("VehicleList"));
    Scroll->AddChild(VehicleList);
    RefreshGarage();
}

void UTNRGarageWidget::RefreshGarage()
{
    if (!VehicleList || !Platform) return;
    VehicleList->ClearChildren();
    UTNRSaveGame* Save = Platform->GetCurrentSave();
    if (StatusText) StatusText->SetText(FText::FromString(FString::Printf(TEXT("CREDITS  %lld"), Save ? Save->Coins : 0)));
    struct FCarRow { const TCHAR* Id; const TCHAR* Label; };
    static const FCarRow Cars[] = {
        {TEXT("starter"),TEXT("STARTER  /  FREE")},{TEXT("s13"),TEXT("NISSAN S13  /  12,000")},{TEXT("supra"),TEXT("SUPRA  /  45,000")},
        {TEXT("rx7"),TEXT("RX-7  /  38,000")},{TEXT("evo"),TEXT("LANCER EVO  /  32,000")},{TEXT("silvia_s15"),TEXT("SILVIA S15  /  28,000")}
    };
    for (const FCarRow& Car : Cars)
    {
        const FString Id(Car.Id);
        const bool bOwned = Save && Save->OwnedVehicleIds.Contains(Id);
        const bool bSelected = Save && Save->SelectedVehicleId == Id;
        UButton* Button = WidgetTree->ConstructWidget<UButton>(UButton::StaticClass());
        UTextBlock* Label = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
        Label->SetText(FText::FromString(FString::Printf(TEXT("%s   %s"), Car.Label, bSelected ? TEXT("[EQUIPPED]") : bOwned ? TEXT("[OWNED - SELECT]") : TEXT("[PURCHASE]"))));
        Button->SetContent(Label);
        VehicleList->AddChildToVerticalBox(Button);
        if (Id == TEXT("starter")) Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::SelectStarter);
        else if (Id == TEXT("s13")) Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::BuyS13);
        else if (Id == TEXT("supra")) Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::BuySupra);
        else if (Id == TEXT("rx7")) Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::BuyRX7);
        else if (Id == TEXT("evo")) Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::BuyEvo);
        else Button->OnClicked.AddDynamic(this,&UTNRGarageWidget::BuySilvia);
    }
}
void UTNRGarageWidget::PurchaseOrSelect(const FString& Id)
{
    if (!Platform) return;
    UTNRSaveGame* Save = Platform->GetCurrentSave();
    if (Save && Save->OwnedVehicleIds.Contains(Id))
    {
        Platform->SelectVehicle(Id);
    }
    else
    {
        const int64 Price = Platform->GetVehiclePrice(Id);
        if (!Platform->BuyVehicle(Id) && StatusText)
            StatusText->SetText(FText::FromString(FString::Printf(TEXT("PURCHASE FAILED  /  NEED %lld CREDITS"), Price)));
    }
    RefreshGarage();
}
void UTNRGarageWidget::BuyS13(){PurchaseOrSelect(TEXT("s13"));}
void UTNRGarageWidget::BuySupra(){PurchaseOrSelect(TEXT("supra"));}
void UTNRGarageWidget::BuyRX7(){PurchaseOrSelect(TEXT("rx7"));}
void UTNRGarageWidget::BuyEvo(){PurchaseOrSelect(TEXT("evo"));}
void UTNRGarageWidget::BuySilvia(){PurchaseOrSelect(TEXT("silvia_s15"));}
void UTNRGarageWidget::SelectStarter(){PurchaseOrSelect(TEXT("starter"));}
void UTNRGarageWidget::SelectS13(){PurchaseOrSelect(TEXT("s13"));}
void UTNRGarageWidget::SelectSupra(){PurchaseOrSelect(TEXT("supra"));}
void UTNRGarageWidget::SelectRX7(){PurchaseOrSelect(TEXT("rx7"));}
void UTNRGarageWidget::SelectEvo(){PurchaseOrSelect(TEXT("evo"));}
void UTNRGarageWidget::SelectSilvia(){PurchaseOrSelect(TEXT("silvia_s15"));}
