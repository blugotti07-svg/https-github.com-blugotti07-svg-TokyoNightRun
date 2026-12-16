import assert from 'node:assert/strict';
import { calculateSurfaceGrip } from '../src/surface-grip.js';
import { createTireDynamics } from '../src/tire-dynamics.js';

const dry=calculateSurfaceGrip({raining:false,wetness:0});
const rainOnset=calculateSurfaceGrip({raining:true,wetness:.2});
const steadyRain=calculateSurfaceGrip({raining:true,wetness:.55});
const heavyRain=calculateSurfaceGrip({raining:true,wetness:1});
const drying=calculateSurfaceGrip({raining:true,wetness:.35});
const recovered=calculateSurfaceGrip({raining:false,wetness:0});
const snow=calculateSurfaceGrip({snowing:true,snowAccumulation:.65});

assert.equal(dry.baseSurfaceGrip,1,'dry road should preserve full baseline grip');
assert.ok(rainOnset.baseSurfaceGrip<dry.baseSurfaceGrip,'rain onset must reduce grip');
assert.ok(steadyRain.baseSurfaceGrip<rainOnset.baseSurfaceGrip,'steady rain must reduce grip further');
assert.ok(heavyRain.baseSurfaceGrip<steadyRain.baseSurfaceGrip,'heavy rain must produce the lowest rain grip');
assert.ok(drying.baseSurfaceGrip>heavyRain.baseSurfaceGrip,'drying must restore grip');
assert.equal(recovered.baseSurfaceGrip,dry.baseSurfaceGrip,'dry recovery must restore baseline grip');
assert.ok(snow.baseSurfaceGrip<heavyRain.baseSurfaceGrip,'accumulated snow must reduce grip beyond heavy rain');

const trackWet=calculateSurfaceGrip({testTrackActive:true,testTrackWet:true,raining:false});
const trackDry=calculateSurfaceGrip({testTrackActive:true,testTrackWet:false,raining:true,wetness:1});
assert.ok(trackWet.baseSurfaceGrip<trackDry.baseSurfaceGrip,'test-track wet/dry controls must override ambient weather');
const worn=calculateSurfaceGrip({tireWear:80,tireHeat:130,terrainGrip:.8,asphaltTextureGrip:.97});
assert.ok(worn.baseSurfaceGrip<dry.baseSurfaceGrip,'tire wear, overheating and low-grip terrain must compound');

function peakBrakingForce(grip) {
  const solver=createTireDynamics();
  return Math.abs(solver.step([0,1,2,3].map(id=>({
    id,longitudinalVelocity:30,angularVelocity:0,radius:.448,normalLoad:3500,
    surfaceGrip:grip,brake:1,brakeTorque:2600,abs:false,dt:1/120
  }))).totalLongitudinalForce);
}
const dryBrake=peakBrakingForce(dry.baseSurfaceGrip);
const wetBrake=peakBrakingForce(heavyRain.baseSurfaceGrip);
const snowBrake=peakBrakingForce(snow.baseSurfaceGrip);
assert.ok(wetBrake<dryBrake,'live tire solver must receive rain-reduced grip and braking force');
assert.ok(snowBrake<wetBrake,'live tire solver must receive accumulated-snow grip penalty');


function peakCorneringForce(grip) {
  const solver=createTireDynamics();
  return Math.abs(solver.step([{
    id:'cornering',longitudinalVelocity:20,lateralVelocity:8,
    angularVelocity:20/.448,radius:.448,normalLoad:3500,
    surfaceGrip:grip,steerAngle:0,dt:0
  }]).totalLateralForce);
}
const dryCornering=peakCorneringForce(dry.baseSurfaceGrip);
const wetCornering=peakCorneringForce(heavyRain.baseSurfaceGrip);
const snowCornering=peakCorneringForce(snow.baseSurfaceGrip);
assert.ok(wetCornering<dryCornering,'live tire solver must reduce cornering force on wet asphalt');
assert.ok(snowCornering<wetCornering,'live tire solver must reduce cornering force further on accumulated snow');

const combinedSolver=createTireDynamics();
const combined=combinedSolver.step([{
  id:'combined-slip',longitudinalVelocity:20,lateralVelocity:8,
  angularVelocity:22/.448,radius:.448,normalLoad:3500,
  surfaceGrip:heavyRain.baseSurfaceGrip,steerAngle:0,dt:0
}]);
const combinedForce=Math.hypot(combined.totalLongitudinalForce,combined.totalLateralForce);
assert.ok(Number.isFinite(combinedForce),'combined braking/cornering force must remain finite');
assert.ok(combinedForce<=1.12*heavyRain.baseSurfaceGrip*3500+1e-6,
  'combined braking and cornering must remain inside the wet-road friction circle');

console.log('Weather → tire/road condition → live tire-force integration passed (braking, cornering and combined-slip friction circle).');
