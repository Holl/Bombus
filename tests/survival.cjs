const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const survival = require('queen.survival');
const exposure = require('queen.exposure');
Object.assign(global,{TOWER_POWER_HEAL:400,TOWER_POWER_REPAIR:800,TOWER_OPTIMAL_RANGE:5,
    TOWER_FALLOFF_RANGE:20,TOWER_FALLOFF:0.75});

function contact(id,owner,abilities,x=11) {
    return {id,owner,x,y:10,kind:'creep',capabilities:{attack:0,rangedAttack:0,dismantle:0,
        fatigueRecovery:2,fatigue:0,...abilities}};
}
function fixture(contacts=[contact('a','red',{attack:100})],cover=0) {
    const spawn={type:'spawn',hits:500,hitsMax:500,x:10,y:10};
    const hive={room:'A',byId:{spawn:{kind:'built',record:spawn}},byTile:{'10,10':['spawn']},missing:{}};
    if (cover) {
        hive.byId.r={kind:'built',record:{...spawn,type:'rampart',hits:cover,hitsMax:1000,my:true}};
        hive.byTile['10,10'].push('r');
    }
    const q={realm:{home:{safeMode:{remaining:0}},infrastructure:{tick:10,hive,remotes:{}}},
        colony:{miner:{x:10,y:10,room:'A',role:'harvester',physical:{hits:200,hitsMax:200,layers:[]}}},
        logistics:{tick:10,sources:{}},security:{tick:10,hive:{contacts},remotes:{},
            defense:{tick:10,hive:{contacts:{},towers:{byId:{},complete:true}},remotes:{}},
            sustain:{tick:10,horizon:25,hive:{a:{status:'projected',supported:{eliminatedIn:2}}},remotes:{}}}};
    return q;
}
function report(q) {
    q.security.exposure=exposure.assess(q);
    return survival.assess(q);
}
function tower(q,actions) {
    q.security.defense.hive.towers.byId.t={ready:true,actions,x:12,y:12};
    q.realm.infrastructure.hive.byId.t={kind:'built',record:{type:'tower'}};
}

test('independent loss races distinguish earlier, later and same-tick eliminations',()=>{
    const q=fixture();
    const r=report(q).hive;
    assert.equal(r.bees.miner.scenarios[0].lossRace.result,'sameTick');
    assert.equal(r.structures.spawn.scenarios[0].lossRace.result,'attackerFirst');
    q.security.sustain.hive.a.supported.eliminatedIn=6;
    assert.equal(report(q).hive.structures.spawn.scenarios[0].lossRace.result,'assetFirst');
    q.security.sustain.hive.a.status='deferred';
    assert.equal(report(q).hive.structures.spawn.scenarios[0].lossRace,null);
});
test('same-owner dismantler contributes to the breach but cannot damage the protected Bee',()=>{
    const q=fixture([contact('a','red',{attack:100}),contact('b','red',{dismantle:100})],301);
    const r=report(q).hive;
    assert.equal(r.structures.r.scenarios[0].unassisted.breachIn,2);
    const miner=r.bees.miner.scenarios[0];
    assert.equal(miner.damage,100);
    assert.equal(miner.unassisted.breachIn,2);
    assert.equal(miner.unassisted.lostIn,4);
    assert.equal(miner.lossRace,undefined);
    assert.equal(r.structures.spawn.scenarios[0].unassisted.lostIn,5);
});
test('different owners stay separate and incompatible close actions do not stack',()=>{
    const q=fixture([contact('a','red',{attack:50,dismantle:100,rangedAttack:10}),
        contact('b','blue',{attack:30})]);
    const r=report(q).hive;
    assert.deepEqual(r.structures.spawn.scenarios.map(x=>x.damage),[110,30]);
    assert.deepEqual(r.bees.miner.scenarios.map(x=>x.damage),[60,30]);
});
test('safe mode, movement requirements and long wall forecasts do not imply imminent losses',()=>{
    const q=fixture([contact('a','red',{attack:100}),contact('b','red',{attack:120},12)],1000);
    q.realm.home.safeMode.remaining=22;
    const r=report(q).hive.structures.spawn.scenarios[0];
    assert.equal(r.staticLossIn,37);
    assert.equal(r.unassisted.lostIn,null);
    assert.equal(r.unassisted.shieldRemaining,700);
    assert.equal(r.breachRace.result,'attackerFirst');
    q.security.hive.contacts.shift();
    assert.equal(report(q).hive.bees.miner.movementRequired,true);
});
test('finite healing, armor and tower repairs are separate from focused fire',()=>{
    const q=fixture();
    tower(q,2);
    q.colony.miner.physical.layers=[{below:100,ratio:0.5,heal:0}];
    const r=report(q).hive;
    const miner=r.bees.miner.scenarios[0];
    assert.equal(miner.unassisted.lostIn,3);
    assert.equal(miner.supported.lostIn,5);
    assert.equal(miner.lossRace.result,'attackerFirst');
    const spawn=r.structures.spawn.scenarios[0];
    assert.equal(spawn.supported.lostIn,7);
    assert.equal(spawn.unassisted.lostIn,5);
});
test('unknown hits, incomplete coverage, stale reports and unseen remotes remain explicit',()=>{
    const q=fixture();
    q.security.defense.hive.towers.complete=false;
    q.realm.infrastructure.hive.byId.spawn.record.hits=undefined;
    q.realm.infrastructure.remotes.R={inventory:null,status:'unseen',lastSeen:6};
    const r=report(q);
    assert.equal(r.hive.structures.spawn.scenarios[0].status,'incomplete');
    assert.equal(r.hive.bees.miner.scenarios[0].supported,null);
    assert.equal(r.remotes.R.forecast,null);
    q.security.sustain.tick--;
    assert.equal(survival.assess(q),null);
});
test('large encounters rotate the forecast budget and do not mutate evidence',()=>{
    const q=fixture(Array.from({length:8},(_,i)=>contact('a'+i,'owner'+i,{attack:10})));
    q.security.exposure=exposure.assess(q);
    const before=JSON.stringify(q);
    const statuses=()=>Object.values(survival.assess(q).hive.structures.spawn.scenarios)
        .concat(survival.assess(q).hive.bees.miner.scenarios).map(x=>x.status);
    const first=statuses();
    assert.equal(first.filter(s=>s==='deferred').length,4);
    assert.equal(JSON.stringify(q),before);
    for (const r of [q.security,q.security.exposure,q.security.defense,q.security.sustain,q.realm.infrastructure]) r.tick++;
    const second=statuses();
    assert.ok(first.every((s,i)=>s==='projected'||second[i]==='projected'));
});
