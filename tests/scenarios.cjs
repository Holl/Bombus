const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const queen = require('queen');
const defense = require('queen.defense');
const readiness = require('queen.readiness');
Object.assign(global,{TOWER_POWER_ATTACK:600,TOWER_POWER_HEAL:400,TOWER_POWER_REPAIR:800,
    TOWER_ENERGY_COST:10,TOWER_FALLOFF_RANGE:20,TOWER_OPTIMAL_RANGE:5,TOWER_FALLOFF:0.75,
    PWR_OPERATE_TOWER:3,PWR_DISRUPT_TOWER:10,POWER_INFO:{10:{effect:[0.5]}}});

function setup(effects=[],safe=0) {
    const tower={type:'tower',my:true,active:true,x:5,y:5,energy:20,effects};
    const spawn={type:'spawn',x:6,y:5,hits:500,hitsMax:500};
    const hive={room:'A',byId:{t:{record:tower,kind:'built'},s:{record:spawn,kind:'built'}},
        byType:{tower:{built:1,structureIds:['t']},spawn:{built:1,structureIds:['s']}},
        byTile:{'6,5':['s']},missing:{}};
    const target={id:'a',kind:'creep',owner:'red',x:7,y:5,hits:1000,hitsMax:1000,
        capabilities:{layers:[],heal:0}};
    const q={name:'A',realm:{home:{safeMode:{remaining:safe}},infrastructure:{tick:10,hive,remotes:{}}},
        security:{tick:10,hive:{contacts:[target]},remotes:{}},composition:{byLocation:{}},
        colony:{miner:{room:'A',x:6,y:5,physical:{hits:200,hitsMax:200,layers:[]}}}};
    q.security.defense=defense.assess(q);
    q.security.readiness=readiness.assess(q);
    global.Game={time:10,cpu:{getUsed:()=>1}};
    global.Memory={sentinel:42};
    global.bombus={scheduler:{tick:10,budget:20,mode:'healthy'},census:{tick:10,queens:{A:q}}};
    return q;
}
const ask = request=>queen.assessScenario('A',request);
const focus={kind:'focus',target:'a'};
const protect={kind:'protect',structure:'s',damage:100};

test('holding fire delays expenditure without extending disruption or wasting stored shots',()=>{
    const q=setup([{effect:10,level:1,ticksRemaining:1}]);
    const before=JSON.stringify(q);
    const r=ask({...focus,holdFire:1,horizon:3});
    assert.equal(r.baseline.supported.remaining,100);
    assert.equal(r.alternative.supported.first.raw,0);
    assert.equal(r.alternative.supported.eliminatedIn,3);
    assert.equal(r.alternative.supported.towerEnergy,20);
    assert.equal(JSON.stringify(q),before);
    assert.deepEqual(Memory,{sentinel:42});
});
test('extra damage arrives on the requested offset and stops energy use at elimination',()=>{
    setup();
    const r=ask({...focus,extraDamage:400});
    assert.equal(r.baseline.supported.towerEnergy,20);
    assert.equal(r.alternative.supported.towerEnergy,10);
    const delayed=ask({...focus,towers:[],extraDamage:500,arrivalIn:3});
    assert.equal(delayed.alternative.supported.eliminatedIn,5);
    assert.equal(delayed.alternative.noHealing.towerEnergy,0);
});
test('peaceful asset scenarios compare all ready towers with requested repair and healing',()=>{
    const q=setup();
    q.security.hive.contacts=[];
    const r=ask({...protect,towers:[]});
    assert.equal(r.baseline.lostIn,7);
    assert.equal(r.alternative.lostIn,5);
    assert.equal(ask({...protect,extraRepair:100,arrivalIn:4}).alternative.lostIn,null);
    assert.equal(ask({...protect,extraRepair:100,arrivalIn:7}).alternative.lostIn,7);
    const bee=ask({kind:'protect',bee:'miner',damage:100,towers:[],extraHeal:50});
    assert.equal(bee.alternative.lostIn,4);
});
test('safe mode and layered breach deadlines are preserved',()=>{
    const q=setup(), h=q.realm.infrastructure.hive;
    h.byId.r={kind:'built',record:{...h.byId.s.record,my:true,type:'rampart',hits:250}};
    h.byTile['6,5'].push('r');
    q.security.defense.hive.safeMode.remaining=2;
    const r=ask({...protect,towers:[],barrierDamage:200,horizon:100});
    assert.equal(r.alternative.breachIn,4);
    assert.equal(r.alternative.lostIn,9);
});
test('stale snapshots, targets outside the Realm and omitted evidence fail explicitly',()=>{
    const q=setup();
    assert.equal(ask({...focus,room:'other'}).status,'outsideRealm');
    assert.equal(ask({...focus,target:'missing'}).status,'noContact');
    q.realm.infrastructure.remotes.U={status:'unseen',inventory:null};
    assert.equal(ask({...protect,room:'U'}).status,'unavailable');
    q.security.readiness.tick--;
    assert.equal(ask(focus).status,'incomplete');
    Game.time++;
    assert.equal(ask(focus).status,'noCurrentQueen');
});
test('requests reject duplicate or foreign towers, unknown options and oversized horizons',()=>{
    setup();
    assert.equal(ask({...focus,towers:['t','t']}).status,'invalidTowers');
    assert.equal(ask({...focus,towers:['foreign']}).status,'invalidTowers');
    assert.equal(ask({...protect,horizon:101}).status,'invalid');
    assert.equal(ask({...protect,extraHeall:40}).status,'invalid');
});
test('inquiries honor CPU pressure and the per-Queen cap',()=>{
    setup();
    global.bombus.scheduler.mode='critical';
    assert.equal(ask(focus).status,'deferred');
    global.bombus.scheduler.mode='healthy';
    Game.cpu.getUsed=()=>21;
    assert.equal(ask(focus).status,'deferred');
    Game.cpu.getUsed=()=>0;
    for(let i=0;i<4;i++) assert.equal(ask(focus).status,'projected');
    assert.equal(ask(focus).status,'deferred');
});
test('counterfactual safe mode applies to both choices without changing the real timer',()=>{
    const q=setup([],100);
    const real=ask({...protect,towers:[]});
    assert.equal(real.alternative.lostIn,null);
    const drill=ask({...protect,towers:[],assumeNoSafeMode:true});
    assert.equal(drill.baseline.lostIn,7);
    assert.equal(drill.alternative.lostIn,5);
    assert.equal(q.security.defense.hive.safeMode.remaining,100);
});
test('remote scenarios use only the selected local evidence',()=>{
    const q=setup();
    const inventory={room:'R',byId:{box:{kind:'built',record:{type:'container',x:1,y:1,hits:300,hitsMax:300}}},
        byTile:{'1,1':['box']},byType:{},missing:{}};
    q.realm.remotes={R:{observation:{safeMode:null}}};
    q.realm.infrastructure.remotes.R={inventory,status:'visible'};
    q.security.remotes.R={contacts:[]};
    q.security.defense=defense.assess(q);
    q.security.readiness=readiness.assess(q);
    const request={...protect,room:'R',structure:'box'};
    assert.equal(ask(request).baseline.lostIn,3);
    assert.equal(ask({...request,towers:['t']}).status,'invalidTowers');
    assert.equal(ask({...protect,room:'R'}).status,'noAsset');
});
