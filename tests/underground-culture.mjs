import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
 VEHICLE_MAKERS,VEHICLE_MAKER_BY_CAR,IMPORT_PARTS,HOOD_CRATE_DROPS,
 JAPAN_REGIONS,CHAMPION_RANKS,HOOD_CRATE_COST,getWeeklyParts,getWeeklyReset,
 getHoodCrateOdds,rollHoodCrate,getChampionRank,getVehicleMaker
} from '../src/underground-culture.js';
assert.equal(VEHICLE_MAKERS.length,8);
assert.equal(new Set(VEHICLE_MAKERS.map(x=>x.id)).size,8);
assert.equal(new Set(VEHICLE_MAKERS.map(x=>x.name.toLowerCase())).size,8);
assert.equal(new Set(VEHICLE_MAKERS.map(x=>x.emblem)).size,8,'each fictional manufacturer needs its own emblem design');
assert.ok(!VEHICLE_MAKERS.some(x=>/kurogane|raiko|hoshikage|mizuchi/i.test(x.name)),'screened-out legacy candidates must not return');
assert.ok(VEHICLE_MAKERS.every(x=>x.japanese&&x.meaning&&x.emblem&&x.tagline));
assert.equal(Object.keys(VEHICLE_MAKER_BY_CAR).length,8);
for(const carId of Object.keys(VEHICLE_MAKER_BY_CAR))assert.ok(getVehicleMaker(carId).id);
assert.equal(IMPORT_PARTS.length,20);
assert.ok(IMPORT_PARTS.every(x=>x.cosmetic===true&&x.country&&x.origin&&x.maker));
assert.equal(new Set(IMPORT_PARTS.map(x=>x.id)).size,20,'every imported item needs a unique inventory ID');
assert.ok(new Set(IMPORT_PARTS.map(x=>x.country)).size>=10,'the import catalog should represent multiple countries');
assert.ok(IMPORT_PARTS.every(x=>!/(nissan|toyota|honda|mazda|subaru|mitsubishi|suzuki|bmw|mercedes|porsche|ferrari|lamborghini)/i.test(x.name+' '+x.maker)));
assert.ok(Math.abs(HOOD_CRATE_DROPS.reduce((sum,x)=>sum+x.chance,0)-100)<1e-9,'crate probabilities must total exactly 100%');
assert.ok(HOOD_CRATE_DROPS.every(x=>IMPORT_PARTS.some(p=>p.id===x.partId)));
assert.ok(Math.abs(getHoodCrateOdds().reduce((sum,x)=>sum+x.percent,0)-100)<1e-9,'displayed crate odds must total 100% within floating-point precision');
assert.equal(rollHoodCrate(()=>0).partId,'northstar-exhaust');
assert.equal(rollHoodCrate(()=>.999999).partId,'rotterdam-diffuser');
assert.equal(getWeeklyParts(new Date('2026-12-07T10:00:00Z')).length,6,'weekly showcase should contain six unique parts');
assert.equal(new Set(getWeeklyParts(new Date('2026-12-07T10:00:00Z')).map(x=>x.id)).size,6);
assert.equal(HOOD_CRATE_COST,900);
assert.equal(JAPAN_REGIONS.length,8);
assert.equal(new Set(JAPAN_REGIONS.map(x=>x.id)).size,8);
assert.ok(JAPAN_REGIONS.every(x=>x.title&&x.courses.length>=3));
assert.equal(getChampionRank(0).name,'Street Rookie');
assert.equal(getChampionRank(500).name,'Crew Ace');
assert.equal(getChampionRank(4000).name,'Regional King');
assert.equal(getChampionRank(9000).name,'National Night Sovereign');
const monday=new Date('2026-12-07T10:00:00Z');
assert.deepEqual(getWeeklyParts(monday),getWeeklyParts(new Date('2026-12-07T22:00:00Z')));
assert.notDeepEqual(getWeeklyParts(monday),getWeeklyParts(new Date('2026-12-14T10:00:00Z')));
assert.equal(getWeeklyReset(monday).toISOString(),'2026-12-14T00:00:00.000Z');
// Browser UI assertions were retired with the HTML game entry point. Native UMG integration is gated by Unreal source tests.
const docs=await readFile(new URL('../docs/LEGAL_AND_IP_CLEARANCE.md',import.meta.url),'utf8');
for(const term of ['USPTO','J-PlatPat','WIPO','complete-gacha','qualified counsel','rights ledger'])assert.ok(docs.toLowerCase().includes(term.toLowerCase()),'legal checklist missing '+term);
console.log('UNDERGROUND CULTURE, ODDS, REGIONAL PROGRESSION AND IP-GATE TESTS PASSED');
