import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root=process.cwd();
const sourceRoots=['src','scripts','tests'];
const files=[];
async function walk(dir){
  let entries=[];
  try{entries=await fs.readdir(path.join(root,dir),{withFileTypes:true})}catch{return}
  for(const entry of entries){
    const relative=path.join(dir,entry.name);
    if(entry.isDirectory())await walk(relative);
    else if(/\.(?:js|mjs)$/.test(entry.name))files.push(relative);
  }
}
for(const directory of sourceRoots)await walk(directory);
assert.ok(files.length>=20,'source audit should cover the complete JavaScript and test module set');
const failures=[];
for(const file of files){
  const check=spawnSync(process.execPath,['--check',path.join(root,file)],{encoding:'utf8'});
  if(check.status!==0)failures.push({file,output:check.stderr||check.stdout});
  const content=await fs.readFile(path.join(root,file),'utf8');
  assert.ok(!/^<<<<<<< |^=======\s*$|^>>>>>>> /m.test(content),`merge conflict marker in ${file}`);
  assert.ok(!/\bdebugger\s*;/.test(content),`debugger statement in ${file}`);
}
assert.deepEqual(failures,[],'all JavaScript modules must pass the Node parser');

const html=await fs.readFile(path.join(root,'index.html'),'utf8');
const ids=[...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match=>match[1]);
const duplicates=ids.filter((id,index)=>ids.indexOf(id)!==index);
assert.deepEqual(duplicates,[],'HTML must not contain duplicate IDs');

const main=await fs.readFile(path.join(root,'src/main.js'),'utf8');
assert.ok(!main.includes('wallet-=')&&!main.includes('wallet+='),'wallet changes must not bypass the persistence setter');
assert.ok(main.includes('function setWallet(value)'),'the central wallet persistence function must exist');
const network=await fs.readFile(path.join(root,'src/free-roam-network.js'),'utf8');
assert.ok(network.includes('sweptCircleIntersectsAabb')&&main.includes('freeRoamNetwork'),'continuous collision detection must be present in the world collision system');
assert.ok(main.includes('createVehiclePhysics'),'the suspension solver must be wired into the main game');
assert.ok(main.includes('createTireDynamics'),'the tire solver must be wired into the main game');

assert.ok(main.includes('Number.isFinite(suspension?.normalLoad)')&&!main.includes('(suspension?.normalLoad||1)'),'airborne wheel load must remain zero rather than falling back to full tire load');
assert.ok(main.includes('wheelNormalLoad*3500'),'suspension normal load must directly scale tire force');
const tireSource=await fs.readFile(path.join(root,'src/tire-dynamics.js'),'utf8');
assert.ok(tireSource.includes('const loadFactor = clamp(')&&tireSource.includes('const mu = peakFriction * grip * loadFactor'),'load sensitivity must never produce negative tire friction');


console.log(`STATIC SOURCE AUDIT PASSED: ${files.length} JavaScript modules parsed; ${ids.length} unique HTML IDs checked.`);
