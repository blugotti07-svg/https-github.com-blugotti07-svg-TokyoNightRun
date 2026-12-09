/**
 * Player-adjustable air suspension stance controller.
 * Height is measured in metres; the chassis is lowered relative to wheel contact,
 * while the four wheel contact solver continues to keep tire centres on the road.
 */
export function createAirSuspension({minHeight=0,maxHeight=.22,initialHeight=0,step=.01}={}) {
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const min=clamp(minHeight,0,.22),max=clamp(maxHeight,min,.22),increment=clamp(step,.002,.03);
 let height=clamp(initialHeight,min,max);
 function setHeight(value){height=clamp(Number.isFinite(value)?value:min,min,max);return height}
 function lower(){return setHeight(height+increment)}
 function raise(){return setHeight(height-increment)}
 function getScrapeIntensity(clearance,speed){
  if(!Number.isFinite(clearance)||!Number.isFinite(speed)||speed<1.5||clearance>=.105)return 0;
  const penetration=clamp((.105-clearance)/.105,0,1);
  return clamp(penetration*(.35+Math.max(0,speed-2)*.075),0,8);
 }
 function applyPaintAbrasion(vehicle,amount){
  if(!vehicle||!Number.isFinite(amount)||amount<=0)return vehicle?.userData?.paintAbrasion||0;
  const next=clamp((vehicle.userData.paintAbrasion||0)+amount,0,1);
  vehicle.userData.paintAbrasion=next;
  vehicle.traverse(object=>{
   if(!object.userData.paintSurface||!object.material?.color)return;
   const material=object.material;
   if(!material.userData.tnrBaseRoughness){material.userData.tnrBaseRoughness=material.roughness??.5;material.userData.tnrBaseClearcoat=material.clearcoat??0;material.userData.tnrBaseColor=material.color.clone()}
   material.roughness=clamp(material.userData.tnrBaseRoughness+next*.3,.08,.9);
   if('clearcoat'in material)material.clearcoat=clamp(material.userData.tnrBaseClearcoat-next*.5,0,1);
   material.color.copy(material.userData.tnrBaseColor).lerp(new material.color.constructor(0x777777),next*.18);
  });
  return next;
 }
 return {get height(){return height},get normalizedHeight(){return max>min?(height-min)/(max-min):0},get springScale(){return clamp(1.12-height*1.6,.72,1.12)},setHeight,lower,raise,getScrapeIntensity,applyPaintAbrasion};
}
