export function getOrientedSideRubContact(THREE,player,other){
 player.updateWorldMatrix(true,false);other.updateWorldMatrix(true,false);
 const p=player.getWorldPosition(new THREE.Vector3()),q=other.getWorldPosition(new THREE.Vector3());
 const otherLocal=player.worldToLocal(q.clone());
 const otherForward=other.getWorldDirection(new THREE.Vector3());otherForward.y=0;otherForward.normalize();
 const playerForward=player.getWorldDirection(new THREE.Vector3());playerForward.y=0;playerForward.normalize();
 const playerRight=new THREE.Vector3(1,0,0).applyQuaternion(player.getWorldQuaternion(new THREE.Quaternion()));playerRight.y=0;playerRight.normalize();
 const otherRight=new THREE.Vector3(1,0,0).applyQuaternion(other.getWorldQuaternion(new THREE.Quaternion()));otherRight.y=0;otherRight.normalize();
 const axes=[playerRight,playerForward,otherRight,otherForward],delta=q.clone().sub(p);let minOverlap=Infinity,minAxis=null;
 const aHalf=[1.12,2.32],bHalf=[1.08,2.12];
 for(let i=0;i<axes.length;i++){const axis=axes[i];const aRadius=aHalf[0]*Math.abs(axis.dot(playerRight))+aHalf[1]*Math.abs(axis.dot(playerForward));const bRadius=bHalf[0]*Math.abs(axis.dot(otherRight))+bHalf[1]*Math.abs(axis.dot(otherForward));const overlap=aRadius+bRadius-Math.abs(delta.dot(axis));if(overlap<=0)return null;if(overlap<minOverlap){minOverlap=overlap;minAxis=axis.clone().multiplyScalar(Math.sign(delta.dot(axis))||1);}}
 const sideAxis=Math.abs(minAxis.dot(playerRight))>.72||Math.abs(minAxis.dot(otherRight))>.72;
 if(!sideAxis||minOverlap>.42)return null;
 const midpoint=p.clone().add(q).multiplyScalar(.5);midpoint.y=.82;
 const playerPoint=player.worldToLocal(midpoint.clone());const otherPoint=other.worldToLocal(midpoint.clone());
 const playerSide=Math.sign(otherLocal.x)||1;const playerLocal=other.worldToLocal(p.clone());const otherSide=Math.sign(playerLocal.x)||1;
 playerPoint.x=playerSide*1.02;playerPoint.y=THREE.MathUtils.clamp(playerPoint.y,.48,1.08);playerPoint.z=THREE.MathUtils.clamp(playerPoint.z,-1.55,1.55);
 otherPoint.x=otherSide*1.0;otherPoint.y=THREE.MathUtils.clamp(otherPoint.y,.48,1.08);otherPoint.z=THREE.MathUtils.clamp(otherPoint.z,-1.45,1.45);
 return {overlap:minOverlap,playerPoint:player.localToWorld(playerPoint),otherPoint:other.localToWorld(otherPoint),playerSide,otherSide};
}
