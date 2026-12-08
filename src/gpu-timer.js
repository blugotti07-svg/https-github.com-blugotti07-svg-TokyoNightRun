const DEFAULT_CAPACITY=120,MAX_PENDING_QUERIES=8;
function summarize(samples,count){
 const ordered=Array.from(samples.subarray(0,Math.min(samples.length,count))).sort((a,b)=>a-b);
 const percentile=f=>ordered.length?ordered[Math.min(ordered.length-1,Math.max(0,Math.ceil(ordered.length*f)-1))]:0;
 const mean=ordered.length?ordered.reduce((s,v)=>s+v,0)/ordered.length:0;
 return{samples:ordered.length,p50Ms:Number(percentile(.5).toFixed(3)),p95Ms:Number(percentile(.95).toFixed(3)),p99Ms:Number(percentile(.99).toFixed(3)),meanMs:Number(mean.toFixed(3)),worstMs:Number((ordered.at(-1)||0).toFixed(3))};
}
/** Async WebGL2 GPU execution timer; independent from CPU submission and RAF intervals. */
export function createGpuTimer(gl,{capacity=DEFAULT_CAPACITY,enabled=true,disabledReason='disabled-for-software-renderer'}={}){
 const requestedCapacity=Number(capacity);
 const size=Math.max(30,Math.min(3600,Math.floor(Number.isFinite(requestedCapacity)&&requestedCapacity>0?requestedCapacity:DEFAULT_CAPACITY))),samples=new Float32Array(size);
 let sampleCount=0,sampleIndex=0,pending=[],activeQuery=null,supported=false;
 let reason=enabled?'timer-query-unavailable':disabledReason,extension=null;
 if(enabled&&gl&&typeof gl.createQuery==='function'&&typeof gl.beginQuery==='function'&&typeof gl.endQuery==='function'){
  try{extension=gl.getExtension('EXT_disjoint_timer_query_webgl2');supported=!!extension;if(supported)reason=null;}catch{supported=false;}
 }
 function poll(){
  if(!supported||!pending.length)return;
  let disjoint=false;try{disjoint=!!gl.getParameter(extension.GPU_DISJOINT_EXT);}catch{reason='context-unavailable';return;}
  if(disjoint){for(const q of pending){try{gl.deleteQuery(q);}catch{}}pending=[];reason='gpu-disjoint-sample-discarded';return;}
  const remaining=[];
  for(const q of pending){try{
   if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){remaining.push(q);continue;}
   const ns=Number(gl.getQueryParameter(q,gl.QUERY_RESULT));
   if(Number.isFinite(ns)&&ns>0){samples[sampleIndex]=ns/1e6;sampleIndex=(sampleIndex+1)%size;sampleCount=Math.min(size,sampleCount+1);}
   gl.deleteQuery(q);
  }catch{try{gl.deleteQuery(q);}catch{}}}
  pending=remaining;if(reason==='gpu-disjoint-sample-discarded')reason=null;
 }
 function beginFrame(){
  poll();if(!supported||activeQuery||pending.length>=MAX_PENDING_QUERIES)return false;
  let query=null;
  try{query=gl.createQuery();if(!query)return false;gl.beginQuery(extension.TIME_ELAPSED_EXT,query);activeQuery=query;return true;}
  catch{if(query){try{gl.deleteQuery(query);}catch{}}activeQuery=null;reason='query-start-failed';return false;}
 }
 function endFrame(){
  if(!activeQuery)return false;const q=activeQuery;activeQuery=null;
  try{gl.endQuery(extension.TIME_ELAPSED_EXT);pending.push(q);return true;}
  catch{try{gl.deleteQuery(q);}catch{}reason='query-end-failed';return false;}
 }
 function snapshot(){poll();return{supported,reason,source:supported?'EXT_disjoint_timer_query_webgl2':'unavailable',pendingQueries:pending.length,...summarize(samples,sampleCount)};}
 function dispose(){
  if(activeQuery){try{gl.endQuery(extension.TIME_ELAPSED_EXT);}catch{}try{gl.deleteQuery(activeQuery);}catch{}activeQuery=null;}
  for(const q of pending){try{gl.deleteQuery(q);}catch{}}pending=[];
 }
 return Object.freeze({beginFrame,endFrame,snapshot,dispose});
}
