const BASE=Object.freeze({platform:'web',family:'unknown',tier:'mobile-balanced',maxPixelRatio:1.15,targetFps:60,headroomTarget:.15,shadows:false,maxParticles:180,maxTraffic:12,thermalState:'unknown',lowPowerMode:false,native:false});
const tierRank={ 'mobile-efficient':0,'mobile-balanced':1,'mobile-high':2,'mobile-ultra':3 };
const tierSettings={
 'mobile-efficient':{maxPixelRatio:.9,maxParticles:140,maxTraffic:10,shadows:false},
 'mobile-balanced':{maxPixelRatio:1.1,maxParticles:260,maxTraffic:16,shadows:false},
 'mobile-high':{maxPixelRatio:1.35,maxParticles:420,maxTraffic:24,shadows:true},
 'mobile-ultra':{maxPixelRatio:1.5,maxParticles:560,maxTraffic:28,shadows:true}
};
function androidGpuTier(info){
 const gpu=String(info.gpuRenderer||'').toLowerCase();
 const soc=String(info.socModel||info.hardware||'').toLowerCase();
 let tier='mobile-efficient',family='android-unknown-gpu';
 let match;
 if((match=gpu.match(/adreno\s*\(?tm\)?\s*(\d{3})/i))||(match=gpu.match(/adreno\s*(\d{3})/i))){
  const model=Number(match[1]);
  tier=model>=800?'mobile-ultra':model>=730?'mobile-high':model>=710?'mobile-balanced':model>=660?'mobile-high':model>=630?'mobile-balanced':'mobile-efficient';
  family='android-adreno';
 }else if(/immortalis|xclipse\s*9/i.test(gpu)){
  tier='mobile-high';family='android-mali-premium';
 }else if(/mali/i.test(gpu)){
  const g=gpu.match(/mali[- ]?g(\d{2,3})/i),model=g?Number(g[1]):0;
  tier=/g715|g720|g725|g710|g78/i.test(gpu)?'mobile-high':model>=68?'mobile-balanced':'mobile-efficient';
  family='android-mali';
 }else if(/xclipse\s*5/i.test(gpu)){
  tier='mobile-balanced';family='android-xclipse';
 }else if(/snapdragon\s*(?:8\s*(?:gen\s*[2-9]|elite))|dimensity\s*(?:9[0-9]{3}|8[3-9]00)/i.test(soc)){
  tier='mobile-high';family='android-soc-inferred';
 }else if(/snapdragon\s*(?:7\s*\+|8\s*(?:gen\s*1|[0-9]{3}))|dimensity\s*(?:8[0-2]00|7[0-9]00)/i.test(soc)){
  tier='mobile-balanced';family='android-soc-inferred';
 }else if(/sm8750|sm8650|sm8550/i.test(soc)){
  tier='mobile-high';family='android-soc-inferred';
 }
 return {tier,family};
}
function applySafetyCaps(p,info){
 p.thermalState=String(info.thermalStatus||info.thermalState||'unknown').toLowerCase();
 p.lowPowerMode=!!info.powerSaveMode||!!info.lowPowerMode;
 const availableMemory=Number(info.availableMemoryBytes||0);
 p.lowMemory=!!info.lowMemory||(Number.isFinite(availableMemory)&&availableMemory>0&&availableMemory<512*1024**2);
 if(p.lowMemory){p.assetLoadConcurrency=1;p.maxPixelRatio=Math.min(p.maxPixelRatio,.8);p.maxParticles=Math.floor(p.maxParticles*.5);p.maxTraffic=Math.max(6,Math.floor(p.maxTraffic*.65));p.shadows=false;}
 if(p.lowPowerMode){p.assetLoadConcurrency=1;p.maxPixelRatio=Math.min(p.maxPixelRatio,.85);p.maxParticles=Math.floor(p.maxParticles*.6);p.maxTraffic=Math.max(6,Math.floor(p.maxTraffic*.7));p.shadows=false;}
 if(/serious|critical|severe|shutdown|emergency/i.test(p.thermalState)){p.assetLoadConcurrency=1;p.maxPixelRatio=Math.min(p.maxPixelRatio,.8);p.maxParticles=Math.floor(p.maxParticles*.5);p.maxTraffic=Math.max(6,Math.floor(p.maxTraffic*.65));p.shadows=false;}
 else if(/fair|light|moderate/i.test(p.thermalState)){p.maxPixelRatio=Math.min(p.maxPixelRatio,1);p.maxParticles=Math.floor(p.maxParticles*.8);}
}
function applyThermalAndMemory(p,info){
 const totalMemory=Number(info.totalMemoryBytes||0);
 if(totalMemory>0&&totalMemory<4*1024**3)p.tier='mobile-efficient';
 else if(totalMemory>0&&totalMemory<6*1024**3&&tierRank[p.tier]>1)p.tier='mobile-balanced';
 const cores=Number(info.processorCount||0);
 if(cores>0&&cores<6&&tierRank[p.tier]>0)p.tier='mobile-balanced';
 Object.assign(p,tierSettings[p.tier]||tierSettings['mobile-efficient']);
 p.memoryBytes=totalMemory;p.processorCount=cores;p.activeProcessorCount=cores;
 p.assetLoadConcurrency=Math.max(1,Math.min(3,Math.floor((cores||4)/4)));
 applySafetyCaps(p,info);
}
export function profileFromNative(info={},platform='web'){
 const p={...BASE,platform,native:info.native===true};
 if(platform==='ios'){
  const families=Array.isArray(info.metalFamilies)?info.metalFamilies:[],newest=Math.max(0,...families.map(Number));
  if(newest>=9)Object.assign(p,{family:'apple-gpu-9+',tier:'mobile-ultra',maxPixelRatio:1.75,shadows:true,maxParticles:650,maxTraffic:32});
  else if(newest>=8)Object.assign(p,{family:'apple-gpu-8',tier:'mobile-high',maxPixelRatio:1.45,shadows:true,maxParticles:480,maxTraffic:26});
  else if(newest>=7)Object.assign(p,{family:'apple-gpu-7',tier:'mobile-balanced',maxPixelRatio:1.2,shadows:false,maxParticles:300,maxTraffic:18});
  else Object.assign(p,{family:newest?'apple-gpu-legacy':'apple-gpu-unknown',tier:'mobile-efficient',maxPixelRatio:.9,shadows:false,maxParticles:130,maxTraffic:10});
  p.machine=info.machine||'unknown';p.processorCount=Number(info.processorCount||0);p.activeProcessorCount=Number(info.activeProcessorCount||info.processorCount||0);p.memoryBytes=Number(info.physicalMemoryBytes||0);p.assetLoadConcurrency=Math.max(1,Math.min(4,Math.floor((p.activeProcessorCount||2)/2)));p.thermalState=info.thermalState||'unknown';p.lowPowerMode=!!info.lowPowerMode;applySafetyCaps(p,info);
 }else if(platform==='android'){
  const gpu=androidGpuTier(info);
  Object.assign(p,{family:gpu.family,tier:gpu.tier,manufacturer:info.manufacturer||'unknown',model:info.model||'unknown',hardware:info.hardware||'unknown',socModel:info.socModel||'unknown',gpuRenderer:info.gpuRenderer||'unknown',abi:info.abi||'unknown'});
  applyThermalAndMemory(p,info);
 }
 return Object.freeze(p);
}
export { BASE as DEVICE_PROFILE_BASE, androidGpuTier };
