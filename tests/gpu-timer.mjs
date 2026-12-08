import assert from 'node:assert/strict';
import { createGpuTimer } from '../src/gpu-timer.js';
function fakeContext(){
 let active=null,nextId=0;const deleted=[];const ext={TIME_ELAPSED_EXT:0x88bf,GPU_DISJOINT_EXT:0x8fbb};
 const gl={QUERY_RESULT:0x8866,QUERY_RESULT_AVAILABLE:0x8867,
  createQuery(){return{id:++nextId,ended:false,result:4250000};},
  beginQuery(_target,q){active=q;},endQuery(){if(active)active.ended=true;active=null;},
  getExtension(name){return name==='EXT_disjoint_timer_query_webgl2'?ext:null;},
  getParameter(){return false;},
  getQueryParameter(q,key){if(key===this.QUERY_RESULT_AVAILABLE)return q.ended;if(key===this.QUERY_RESULT)return q.result;return null;},
  deleteQuery(q){deleted.push(q.id);}
 };
 return{gl,deleted};
}
const {gl,deleted}=fakeContext(),timer=createGpuTimer(gl);
const invalidCapacityTimer=createGpuTimer(gl,{capacity:Infinity});
assert.doesNotThrow(()=>invalidCapacityTimer.snapshot(),'non-finite timer capacity must not allocate an invalid typed array');
assert.equal(timer.snapshot().supported,true);
assert.equal(timer.beginFrame(),true);assert.equal(timer.endFrame(),true);
let result=timer.snapshot();
assert.equal(result.samples,1);assert.equal(result.p50Ms,4.25);assert.equal(result.p95Ms,4.25);assert.equal(result.pendingQueries,0);
assert.deepEqual(deleted,[1]);
const disabled=createGpuTimer(gl,{enabled:false});
assert.equal(disabled.beginFrame(),false);assert.equal(disabled.snapshot().supported,false);
assert.equal(disabled.snapshot().reason,'disabled-for-software-renderer');
const automated=createGpuTimer(gl,{enabled:false,disabledReason:'disabled-for-automated-browser'});
assert.equal(automated.snapshot().reason,'disabled-for-automated-browser');
const unavailable=createGpuTimer({...gl,getExtension:()=>null});
assert.equal(unavailable.snapshot().supported,false);assert.equal(unavailable.beginFrame(),false);
const disjoint=createGpuTimer({...fakeContext().gl,getParameter:()=>true});
disjoint.beginFrame();disjoint.endFrame();
assert.equal(disjoint.snapshot().samples,0);assert.equal(disjoint.snapshot().reason,'gpu-disjoint-sample-discarded');
timer.dispose();disabled.dispose();automated.dispose();unavailable.dispose();disjoint.dispose();invalidCapacityTimer.dispose();
console.log('GPU TIMER QUERY AVAILABILITY, CONVERSION, DISJOINT AND FALLBACK TESTS PASSED');
