const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const readiness = require('queen.readiness');
const {assess} = require('../queen.defense');
Object.assign(global,{TOWER_ENERGY_COST:10,TOWER_POWER_ATTACK:600,TOWER_POWER_HEAL:400,
    TOWER_POWER_REPAIR:800,TOWER_OPTIMAL_RANGE:5,TOWER_FALLOFF_RANGE:20,TOWER_FALLOFF:0.75,
    PWR_OPERATE_TOWER:3,PWR_DISRUPT_TOWER:10,POWER_INFO:{3:{effect:[1.1]},10:{effect:[0.9]}}});

function inventory(room,records) {
    const byId={}, byType={};
    for (const [id,record] of Object.entries(records)) {
        const type=record.type || 'tower';
        const group=byType[type] ||= {built:0,structureIds:[]};
        group.built++;
        group.structureIds.push(id);
        byId[id]={record};
    }
    return {room,byId,byType,missing:{type:0}};
}
const tower=(energy,x=5)=>({my:true,active:true,energy,x,y:5});
function fixture(records) {
    return {realm:{home:{safeMode:{remaining:0,charges:1,cooldown:12}},remotes:{},
        infrastructure:{tick:42,hive:inventory('A',records),remotes:{}}},
        colony:{},composition:{byLocation:{}},security:{tick:42,remotes:{},hive:{contacts:[
            {id:'near',x:10,y:10},{id:'mid',x:15,y:6},{id:'edge',x:5,y:49}]}}};
}

test('endurance counts whole actions independently and excludes inactive and empty towers',()=>{
    const q=fixture({a:tower(29),b:tower(105),c:tower(9),d:{...tower(500),active:false}});
    const before=JSON.stringify(q);
    const {towers:t,safeMode}=assess(q).hive;
    assert.equal(JSON.stringify(q),before);
    assert.equal(t.ready,2);
    assert.equal(t.actions,12);
    assert.equal(t.fullVolleyTicks,2);
    assert.equal(t.lastTowerTicks,10);
    assert.equal(t.energyPerVolley,20);
    assert.deepEqual(t.peak,{attack:1200,heal:800,repair:1600});
    assert.equal(safeMode.cooldown,12);
});
test('Chebyshev range, falloff cap, active modifiers and independent rounding',()=>{
    const q=fixture({a:tower(100)});
    const c=assess(q).hive.contacts;
    assert.deepEqual([c.near.towerAttack,c.mid.towerAttack,c.edge.towerAttack],[600,450,150]);
    q.realm.infrastructure.hive.byId.a.record.effects=[{effect:3,level:1,ticksRemaining:1},
        {effect:10,level:1,ticksRemaining:2},{effect:3,level:1,ticksRemaining:0}];
    assert.equal(assess(q).hive.contacts.mid.towerAttack,445);
});
test('local combat ranges, wounded Bee healing and fortification health are separate',()=>{
    const q=fixture({a:tower(100),r:{type:'rampart',hits:80},s:{type:'rampart',hits:30}});
    const capabilities={attack:30,rangedAttack:10,repair:100,heal:12,rangedHeal:4};
    q.composition.byLocation.A={spawned:1,damaged:1,unassessed:0,capabilities};
    q.colony.guard={room:'A',x:10,y:9,physical:{hits:50,hitsMax:100,capabilities}};
    q.colony.away={...q.colony.guard,room:'R'};
    q.security.hive.contacts.push({id:'three',x:13,y:9});
    const r=assess(q).hive;
    assert.deepEqual(r.contacts.near,{towerAttack:600,melee:30,ranged:10});
    assert.equal(r.contacts.three.melee,0);
    assert.equal(r.contacts.three.ranged,10);
    assert.equal(r.contacts.mid.ranged,0);
    assert.deepEqual(r.wounded,{guard:{missing:50,towerHeal:400}});
    assert.equal(r.bees.heal,12);
    assert.equal(r.barriers.rampart.weakestHits,30);
});
test('missing evidence, unseen remotes and stale reports stay distinct from zero coverage',()=>{
    const q=fixture({a:tower(undefined)});
    q.realm.infrastructure.remotes={R:{status:'visible',inventory:inventory('R',{})},
        U:{status:'unseen',lastSeen:40,inventory:null}};
    q.realm.remotes.R={observation:{safeMode:null}};
    q.security.remotes.R=q.security.hive;
    const r=assess(q);
    assert.equal(r.hive.contacts.near.towerAttack,null);
    assert.equal(r.hive.towers.complete,false);
    assert.equal(r.remotes.R.capabilities.contacts.near.towerAttack,0);
    assert.equal(r.remotes.U.capabilities,null);
    q.security.tick--;
    assert.equal(assess(q),null);
});

