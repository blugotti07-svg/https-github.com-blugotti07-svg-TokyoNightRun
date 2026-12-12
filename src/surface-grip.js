const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

/**
 * Resolve the grip multiplier used by the live vehicle tire solver.
 * Inputs are sampled from the active weather, road, tires and test-track controls.
 */
export function calculateSurfaceGrip({
  wetness=0,raining=false,snowing=false,snowAccumulation=0,
  testTrackActive=false,testTrackWet=false,tireWear=0,tireHeat=22,
  asphaltTextureGrip=1,terrainGrip=1
}={}) {
  const waterPenalty=testTrackActive
    ? (testTrackWet ? .38 : 0)
    : (snowing ? .48+Math.max(0,snowAccumulation)*.2 : raining ?clamp(wetness,0,1)*.38:clamp(wetness,0,1)*.12);
  const tireCondition=clamp(1-Math.max(0,tireWear)*.0022-Math.max(0,tireHeat-90)*.0012,.62,1);
  const wornRuttingGrip=1-Math.min(.045,Math.max(0,tireWear)*.00045);
  const textureGrip=clamp(asphaltTextureGrip,.5,1.1);
  const groundGrip=clamp(terrainGrip,.2,1.2);
  return {
    waterPenalty,
    tireCondition,
    wornRuttingGrip,
    terrainGrip:groundGrip,
    baseSurfaceGrip:clamp((1-waterPenalty)*tireCondition*textureGrip*wornRuttingGrip*groundGrip,.28,1)
  };
}
