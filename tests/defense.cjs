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

const severity = require('queen.threatSeverity');
const safeguards = require('queen.protections');
const {commands} = require('empress.dispatches');
function realm(records,contacts=[]) {
    const q = fixture(records);
    q.name = 'A';
    q.hive = {spawns:['one']};
    q.security.hive = {status:contacts.length?'present':'clear',contacts,tactics:[]};
    q.security.readiness = review(q);
    q.security.sustain = {tick:42,horizon:25,hive:{},remotes:{}};
    q.security.exposure = {tick:42,hive:{structures:{},unassessed:[],unlocated:[]},remotes:{}};
    q.security.survival = {tick:42,horizon:25,hive:{structures:{},bees:{}},remotes:{}};
    q.economicHealth = {tick:42,status:'surplus'};
    q.priorityCandidates = {tick:42,queen:'A',items:[]};
    return q;
}
function protect(q) {
    q.threatSeverity=severity.assess(q,42);
    return safeguards.assess(q,42).findings.security;
}
const invader = {id:'red',x:8,y:5,capabilities:{attack:30}};
const signal = {type:'possibleTowerDrain',id:'red',last:42,confidence:'moderate',
    energy:80,returns:2,healthierReturns:2};

test('a passing Scout and peaceful low-level Hive do not manufacture military emergencies',()=>{
    const q=realm({a:tower(100)},[{...invader,capabilities:{}}]);
    const f=protect(q);
    assert.equal(f.status,'secure');
    assert.equal(f.details.rooms.A.protectResponse,false);
    assert.equal(f.details.rooms.A.refill,undefined);
    assert.equal(protect(realm({})).status,'unknown');
    assert.equal(protect(realm({a:tower(5)})).status,'strained');
});

test('full volleys account for each Tower, stranded energy and the actual focus horizon',()=>{
    const q=realm({a:tower(19),b:tower(600),c:tower(0),d:{...tower(500),active:false}},[invader]);
    q.reserve={tick:42,movable:100};
    const f=protect(q);
    const a=f.details.rooms.A;
    assert.equal(a.ready,2);
    assert.equal(a.fullVolleyTicks,1);
    assert.equal(a.restoreEnergy,10);
    assert.equal(a.refill,231);
    assert.equal(a.refillGap,131);
    assert.equal(a.firstRefillIn,1);
    q.reserve.tick--;
    assert.equal(protect(q).details.rooms.A.refillGap,undefined);
});

test('a healed border return warrants fire review without inventing an attack or charging costs twice',()=>{
    const q=realm({a:tower(20)});
    q.security.hive.tactics=[signal];
    q.security.hive.recent=[{id:'red',effectiveness:{lastReturn:{tick:42,retainedLoss:0}}}];
    q.security.hive.engagement={first:20,last:41,totals:{attackEnergy:120},perElapsedTick:6};
    const f=protect(q), a=f.details.rooms.A;
    assert.equal(f.status,'strained');
    assert.equal(a.reviewFire,true);
    assert.equal(a.protectResponse,false);
    assert.equal(a.drains[0].energy,80);
    assert.equal(a.drains[0].retainedLoss,0);
    assert.equal(a.spending.attackEnergy,120);
    q.economicHealth.status='deficit';
    const pressured=protect(q);
    assert.equal(pressured.status,'atRisk');
    assert.equal(pressured.details.rooms.A.refill,undefined);
    assert.equal(pressured.details.rooms.A.protectResponse,false);
});

test('diversion and imminent Spawn loss can require simultaneous readiness and fire review',()=>{
    const q=realm({a:tower(100)},[invader]);
    q.security.hive.tactics=[signal];
    q.security.sustain.hive.red={status:'projected',supported:{outcome:'holding'}};
    q.security.survival.hive.structures.s={type:'spawn',scenarios:[{status:'projected',
        unassisted:{lostIn:5},supported:{lostIn:null}}]};
    const before=JSON.stringify(q.security);
    const f=protect(q), a=f.details.rooms.A;
    assert.equal(f.status,'atRisk');
    assert.equal(a.protectResponse,true);
    assert.equal(a.reviewFire,true);
    assert.equal(a.drains[0].outcome,'holding');
    assert.equal(a.first.inTicks,5);
    assert.equal(a.first.supportModeled,true);
    assert.equal(JSON.stringify(q.security),before);
    global.Game={time:42};
    global.Memory={};
    q.protections=safeguards.assess(q,42);
    global.bombus={census:{tick:42,queens:{A:q}}};
    assert.match(commands.protections('A'),/Preserve defensive response[\s\S]*avoided within forecast[\s\S]*Review Tower fire/);
    assert.deepEqual(Memory,{});
    q.security.survival.hive.structures.s.scenarios[0].supported=null;
    assert.equal(protect(q).details.rooms.A.first.supportModeled,false);
});

test('remotes do not borrow Hive Towers and unseen rooms prevent an all-clear',()=>{
    const q=realm({a:tower(500)});
    q.realm.infrastructure.remotes.R={status:'visible',inventory:inventory('R',{})};
    q.realm.remotes.R={observation:{}};
    q.security.remotes.R={status:'present',contacts:[invader],tactics:[]};
    q.security.readiness=review(q);
    const f=protect(q);
    assert.equal(f.details.rooms.A.ready,1);
    assert.equal(f.details.rooms.R.ready,0);
    assert.equal(f.details.rooms.R.protectResponse,true);
    assert.equal(f.details.rooms.A.protectResponse,false);
    q.security.remotes.R={status:'unknown',contacts:[]};
    assert.equal(protect(q).status,'unknown');
});

test('expired Tower reports cannot certify readiness or erase a current threat',()=>{
    const q=realm({a:tower(100)});
    q.security.readiness.tick--;
    assert.equal(protect(q).status,'unknown');
    q.security.hive.tactics=[{type:'harassment',id:'red'}];
    assert.equal(protect(q).status,'atRisk');
    assert.equal(protect(q).details.rooms.A.ready,undefined);
});

test('a single remaining full volley warns in peace without demanding a sustained barrage',()=>{
    const f=protect(realm({a:tower(10),b:tower(500)}));
    assert.equal(f.status,'strained');
    assert.equal(f.details.rooms.A.fullVolleyTicks,1);
    assert.equal(f.details.rooms.A.lastTowerTicks,50);
    assert.equal(f.details.rooms.A.refill,undefined);
    assert.ok(f.evidence[0].reasons.includes('lastFullVolley'));
});