function review(q) {
    q.security.defense=assess(q);
    return readiness.assess(q);
}
test('readiness separates exhaustion stages, refill timing, inactive and underfunded towers',()=>{
    const q=fixture({a:tower(29),b:tower(105),c:tower(9),d:{...tower(500),active:false}});
    const r=review(q).hive.battery;
    assert.deepEqual(r.stages.map(s=>[s.start,s.end,s.active,s.energyPerTick,s.peak.attack]),
        [[0,2,2,20,1200],[2,10,1,10,600]]);
    assert.deepEqual(r.inactive,['d']);
    assert.deepEqual(r.empty,['c']);
    assert.equal(r.restoreEnergy,1);
    assert.deepEqual(r.sustain,{ticks:10,energy:71,refill:{a:{energy:71,firstNeededIn:2}}});
    assert.equal(r.outages.a.fullVolleyTicks,10);
    assert.equal(r.outages.b.fullVolleyTicks,2);
});
test('temporary disruption expires independently of energy depletion',()=>{
    const q=fixture({powered:{...tower(40),effects:[{effect:10,level:1,ticksRemaining:2}]}});
    const r=review(q).hive.battery;
    assert.deepEqual(r.stages.map(s=>[s.start,s.end,s.peak.repair]),[[0,2,720],[2,4,800]]);
    assert.equal(r.outages.powered.peak.attack,0);
    assert.equal(r.outages.powered.weakest,null);
});
test('asset coverage and independent tower outages use actual distances',()=>{
    const q=fixture({left:tower(100,5),right:tower(100,25),spawn:{type:'spawn',x:45,y:5}});
    const b=review(q).hive.battery;
    assert.deepEqual(b.coverage.weakest,{id:'spawn',type:'spawn',attack:300,repair:400});
    assert.deepEqual(b.outages.left.weakest,{id:'spawn',attack:150});
    assert.equal(b.outages.right.peak.heal,400);
});
test('peaceful reports reuse tower calculations while refreshing other evidence and invalidating changes',()=>{
    const q=fixture({stable:tower(100)});
    const r=review(q).hive;
    function next(n) {
        q.security.tick=q.realm.infrastructure.tick=n;
        return review(q).hive.battery;
    }
    assert.equal(next(43),r.battery);
    q.realm.infrastructure.hive.byId.stable.record.energy=90;
    assert.equal(next(44).lastTowerTicks,9);
    assert.equal(r.battery.lastTowerTicks,10);
    assert.equal(next(144).calculated,144);
    q.realm.infrastructure.hive.byId.stable.record.energy=undefined;
    assert.equal(next(145),null);
    q.security.tick++;
    assert.equal(readiness.assess(q),null);
});
test('readiness preserves unknown vision and distinguishes a visible room without towers',()=>{
    const q=fixture({});
    q.realm.infrastructure.remotes.U={status:'unseen',lastSeen:40,inventory:null};
    const r=review(q);
    assert.equal(r.remotes.U.readiness,null);
    assert.deepEqual(r.hive.battery.stages,[]);
    assert.equal(r.hive.battery.energy,0);
});
