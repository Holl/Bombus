const test = require('node:test');
const assert = require('node:assert/strict');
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
