import { registerPlugin } from '@capacitor/core';

const NativePerformance = registerPlugin('TNRDevicePerformance');
const BASE = Object.freeze({platform:'web',family:'unknown',tier:'mobile-balanced',maxPixelRatio:1.15,targetFps:60,headroomTarget:.15,shadows:false,maxParticles:180,maxTraffic:12,thermalState:'unknown',lowPowerMode:false,native:false});
function browserPlatform(){const ua=navigator.userAgent||'';if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&Number(navigator.maxTouchPoints||0)>1))return'ios';if(/Android/i.test(ua))return'android';return'web'}
function profileFromNative(info,platform){
 const p={...BASE,platform,native:true};
 if(platform==='ios'){
  const families=Array.isArray(info.metalFamilies)?info.metalFamilies:[];
  const newest=Math.max(0,...families.map(Number));
  if(newest>=9)Object.assign(p,{family:'apple-gpu-9+',tier:'mobile-ultra',maxPixelRatio:1.75,shadows:true,maxParticles:650,maxTraffic:32});
  else if(newest>=8)Object.assign(p,{family:'apple-gpu-8',tier:'mobile-high',maxPixelRatio:1.45,shadows:true,maxParticles:480,maxTraffic:26});
  else if(newest>=7)Object.assign(p,{family:'apple-gpu-7',tier:'mobile-balanced',maxPixelRatio:1.2,shadows:false,maxParticles:300,maxTraffic:18});
  else Object.assign(p,{family:newest?'apple-gpu-legacy':'apple-gpu-unknown',tier:'mobile-efficient',maxPixelRatio:.9,shadows:false,maxParticles:130,maxTraffic:10});
  p.machine=info.machine||'unknown';p.processorCount=Number(info.processorCount||0);p.memoryBytes=Number(info.physicalMemoryBytes||0);p.thermalState=info.thermalState||'unknown';p.lowPowerMode=!!info.lowPowerMode;
 }else if(platform==='android'){
  const soc=String(info.socModel||info.hardware||'unknown'),renderer=String(info.gpuRenderer||'').toLowerCase(),hints=renderer+' '+soc+' '+String(info.hardware||'')+' '+String(info.manufacturer||'');
  p.socModel=soc;p.hardware=info.hardware||'unknown';p.processorCount=Number(info.processorCount||0);p.manufacturer=info.manufacturer||'unknown';p.model=info.model||'unknown';p.abi=info.abi||'unknown';p.memoryBytes=Number(info.totalMemoryBytes||0);p.thermalState=info.thermalStatus||'unknown';p.lowPowerMode=!!info.powerSaveMode;
  if(/adreno|snapdragon|qcom|qualcomm/i.test(hints))Object.assign(p,{family:'android-adreno-vulkan',tier:'mobile-high',maxPixelRatio:1.45,shadows:true,maxParticles:480,maxTraffic:26});
  else if(/mali|immortalis|tensor|google|gs\d+/i.test(hints))Object.assign(p,{family:'android-modern-gpu',tier:'mobile-balanced',maxPixelRatio:1.1,shadows:false,maxParticles:260,maxTraffic:16});
  else Object.assign(p,{family:'android-generic',tier:'mobile-efficient',maxPixelRatio:.9,shadows:false,maxParticles:140,maxTraffic:10});
 }
 // Memory and CPU limits matter as much as the advertised GPU family on sustained mobile sessions.
 const memoryGiB=p.memoryBytes>0?p.memoryBytes/1024**3:0;
 if(memoryGiB>0&&memoryGiB<5){p.maxPixelRatio=Math.min(p.maxPixelRatio,.9);p.maxParticles=Math.min(p.maxParticles,150);p.maxTraffic=Math.min(p.maxTraffic,10);p.shadows=false}
 else if(memoryGiB>0&&memoryGiB<7){p.maxPixelRatio=Math.min(p.maxPixelRatio,1.08);p.maxParticles=Math.min(p.maxParticles,230);p.maxTraffic=Math.min(p.maxTraffic,14);p.shadows=false}
 else if(memoryGiB>=7&&memoryGiB<9){p.maxPixelRatio=Math.min(p.maxPixelRatio,1.3);p.maxParticles=Math.min(p.maxParticles,380);p.maxTraffic=Math.min(p.maxTraffic,16)}
 if(p.processorCount>0&&p.processorCount<6){p.maxParticles=Math.min(p.maxParticles,180);p.maxTraffic=Math.min(p.maxTraffic,10);p.maxPixelRatio=Math.min(p.maxPixelRatio,1)}
 if(p.lowPowerMode){p.maxPixelRatio=Math.min(p.maxPixelRatio,.85);p.maxParticles=Math.floor(p.maxParticles*.6);p.maxTraffic=Math.floor(p.maxTraffic*.7);p.shadows=false}
 if(/serious|critical|severe|shutdown|emergency/i.test(String(p.thermalState))){p.maxPixelRatio=Math.min(p.maxPixelRatio,.8);p.maxParticles=Math.floor(p.maxParticles*.5);p.maxTraffic=Math.floor(p.maxTraffic*.65);p.shadows=false}
 else if(/fair|light|moderate/i.test(String(p.thermalState))){p.maxPixelRatio=Math.min(p.maxPixelRatio,1);p.maxParticles=Math.floor(p.maxParticles*.8)}
 return Object.freeze(p);
}
export function createDevicePerformanceManager(){
 const platform=browserPlatform();
 let profile=Object.freeze({...BASE,platform,maxPixelRatio:platform==='web'?1.15:1.0,shadows:false});
 let initialized=false,pollTimer=null,scanOverride=null,nativeInfo=null,nativeUnavailable=false;
 const listeners=new Set();
 const notify=()=>listeners.forEach(fn=>{try{fn(profile)}catch(error){console.warn('TNR performance listener',error)}});
 const mergeNative=()=>{
  const base=profileFromNative(nativeInfo||{},platform),scan=scanOverride||{};
  return Object.freeze({...base,...scan,family:base.family,benchmarkFamily:scan.family||'unknown',
   maxPixelRatio:Math.min(base.maxPixelRatio,scan.maxPixelRatio??base.maxPixelRatio),
   maxParticles:Math.min(base.maxParticles,scan.maxParticles??base.maxParticles),
   maxTraffic:Math.min(base.maxTraffic,scan.maxTraffic??base.maxTraffic),
   shadows:base.shadows&&scan.shadows!==false,
   thermalState:base.thermalState,lowPowerMode:base.lowPowerMode
  });
 };
 const refresh=async()=>{
  if(platform==='web'||nativeUnavailable||document.visibilityState==='hidden')return profile;
  try{nativeInfo=await NativePerformance.getDeviceProfile()||{};const next=mergeNative();const changed=JSON.stringify(next)!==JSON.stringify(profile);profile=next;if(changed)notify()}
  catch(error){nativeUnavailable=true;console.info('TNR native performance bridge not installed yet; using conservative mobile defaults.',error)}
  return profile;
 };
 return {
  getProfile:()=>profile,
  setScanResults(results){scanOverride={...results};profile=platform!=='web'&&profile.native?mergeNative():Object.freeze({...profile,...scanOverride});notify();return profile},
  onChange(fn){listeners.add(fn);return()=>listeners.delete(fn)},
  async initialize(){
   if(initialized)return profile;
   initialized=true;
   if(platform==='web')return profile;
   await refresh();
   if(!pollTimer)pollTimer=setInterval(refresh,10000);
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh()});
   return profile;
  }
 };
}
