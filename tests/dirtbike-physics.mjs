import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDirtbike } from '../src/dirtbike.js';

const previousDocument=globalThis.document;
const context={
  clearRect(){},fillRect(){},strokeRect(){},fillText(){},
  createLinearGradient(){return {addColorStop(){}}}
};
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return {width:0,height:0,getContext(){return context}}}};
try {
  const scene=new THREE.Scene();
  const bike=createDirtbike(scene,null,null,()=>({platform:'android'}));
  assert.equal(bike.wheels.length,2);
  assert.equal(bike.root.visible,false);
  bike.root.position.set(12,0,-34);bike.update(1/60,{});
  assert.deepEqual(bike.mirrorCamera.position.toArray(),[12,1.35,-34],'local mirror probe must follow the moving dirtbike');
  assert.ok(Math.abs(bike.wheeliePivot.position.y-.5125)<1e-9,'wheelie pivot must sit at the rear axle height');
  assert.ok(Math.abs(bike.wheeliePivot.children[0].position.y+.5125)<1e-9,'model offset must preserve the original rest pose');
  for(const wheel of bike.wheels){
    const details=wheel.children.filter(child=>child.isInstancedMesh);
    assert.equal(details.length,3,'spokes, tread blocks and disc bolts should each use one instanced draw');
    assert.deepEqual(details.map(mesh=>mesh.count).sort((a,b)=>a-b),[12,28,32]);
    const matrix=new THREE.Matrix4();
    for(const mesh of details)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      assert.ok(matrix.elements.every(Number.isFinite),'wheel detail transforms must stay finite');
    }
  }
  for(let i=0;i<90;i++)bike.update(1/60,{wheelie:true,mph:80,steer:.4,roadHeight:.2});
  assert.ok(bike.state.wheelie>0);
  assert.ok(Math.abs(bike.frontWheel.position.y-(.5125+.2+Math.sin(bike.state.wheelie)*2.12))<1e-8);
  assert.ok(Math.abs(bike.frontWheel.position.z+2.12*Math.cos(bike.state.wheelie))<1e-8);
  assert.ok(Math.abs(bike.rearWheel.position.y-.7125)<1e-8,'rear axle must stay grounded during a wheelie');
  const reverseWheelAngle=bike.frontWheel.rotation.x;
  bike.update(1/60,{mph:-36});
  assert.ok(bike.frontWheel.rotation.x>reverseWheelAngle,'front wheel must rotate backward when the dirtbike reverses');
  bike.update(NaN,{wheelie:true,mph:NaN,steer:Infinity,roadHeight:NaN});
  assert.ok([bike.state.wheelie,bike.state.wheelieVelocity,bike.frontWheel.position.y,bike.frontWheel.position.z,bike.root.rotation.z].every(Number.isFinite));
  bike.drawDisplay(NaN,NaN,null);
  bike.setOutfit({bike:0x123456,helmet:0xabcdef});
  const renderCalls=[];
  const fakeRenderer={xr:{enabled:true},getRenderTarget(){return null},setRenderTarget(target,face){renderCalls.push({kind:'target',face,xr:this.xr.enabled})},render(scene,camera){renderCalls.push({kind:'render',camera,rootVisible:bike2.root.visible,xr:this.xr.enabled})}};
  const bike2=createDirtbike(new THREE.Scene(),null,fakeRenderer,()=>({platform:'android'}));
  bike2.root.visible=true;
  for(let i=0;i<11;i++)bike2.update(1/60,{});
  assert.equal(renderCalls.filter(call=>call.kind==='render').length,0,'mirror probe must not render all six faces on every frame');
  bike2.update(1/60,{});
  assert.equal(renderCalls.filter(call=>call.kind==='render').length,1,'one cubemap face should render on the scheduled frame');
  assert.equal(renderCalls.find(call=>call.kind==='render').rootVisible,false,'bike must be hidden while capturing its own reflection');
  assert.equal(renderCalls.find(call=>call.kind==='render').xr,false,'XR must be disabled during cubemap capture');
  assert.equal(bike2.root.visible,true);assert.equal(fakeRenderer.xr.enabled,true);
  for(let i=0;i<24;i++)bike2.update(1/60,{reflectionHeadroom:false});
  assert.equal(renderCalls.filter(call=>call.kind==='render').length,1,'dirtbike mirror capture must pause when frame headroom is exhausted');
  const throwingRenderer={xr:{enabled:true},getRenderTarget(){return null},setRenderTarget(){},render(){throw new Error('simulated context loss')}};
  const bike3=createDirtbike(new THREE.Scene(),null,throwingRenderer,()=>({platform:'android'}));
  bike3.root.visible=true;
  for(let i=0;i<11;i++)bike3.update(1/60,{});
  assert.throws(()=>bike3.update(1/60,{}),/simulated context loss/);
  assert.equal(bike3.root.visible,true,'bike visibility must be restored after reflection capture errors');
  assert.equal(throwingRenderer.xr.enabled,true,'XR state must be restored after reflection capture errors');
  console.log('DIRTBIKE PIVOT, INSTANCED WHEELS AND INPUT SANITIZATION TESTS PASSED');
} finally {
  if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
}
