import { registerPlugin } from '@capacitor/core';
import { resolveDeviceProfile } from './device-profile.js';

const NativePerformance = registerPlugin('TNRDevicePerformance');
function browserPlatform(){const ua=navigator.userAgent||'';if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&Number(navigator.maxTouchPoints||0)>1))return'ios';if(/Android/i.test(ua))return'android';return'web'}
export function createDevicePerformanceManager(){
 const platform=browserPlatform();
 let profile=Object.freeze({platform,family:'unknown',tier:'mobile-balanced',maxPixelRatio:platform==='web'?1.15:1.0,targetFps:60,headroomTarget:.15,shadows:false,maxParticles:180,maxTraffic:12,thermalState:'unknown',lowPowerMode:false,native:false});
 let initialized=false,pollTimer=null,scanOverride=null,nativeInfo=null,nativeUnavailable=false,refreshInFlight=null;
 const listeners=new Set();
 const notify=()=>listeners.forEach(fn=>{try{fn(profile)}catch(error){console.warn('TNR performance listener',error)}});
 const mergeNative=()=>{
  const base=resolveDeviceProfile(nativeInfo||{},platform),scan=scanOverride||{};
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
  if(refreshInFlight)return refreshInFlight;
  refreshInFlight=(async()=>{
   try{nativeInfo=await NativePerformance.getDeviceProfile()||{};const next=mergeNative();const changed=JSON.stringify(next)!==JSON.stringify(profile);profile=next;if(changed)notify()}
   catch(error){nativeUnavailable=true;console.info('TNR native performance bridge not installed yet; using conservative mobile defaults.',error)}
   return profile;
  })();
  try{return await refreshInFlight}finally{refreshInFlight=null}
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
