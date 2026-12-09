import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root=join(process.cwd(),'Unreal/TokyoNightRunUE');
const source=async p=>readFile(join(root,'Source/TokyoNightRunUE',p),'utf8');
const platform=await source('TNRPlatformSubsystem.cpp');
const platformH=await source('TNRPlatformSubsystem.h');
const save=await source('TNRSaveGame.h');
const pawn=await source('TNRVehiclePawn.cpp');
const pawnH=await source('TNRVehiclePawn.h');
const mobile=await source('TNRMobileControlsWidget.cpp');
const mobileH=await source('TNRMobileControlsWidget.h');

for(const token of ['TNR_PlayerProgress_A','TNR_PlayerProgress_B','SaveGeneration','LoadGameFromSlot','SaveGameToSlot','TNR_PlayerProgress'])
  assert.ok(platform.includes(token),'missing redundant-save/recovery behavior: '+token);
assert.ok(platform.includes('SaveA->SaveGeneration >= SaveB->SaveGeneration'),'load must choose newest valid save slot');
assert.ok(platform.includes('CurrentSave->Coins -= Price'),'vehicle purchase must debit player currency');
assert.ok(platform.includes('CurrentSave->OwnedVehicleIds.Add(VehicleId)'),'vehicle purchase must update garage ownership');
assert.ok(platform.includes('CurrentSave->OwnedVehicleIds.Contains(VehicleId)'),'vehicle selection must require ownership');
assert.ok(platform.includes('CurrentSave->Coins = PreviousCoins') && platform.includes('CurrentSave->SelectedVehicleId = PreviousSelection'),'failed purchases must roll back currency and selected vehicle');
assert.ok(platform.includes('CurrentSave->Coins -= Amount'),'failed coin grants must roll back the in-memory balance');
assert.ok(platform.includes('SaveA->SaveGeneration >= SaveB->SaveGeneration') && platform.includes('TNR_PlayerProgress'),'save recovery must choose newest valid slot and migrate the legacy slot');
assert.ok(platform.includes('GetVehiclePrice') && platform.includes('silvia_s15'),'garage pricing must use the authoritative vehicle catalog');
assert.ok(platform.includes('RemapAxisKey') && platform.includes('RemapActionKey'),'controller/keyboard remapping APIs missing');
assert.ok(platform.includes('GetDeviceMakeAndModel') && platform.includes('GetOSVersion'),'device/OS identification missing');
assert.ok(platform.includes('GetDeviceThermalState') && platform.includes('SetOverallScalabilityLevel'),'thermal quality adaptation missing');
assert.ok(platform.includes('ApplicationWillEnterBackgroundDelegate') && platform.includes('ApplicationHasEnteredForegroundDelegate'));
for(const field of ['SaveGeneration','SteeringSensitivity','SteeringDeadZone','bInvertSteering'])assert.ok(save.includes(field),'missing persisted setting '+field);
for(const method of ['SetTouchThrottle','SetTouchBrake','SetTouchSteering','SetTouchHandbrake','ResetTouchControls'])assert.ok(pawn.includes(method)&&pawnH.includes(method),'missing touch action '+method);
assert.ok(pawn.includes('MobileControlsWidgetClass = UTNRMobileControlsWidget::StaticClass()'),'native mobile controls not defaulted');
assert.ok(pawn.includes('PossessedBy') && pawn.includes('OnRep_Controller') && pawn.includes('CreateMobileControls'),'mobile HUD must wait for local controller possession');
assert.ok(pawn.includes('DisableStreamingSource') && pawn.includes('EnableStreamingSource'),'district streaming source must suspend and resume');
assert.ok(pawn.includes('OnApplicationSuspended.AddDynamic') && pawn.includes('OnApplicationResumed.AddDynamic'));
for(const control of ['ThrottleButton','BrakeButton','HandbrakeButton','SteeringSlider'])assert.ok(mobile.includes(control),'missing mobile HUD control '+control);
for(const action of ['OnPressed.AddDynamic','OnReleased.AddDynamic','OnValueChanged.AddDynamic','OnMouseCaptureEnd.AddDynamic'])assert.ok(mobile.includes(action),'missing mobile input event '+action);
assert.ok(mobileH.includes('NativeConstruct'));
console.log('UNREAL PLATFORM INTEGRATION CONTRACT PASSED (static source checks; editor compilation and device tests still required)');
