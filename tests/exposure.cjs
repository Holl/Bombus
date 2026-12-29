const test=require('node:test');
const assert=require('node:assert/strict');
const {assess}=require('../queen.exposure');
function contact(id,x,abilities) {
    return {kind:'creep',id,x,y:10,capabilities:{attack:0,rangedAttack:0,dismantle:0,claim:0,
        fatigue:0,fatigueRecovery:2,...abilities}};
}
function fixture(...contacts) {
    const hive={room:'A',byTile:{'10,10':['spawn','site']},byId:{
        spawn:{kind:'built',record:{type:'spawn',x:10,y:10,hits:500}},
        site:{kind:'sites',record:{type:'rampart',x:10,y:10}}},
        missing:{},controller:{x:10,y:11}};
    return {realm:{infrastructure:{tick:4,hive,remotes:{}},home:{controllerId:'ctrl'},remotes:{}},
        logistics:{tick:4,sources:{}},security:{tick:4,hive:{contacts},remotes:{}},
        colony:{worker:{room:'A',role:'worker',x:10,y:10,physical:{hits:200}}}};
}
test('only in-range actions count, with optional same-tick response and no speculative orders',()=>{
    const q=fixture(contact('a',13,{attack:30,rangedAttack:10}),contact('b',11,{dismantle:50}),
        contact('c',11,{claim:1}),contact('d',10,{heal:12}));
    q.security.defense={tick:4,hive:{contacts:{a:{towerAttack:150},b:{},c:{}}}};
    const before=JSON.stringify(q);
    const r=assess(q).hive;
    assert.equal(JSON.stringify(q),before);
    assert.equal(r.bees.worker.threats.length,1);
    assert.equal(r.bees.worker.threats[0].response.towerAttack,150);
    assert.deepEqual(r.bees.worker.threats[0].actions,{rangedAttack:10});
    assert.deepEqual(r.structures.spawn.threats.map(x=>x.id),['a','b']);
    assert.equal(r.structures.site,undefined);
    assert.equal(r.controller.threats[0].id,'c');
    assert.equal(r.controller.threats[0].exposed,true);
});
test('a live rampart protects stacked assets while remaining vulnerable itself',()=>{
    const q=fixture(contact('a',11,{attack:30}));
    const h=q.realm.infrastructure.hive;
    h.byId.site.kind='built';
    Object.assign(h.byId.site.record,{my:true,hits:10});
    const r=assess(q).hive;
    assert.equal(r.bees.worker.rampart,'site');
    assert.equal(r.structures.spawn.threats[0].blocked,'rampart');
    assert.equal(r.structures.site.threats[0].exposed,true);
    q.realm.home.safeMode={remaining:1};
    assert.equal(assess(q).hive.structures.site.threats[0].blocked,'safeMode');
});
test('one step is geometric only, excluding fatigued, immobile and distant contacts',()=>{
    const q=fixture(contact('a',14,{rangedAttack:10}),contact('b',12,{attack:30,fatigue:2}),
        contact('c',12,{attack:30,fatigueRecovery:0}),contact('d',15,{rangedAttack:10}));
    const threats=assess(q).hive.bees.worker.threats;
    assert.equal(threats.length,1);
    assert.equal(threats[0].requiresMove,true);
    assert.equal(threats[0].exposed,false);
    assert.equal(threats[0].response,null);
});
test('route links distinguish current locations, missing vision and remote infrastructure',()=>{
    const q=fixture(contact('a',11,{attack:30}));
    q.realm.infrastructure.remotes.R={status:'visible',inventory:{room:'R',missing:{},
        byTile:{'4,10':['box']},byId:{box:{kind:'built',record:{x:4,y:10,type:'container',hits:100}}}}};
    q.realm.infrastructure.remotes.U={status:'unseen',lastSeen:1,inventory:null};
    q.realm.remotes.R={observation:{}};
    q.security.remotes.R={contacts:[contact('b',5,{dismantle:50})]};
    q.colony.miner={room:'R',x:4,y:10};
    q.colony.travel={room:'T',x:1,y:10};
    q.logistics.sources.s={room:'R',haulers:['worker','travel'],harvesters:['miner'],containers:['box']};
    const r=assess(q);
    assert.deepEqual(r.sources.s,{room:'R',haulers:['worker'],harvesters:[],containers:['box'],unknown:['travel'],exposedAssets:2});
    assert.equal(r.remotes.U.exposure,null);
    assert.equal(r.remotes.R.exposure.structures.box.threats[0].exposed,true);
});
test('missing capabilities, missing coordinates and stale snapshots stay explicit',()=>{
    const q=fixture({id:'pc',kind:'powerCreep'},contact('a',11,{attack:30}));
    delete q.colony.worker.x;
    const r=assess(q).hive;
    assert.deepEqual(r.unassessed,['pc']);
    assert.deepEqual(r.unlocated,['worker']);
    q.logistics.tick--;
    assert.equal(assess(q),null);
});
