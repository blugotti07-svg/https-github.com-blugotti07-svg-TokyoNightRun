#include "TNRGameMode.h"
#include "TNRVehiclePawn.h"

ATNRGameMode::ATNRGameMode()
{
    DefaultPawnClass = ATNRVehiclePawn::StaticClass();
}
