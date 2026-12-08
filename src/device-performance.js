import { registerPlugin } from '@capacitor/core';
import { profileFromNative } from './device-profile-policy.js';
const NativePerformance=registerPlugin('TNRDevicePerformance');
function browserPlatform(){
 const ua=navigator.userAgent||'';
 if(/iPhone|iPad|iPod/i.test(ua))return'ios';
 if(/Android/i.test(ua))return'android';
 return'web';
}
export function createDevicePerformanceManager(){
 const platform=browserPlatform();
 let gpuRenderer='',nativeInfo={},profile=profileFromNative({},platform);
 let initialized=false,pollTimer=null,refreshing=null,scanOverride=null,visibilityHandler=null;
 const listeners=new Set();
 const notify=()=>listeners.forEach(fn=>{try{fn(profile)}catch(error){console.warn('TNR performance listener',error)}});
 const mergeNative=()=>{
  const base=profileFromNative({...nativeInfo,gpuRenderer:gpuRenderer||nativeInfo.gpuRenderer||''},platform);
  if(!scanOverride)return base;
  const scan=scanOverride,rank={'mobile-efficient':0,'mobile-balanced':1,'mobile-high':2,'mobile-ultra':3};
  const scanTier=rank[scan.tier]===undefined?base.tier:scan.tier;
  const tier=rank[scanTier]<rank[base.tier]?scanTier:base.tier;
  return Object.freeze({...base,...scan,family:base.family,benchmarkFamily:scan.family||'unknown',tier,
   maxPixelRatio:Math.min(base.maxPixelRatio,Number(scan.maxPixelRatio)||base.maxPixelRatio),
   maxParticles:Math.min(base.maxParticles,Number(scan.maxParticles)||base.maxParticles),
   maxTraffic:Math.min(base.maxTraffic,Number(scan.maxTraffic)||base.maxTraffic),
   shadows:base.shadows&&scan.shadows!==false,
   thermalState:base.thermalState,lowPowerMode:base.lowPowerMode,lowMemory:base.lowMemory,native:base.native,platform:base.platform
  });
 };
 const refresh=async()=>{
  if(platform==='web'||document.visibilityState==='hidden')return profile;
  if(refreshing)return refreshing;
  refreshing=(async()=>{
   try{const info=await NativePerformance.getDeviceProfile();nativeInfo={...(info||{}),native:true};profile=mergeNative();notify();}
   catch(error){profile=mergeNative();notify();console.info('TNR native performance bridge unavailable; using renderer-aware conservative defaults.',error);}
   return profile;
  })().finally(()=>{refreshing=null});
  return refreshing;
 };
 return{
  getProfile:()=>profile,
  setGpuRenderer(value){gpuRenderer=String(value||'');profile=mergeNative();notify();return profile;},
  setScanResults(results){
   scanOverride={...results};
   profile=platform!=='web'||nativeInfo.native?mergeNative():Object.freeze({...profile,...scanOverride,benchmarkFamily:scanOverride.family||'unknown'});
   notify();return profile;
  },
  onChange(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  async initialize(){
   if(initialized)return profile;
   initialized=true;if(platform==='web')return profile;
   await refresh();if(!pollTimer)pollTimer=setInterval(refresh,5000);
   visibilityHandler=()=>{if(document.visibilityState==='visible')refresh();};
   document.addEventListener('visibilitychange',visibilityHandler);
   return profile;
  },
  dispose(){
   if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
   if(visibilityHandler){document.removeEventListener('visibilitychange',visibilityHandler);visibilityHandler=null;}
   listeners.clear();initialized=false;
  }
 };
}
