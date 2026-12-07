// Original fictional manufacturers, cosmetic import parts and local prototype championship data.
// All names/emblems are provisional creative candidates, NOT trademark-cleared.
export const VEHICLE_MAKERS = Object.freeze([
 {id:'hoshitsume',name:'Hoshitsume Motors',japanese:'星爪',meaning:'Star Claw',emblem:'orbit',tagline:'Quiet speed beneath the city lights'},
 {id:'tetsukaze',name:'Tetsukaze Automotive',japanese:'鉄風',meaning:'Iron Wind',emblem:'forge',tagline:'Strength shaped by precision'},
 {id:'akatsukaze',name:'Akatsukaze Motor Atelier',japanese:'暁風',meaning:'Dawn Wind',emblem:'horizon',tagline:'The first light belongs to the bold'},
 {id:'raien',name:'Raien Performance',japanese:'雷燕',meaning:'Thunder Swallow',emblem:'bolt',tagline:'A flash across the night'},
 {id:'shiranami',name:'Shiranami Coachworks',japanese:'白波',meaning:'White Wave',emblem:'wave',tagline:'Flow through every corner'},
 {id:'kazetsume',name:'Kazetsume Dynamics',japanese:'風爪',meaning:'Wind Claw',emblem:'wind',tagline:'Built to cut through the air'},
 {id:'yoruha',name:'Yoruha Motor Design',japanese:'夜羽',meaning:'Night Feather',emblem:'eclipse',tagline:'Understated, never ordinary'},
 {id:'mizuhane',name:'Mizuhane Engineering',japanese:'水羽',meaning:'Water Wing',emblem:'crest',tagline:'Calm surface, restless power'}
]);
export const VEHICLE_MAKER_BY_CAR = Object.freeze({
 starter:'hoshitsume',violet:'raien',silver:'shiranami',crimson:'akatsukaze',
 sakura:'kazetsume',volt:'mizuhane',emerald:'tetsukaze',ice:'yoruha'
});
export const IMPORT_PARTS = Object.freeze([
 {id:'sora-forged-18',name:'Sora Forged 18-inch Wheels',maker:'Tetsukaze Forge',country:'Japan',origin:'Osaka, Japan',category:'Forged wheels',price:900,rarity:'UNCOMMON',cosmetic:true,description:'Lightweight multi-spoke finish with a deep satin lip.'},
 {id:'nacht-carbon-hood',name:'Nachtweave Carbon Hood',maker:'Nachtweave Atelier',country:'Germany',origin:'Stuttgart, Germany',category:'Carbon hood',price:1450,rarity:'RARE',cosmetic:true,description:'Exposed diagonal weave and a restrained vent profile.'},
 {id:'rosso-gt-wing',name:'Rosso GT Swan-Neck Wing',maker:'Linea Rossa Lab',country:'Italy',origin:'Modena, Italy',category:'Aero wing',price:1250,rarity:'RARE',cosmetic:true,description:'Sculpted motorsport-inspired silhouette; fictional maker.'},
 {id:'northstar-exhaust',name:'Northstar Titanium Exhaust Tips',maker:'Northstar Fabrication',country:'Sweden',origin:'Gothenburg, Sweden',category:'Exhaust finish',price:700,rarity:'COMMON',cosmetic:true,description:'Blue-violet heat tint with brushed titanium texture.'},
 {id:'crownline-splitter',name:'Crownline Track Splitter',maker:'Crownline Aero Lab',country:'United Kingdom',origin:'Coventry, United Kingdom',category:'Front aero',price:1100,rarity:'UNCOMMON',cosmetic:true,description:'Layered front profile with replaceable end plates.'},
 {id:'pacific-neon-kit',name:'Pacific Ghost Underglow',maker:'Pacific Ghost Studio',country:'United States',origin:'Los Angeles, United States',category:'Lighting',price:650,rarity:'COMMON',cosmetic:true,description:'Soft ice-blue underbody lighting, no performance advantage.'},
 {id:'tsuki-vented-trunk',name:'Tsuki Vented Deck Lid',maker:'Tsuki Metalcraft',country:'Japan',origin:'Nagoya, Japan',category:'Body panel',price:980,rarity:'UNCOMMON',cosmetic:true,description:'Subtle louvres and hand-finished panel seams.'},
 {id:'alpine-monoblock',name:'Alpine Monoblock Wheel Set',maker:'Alpine Form',country:'France',origin:'Annecy, France',category:'Forged wheels',price:1600,rarity:'EPIC',cosmetic:true,description:'Concave monoblock design with a ceramic-silver face.'},
 {id:'black-forest-diffuser',name:'Black Forest Rear Diffuser',maker:'Waldkante Design',country:'Germany',origin:'Freiburg, Germany',category:'Rear aero',price:1350,rarity:'RARE',cosmetic:true,description:'Layered fin geometry and satin graphite finish.'},
 {id:'redline-rally-lamps',name:'Redline Rally Auxiliary Lamps',maker:'Redline Works',country:'Australia',origin:'Melbourne, Australia',category:'Lighting',price:800,rarity:'COMMON',cosmetic:true,description:'Compact amber-white lamp pair for a rally-inspired look.'},
 {id:'jade-silk-wrap',name:'Jade Silk Pearl Wrap',maker:'Jade Silk Studio',country:'South Korea',origin:'Seoul, South Korea',category:'Paint finish',price:1800,rarity:'LEGENDARY',cosmetic:true,description:'Deep green pearl with a fine metallic flake.'},
 {id:'monsoon-rain-visor',name:'Monsoon Rain Visor Set',maker:'Monsoon Design House',country:'India',origin:'Pune, India',category:'Window trim',price:550,rarity:'COMMON',cosmetic:true,description:'Smoked rain guards with a subtle gloss edge.'}
]);
export const HOOD_CRATE_DROPS = Object.freeze([
 {partId:'northstar-exhaust',chance:10,rarity:'COMMON'},
 {partId:'pacific-neon-kit',chance:10,rarity:'COMMON'},
 {partId:'redline-rally-lamps',chance:10,rarity:'COMMON'},
 {partId:'monsoon-rain-visor',chance:10,rarity:'COMMON'},
 {partId:'sora-forged-18',chance:8,rarity:'UNCOMMON'},
 {partId:'crownline-splitter',chance:8,rarity:'UNCOMMON'},
 {partId:'tsuki-vented-trunk',chance:8,rarity:'UNCOMMON'},
 {partId:'nacht-carbon-hood',chance:6,rarity:'RARE'},
 {partId:'rosso-gt-wing',chance:6,rarity:'RARE'},
 {partId:'black-forest-diffuser',chance:6,rarity:'RARE'},
 {partId:'alpine-monoblock',chance:12,rarity:'EPIC'},
 {partId:'jade-silk-wrap',chance:6,rarity:'LEGENDARY'}
]);
export const JAPAN_REGIONS = Object.freeze([
 {id:'hokkaido',name:'Hokkaidō',title:'Northern Crown',courses:['Sapporo','Otaru','Furano']},
 {id:'tohoku',name:'Tōhoku',title:'Snowline Crown',courses:['Sendai','Aomori','Morioka']},
 {id:'kanto',name:'Kantō',title:'Eastern Crown',courses:['Tokyo','Yokohama','Hakone']},
 {id:'chubu',name:'Chūbu',title:'Mountain Crown',courses:['Nagoya','Matsumoto','Shizuoka']},
 {id:'kansai',name:'Kansai',title:'Western Crown',courses:['Kyoto','Osaka','Kobe']},
 {id:'chugoku',name:'Chūgoku',title:'Setouchi Crown',courses:['Hiroshima','Okayama','Tottori']},
 {id:'shikoku',name:'Shikoku',title:'Island Crown',courses:['Matsuyama','Takamatsu','Kōchi']},
 {id:'kyushu',name:'Kyūshū & Okinawa',title:'Southern Crown',courses:['Fukuoka','Kumamoto','Naha']}
]);
export const CHAMPION_RANKS = Object.freeze([
 {min:0,name:'Street Rookie'},
 {min:500,name:'Crew Ace'},
 {min:1500,name:'District King'},
 {min:4000,name:'Regional King'},
 {min:9000,name:'National Night Sovereign'}
]);
export const HOOD_CRATE_COST = 900;
function getUtcWeekStart(now) {
 const monday = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
 return monday;
}
export function getWeeklyParts(now = new Date()) {
 const week = Math.floor(getUtcWeekStart(now).getTime() / 604800000);
 const offset = ((week % IMPORT_PARTS.length) + IMPORT_PARTS.length) % IMPORT_PARTS.length;
 return Array.from({length:4},(_,i)=>IMPORT_PARTS[(offset+i*3)%IMPORT_PARTS.length]);
}
export function getWeeklyReset(now = new Date()) {
 const next = getUtcWeekStart(now);
 next.setUTCDate(next.getUTCDate() + 7);
 return next;
}
export function getHoodCrateOdds() {
 return HOOD_CRATE_DROPS.map(drop=>({...drop,percent:drop.chance}));
}
export function rollHoodCrate(random = Math.random) {
 const sample = Math.min(.999999999,Math.max(0,Number(random())||0))*100;
 let cursor=0;
 for(const drop of HOOD_CRATE_DROPS){cursor+=drop.chance;if(sample<cursor)return {...drop};}
 return {...HOOD_CRATE_DROPS[HOOD_CRATE_DROPS.length-1]};
}
export function getChampionRank(reputation) {
 const score=Math.max(0,Number(reputation)||0);
 return [...CHAMPION_RANKS].reverse().find(rank=>score>=rank.min)||CHAMPION_RANKS[0];
}
export function getRegionById(id) {
 return JAPAN_REGIONS.find(region=>region.id===id)||JAPAN_REGIONS[2];
}
export function getVehicleMaker(carId) {
 const makerId=VEHICLE_MAKER_BY_CAR[carId]||'hoshitsume';
 return VEHICLE_MAKERS.find(maker=>maker.id===makerId)||VEHICLE_MAKERS[0];
}
