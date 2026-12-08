const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const STORAGE_KEY='tnr-hardware-scan-v1';

async function gpuBenchmark(){
  if(navigator.webdriver===true)
    return {gpuMs:null,webgl:false,webgl2:false,softwareRenderer:true,rendererName:'Automated/headless browser; physical GPU performance is not representative',measurement:'skipped-automated-browser'};
  try{
    const live=window.__tnrDiagnostics?.().performanceSystems;
    const liveRenderer=String(live?.rendererName||'');
    if(live?.softwareRenderer||/swiftshader|llvmpipe|software rasterizer|software renderer/i.test(liveRenderer))
      return {gpuMs:null,webgl:true,webgl2:false,softwareRenderer:true,rendererName:liveRenderer||'Software renderer reported by the game',measurement:'skipped-software-renderer'};
  }catch{}
  const canvas=document.createElement('canvas');canvas.width=160;canvas.height=160;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})||canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)return {gpuMs:null,webgl:false,webgl2:false};
  const webgl2=typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext;
  // Software rasterizers (SwiftShader/llvmpipe) make a synthetic GPU score misleading
  // and can stall when the game already owns a busy WebGL context. Detect and skip them.
  const debugInfo=gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName=String((debugInfo&&gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))||gl.getParameter(gl.RENDERER)||'');
  if(/swiftshader|llvmpipe|software rasterizer|software renderer/i.test(rendererName)){
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {gpuMs:null,webgl:true,webgl2,softwareRenderer:true,rendererName,measurement:'skipped-software-renderer'};
  }
  const vs=webgl2?'#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}':'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
  const fs=webgl2?'#version 300 es\nprecision highp float;out vec4 c;void main(){vec2 uv=gl_FragCoord.xy/160.0;float v=uv.x+uv.y;for(int i=0;i<5;i++){v=sin(v*1.37+float(i));}c=vec4(abs(v)*0.25+0.15,0.35,0.7,1.0);}':'precision highp float;void main(){vec2 uv=gl_FragCoord.xy/160.0;float v=uv.x+uv.y;for(int i=0;i<5;i++){v=sin(v*1.37+float(i));}gl_FragColor=vec4(abs(v)*0.25+0.15,0.35,0.7,1.0);}';
  const compile=(type,source)=>{
    const shader=gl.createShader(type);
    if(!shader)throw new Error('shader allocation failed');
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(shader)||'shader compile failed';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  };
  let program=null,buffer=null,vertexShader=null,fragmentShader=null;
  try{
    program=gl.createProgram();
    if(!program)throw new Error('program allocation failed');
    vertexShader=compile(gl.VERTEX_SHADER,vs);
    fragmentShader=compile(gl.FRAGMENT_SHADER,fs);
    gl.attachShader(program,vertexShader);gl.attachShader(program,fragmentShader);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'program link failed');
    gl.useProgram(program);buffer=gl.createBuffer();
    if(!buffer)throw new Error('benchmark buffer allocation failed');
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const location=gl.getAttribLocation(program,'p');
    if(location<0)throw new Error('benchmark vertex attribute is unavailable');
    gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0);gl.viewport(0,0,160,160);gl.disable(gl.DITHER);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.finish();
    // Split the benchmark into short batches so a rescan never freezes input or the game loop.
    let gpuMs=0;
    for(let batch=0;batch<4;batch++){
      const batchStart=performance.now();for(let draw=0;draw<2;draw++)gl.drawArrays(gl.TRIANGLES,0,3);gl.finish();gpuMs+=performance.now()-batchStart;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return {gpuMs:Number(gpuMs.toFixed(2)),webgl:true,webgl2,softwareRenderer:false,rendererName,measurement:'gl.finish-wall-time-including-driver-overhead'};
  }catch(error){
    return {gpuMs:null,webgl:true,webgl2,softwareRenderer:false,rendererName,benchmarkError:String(error)}
  }finally{
    if(buffer)gl.deleteBuffer(buffer);
    if(program)gl.deleteProgram(program);
    if(vertexShader)gl.deleteShader(vertexShader);
    if(fragmentShader)gl.deleteShader(fragmentShader);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
async function cpuBenchmark(){
  const start=performance.now(),deadline=start+48;let n=0,value=.123;
  // Yield every ~6 ms so a rescan cannot monopolize the UI thread.
  while(performance.now()<deadline){
    const batchEnd=Math.min(deadline,performance.now()+6);
    do{for(let i=0;i<240;i++){value=Math.sin(value+Math.sqrt(i+1)*.0007);n++}}while(performance.now()<batchEnd);
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  const elapsed=Math.max(1,performance.now()-start);
  return {cpuOpsPerSecond:Math.round(n*1000/elapsed),cpuMs:Number(elapsed.toFixed(2)),checksum:Number(value.toFixed(5))};
}

function classify(score){if(score<30)return 'LOW';if(score<43)return 'MEDIUM';if(score<59)return 'HIGH';if(score<76)return 'VERY HIGH';return 'ULTIMATE'}

async function performHardwareScan({devicePerformance,force=false}={}){
  const previous=getSavedHardwareScan();
  if(previous&&!force)return {...previous,cached:true};
  const started=performance.now();let nativeProfile={};
  try{await Promise.race([devicePerformance?.initialize?.()??Promise.resolve(),new Promise(resolve=>setTimeout(resolve,1800))]);nativeProfile=devicePerformance?.getProfile?.()||{}}catch{}
  const gl=await gpuBenchmark(),cpu=await cpuBenchmark();
  const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
  const memoryGb=Number(navigator.deviceMemory)||(Number(nativeProfile.memoryBytes)>0?Number(nativeProfile.memoryBytes)/1e9:0),cores=Number(nativeProfile.processorCount)||Number(navigator.hardwareConcurrency)||2;
  const gpuScore=gl.gpuMs==null?null:clamp(100*Math.pow(16/(gl.gpuMs+8),.65),12,100);
  const cpuScore=clamp(18+Math.log2(cpu.cpuOpsPerSecond/350000+1)*12,18,100);
  const memoryScore=memoryGb?clamp(memoryGb*10,20,100):55;
  const recognizedNative=!!nativeProfile.native&&!/(unknown|generic|legacy)/i.test(String(nativeProfile.family||''));
  const nativeScore=recognizedNative?({'mobile-ultra':96,'mobile-high':80,'mobile-balanced':62,'mobile-efficient':38}[nativeProfile.tier]??null):null;
  // Never substitute a made-up GPU score when automation, software rendering,
  // or missing timer support prevents a real benchmark. Reweight only the
  // available CPU/memory signals and label the resulting profile accordingly.
  const measuredScore=gpuScore==null?cpuScore*.8+memoryScore*.2:gpuScore*.68+cpuScore*.24+memoryScore*.08;
  const score=clamp(nativeScore==null?measuredScore:measuredScore*.72+nativeScore*.28,10,100);
  const recommendedPreset=classify(score),lowPower=!!nativeProfile.lowPowerMode;
  const thermal=String(nativeProfile.thermalState||'unknown').toLowerCase();
  let maxPixelRatio=mobile?(score<30?.82:score<43?.95:score<59?1.1:score<76?1.35:1.7):(score<30?.9:score<43?1.1:score<59?1.4:score<76?1.75:2.1);
  let maxParticles=mobile?(score<30?120:score<43?180:score<59?260:score<76?380:520):(score<30?160:score<43?240:score<59?360:score<76?500:650);
  let maxTraffic=mobile?(score<30?8:score<43?10:score<59?14:18):(score<30?10:score<43?12:score<59?14:score<76?16:18);
  if(lowPower||/serious|critical|severe|shutdown|emergency/.test(thermal)){maxPixelRatio=Math.min(maxPixelRatio,.85);maxParticles=Math.floor(maxParticles*.55);maxTraffic=Math.max(6,Math.floor(maxTraffic*.65))}
  else if(/fair|light|moderate/.test(thermal)){maxPixelRatio=Math.min(maxPixelRatio,1.1);maxParticles=Math.floor(maxParticles*.8)}
  const profile={
    platform:nativeProfile.platform||(mobile?(/Android/i.test(navigator.userAgent)?'android':'ios'):'web'),
    tier:score>=78?'mobile-ultra':score>=62?'mobile-high':score>=43?'mobile-balanced':'mobile-efficient',
    family:gpuScore==null?(gl.webgl?'webgl-unbenchmarked':'gpu-unavailable'):(gl.webgl2?'webgl2-benchmarked':'webgl-benchmarked'),
    benchmarkScore:Number(score.toFixed(1)),gpuScore:gpuScore==null?null:Number(gpuScore.toFixed(1)),cpuScore:Number(cpuScore.toFixed(1)),
    maxPixelRatio,maxParticles,maxTraffic,maxShadowMap:score<43?1024:score<60?1536:score<78?2048:3072,shadows:score>=57&&!lowPower&&!/serious|critical|severe/.test(thermal),
    targetFps:60,headroomTarget:.15,lowPowerMode:lowPower,thermalState:thermal,native:!!nativeProfile.native
  };
  try{devicePerformance?.setScanResults?.(profile)}catch{}
  const result={
    version:1,completedAt:new Date().toISOString(),cached:false,score:Number(score.toFixed(1)),
    recommendedPreset,platform:profile.platform,profile,
    metrics:{gpuMs:gl.gpuMs,cpuOpsPerSecond:cpu.cpuOpsPerSecond,memoryGb:memoryGb||null,logicalCores:cores,
      screen:screen.width+'×'+screen.height,devicePixelRatio:Number(devicePixelRatio.toFixed(2)),
      webgl:gl.webgl,webgl2:gl.webgl2,lowPowerMode:lowPower,thermalState:thermal,
      elapsedMs:Math.round(performance.now()-started),benchmarkNote:gl.softwareRenderer?'Software or automated renderer detected; GPU benchmark skipped to avoid misleading results':gl.gpuMs==null?'GPU benchmark unavailable; conservative fallback used':'Short GPU workload completion wall-time; includes driver/CPU overhead and is not isolated GPU execution time',gpuMeasurement:gl.measurement||'unavailable',gpuRenderer:gl.rendererName||'Not exposed',softwareRenderer:!!gl.softwareRenderer}
  };
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(result))}catch{}
  return result;
}

let activeHardwareScan=null;
export function runFirstLaunchHardwareScan(options={}){
  if(activeHardwareScan)return activeHardwareScan;
  activeHardwareScan=performHardwareScan(options).finally(()=>{activeHardwareScan=null});
  return activeHardwareScan;
}

export function getSavedHardwareScan(){
  try {
    const result=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    if(!result||typeof result!=='object'||Array.isArray(result)||result.version!==1||
      !result.profile||typeof result.profile!=='object'||Array.isArray(result.profile)||
      !result.metrics||typeof result.metrics!=='object'||Array.isArray(result.metrics)||
      !Number.isFinite(result.score))return null;
    const finiteOrNull=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
    const logicalCores=finiteOrNull(result.metrics.logicalCores);
    const metrics={
      ...result.metrics,
      gpuMs:finiteOrNull(result.metrics.gpuMs),
      memoryGb:finiteOrNull(result.metrics.memoryGb),
      logicalCores:logicalCores===null?null:Math.max(1,Math.floor(logicalCores)),
      screen:typeof result.metrics.screen==='string'?result.metrics.screen:'unknown'
    };
    const allowed=['LOW','MEDIUM','HIGH','VERY HIGH','ULTIMATE'];
    return {...result,metrics,recommendedPreset:allowed.includes(result.recommendedPreset)?result.recommendedPreset:classify(result.score)};
  } catch {
    return null;
  }
}
export function clearSavedHardwareScan(){try{localStorage.removeItem(STORAGE_KEY)}catch{}}
