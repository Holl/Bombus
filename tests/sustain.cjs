const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const combat = require('tools.combat');
const body = require('tools.body');
const sustain = require('queen.sustain');
const defense = require('queen.defense');
const readiness = require('queen.readiness');
Object.assign(global,{Game:{time:1},CLAIM:'claim',TOUGH:'tough',HEAL:'heal',MOVE:'move',WORK:'work',CARRY:'carry',
    ATTACK:'attack',RANGED_ATTACK:'ranged_attack',BOOSTS:{tough:{GHO2:{damage:0.5},XGHO2:{damage:0.3}},
    heal:{LO:{heal:2,rangedHeal:2}}},BODYPART_COST:{move:50,heal:250,tough:10},CREEP_SPAWN_TIME:3,
    HEAL_POWER:12,RANGED_HEAL_POWER:4,TOWER_ENERGY_COST:10,TOWER_POWER_ATTACK:600,
    TOWER_POWER_HEAL:400,TOWER_POWER_REPAIR:800,TOWER_OPTIMAL_RANGE:5,TOWER_FALLOFF_RANGE:20,
    TOWER_FALLOFF:0.75,PWR_OPERATE_TOWER:3,PWR_DISRUPT_TOWER:10,POWER_INFO:{10:{effect:[0.5]}}});
function unit(id,x,parts,owner='red') {
    const bodyParts=parts.map(([type,boost,hits=100])=>({type,boost,hits}));
    const hits=bodyParts.reduce((n,p)=>n+p.hits,0);
    const profile=body.assess({body:bodyParts,hits,hitsMax:parts.length*100});
    return {kind:'creep',id,x,y:5,owner,hits,hitsMax:profile.hitsMax,
        capabilities:{...profile.capabilities,layers:profile.layers}};
}
function fixture(contacts,energy=1000,effects=[],safe=0,tick=10) {
    const tower={type:'tower',my:true,active:true,x:5,y:5,energy,effects};
    const hive={room:'A',byId:{t:{record:tower,kind:'built'}},byType:{tower:{built:1,structureIds:['t']}},
        byTile:{},missing:{}};
    const q={realm:{home:{safeMode:{remaining:safe}},infrastructure:{tick,hive,remotes:{}}},
        security:{tick,hive:{contacts},remotes:{}},composition:{byLocation:{}},colony:{}};
    q.security.defense=defense.assess(q);
    q.security.readiness=readiness.assess(q);
    return q;
}
const moves=n=>Array.from({length:n},()=>[MOVE]);
test('armor absorbs only the part of a volley that reaches it, including partially damaged TOUGH',()=>{
    const t=unit('a',6,[[MOVE,undefined,50],[TOUGH,'GHO2'],[MOVE]]);
    const layers=t.capabilities.layers;
    assert.equal(combat.volley(250,layers,40).damage,40);
    assert.equal(combat.volley(250,layers,150).damage,100);
    assert.equal(combat.volley(150,layers,150).damage,100);
    assert.equal(combat.volley(100,layers,150).damage,150);
    const boosted=unit('b',6,[[TOUGH,'XGHO2'],[MOVE]]);
    assert.equal(combat.volley(200,boosted.capabilities.layers,101).damage,30);
});
test('same-tick healing can save a target and destroyed HEAL parts stop contributing',()=>{
    const t=unit('a',6,[[HEAL],[MOVE]]);
    const run=raw=>combat.project(t,[{raw,end:2}],0,true);
    assert.equal(run(210).first.loss,198);
    assert.equal(run(210).eliminatedIn,2);
    assert.equal(run(110).remaining,4);
    assert.equal(run(112).eliminatedIn,2);
    assert.equal(combat.project(t,[{raw:200,end:2}],0,false).eliminatedIn,1);
});
test('restored armor protects subsequent ticks and exact sustain is not a kill',()=>{
    const t=unit('a',6,[[TOUGH,'GHO2',0],[MOVE]]);
    const r=combat.project(t,[{raw:0,end:1},{raw:100,end:25}],50,true);
    assert.equal(r.outcome,'recovering');
    assert.equal(r.remaining,150);
    assert.equal(r.eliminatedIn,null);
});
test('only same-owner in-range support counts, and safe mode suppresses healing until expiry',()=>{
    const units=[unit('a',25,moves(5)),unit('adj',26,[[HEAL,'LO']]),unit('far',28,[[HEAL]]),
        unit('outside',29,[[HEAL]]),unit('blue',26,[[HEAL]],'blue')];
    const q=fixture(units,1000,[],1);
    const before=JSON.stringify(q);
    const r=sustain.assess(q).hive.a;
    assert.deepEqual(r.support,{adjacent:24,ranged:4,helpers:['adj','far']});
    assert.equal(r.supported.first.healing,0);
    assert.equal(r.supported.eliminatedIn,4);
    assert.equal(JSON.stringify(q),before);
    const open=sustain.assess(fixture(units)).hive.a;
    assert.equal(open.supported.first.healing,28);
    assert.equal(open.noHealing.eliminatedIn,4);
    assert.equal(open.supported.eliminatedIn,5);
});
test('disruption expiry and ammunition exhaustion change damage without inventing later shots',()=>{
    const q=fixture([unit('a',7,moves(10))],20,[{effect:10,level:1,ticksRemaining:1}]);
    const r=sustain.assess(q).hive.a;
    assert.equal(r.noHealing.first.raw,300);
    assert.equal(r.noHealing.outcome,'losingHits');
    assert.equal(r.noHealing.remaining,100);
    assert.equal(r.noHealing.eliminatedIn,null);
});
test('incomplete, protected, stale and non-body targets stay explicit',()=>{
    const q=fixture([unit('a',7,moves(3)),{kind:'powerCreep',id:'p'}]);
    const inv=q.realm.infrastructure.hive;
    inv.byId.r={kind:'built',record:{type:'rampart'}};
    inv.byTile['7,5']=['r'];
    assert.equal(sustain.assess(q).hive.a.status,'rampart');
    assert.equal(sustain.assess(q).hive.p.status,'unassessed');
    delete inv.byTile['7,5'];
    q.security.readiness.hive.battery=null;
    assert.equal(sustain.assess(q).hive.a.status,'incomplete');
    q.security.tick++;
    assert.equal(sustain.assess(q),null);
});
test('peace skips work and large groups rotate without dropping contacts',()=>{
    assert.equal(sustain.hasContacts(fixture([]).security),false);
    const units=moves(12).map((_,i)=>unit('a'+i,7,moves(2)));
    const seen=new Set();
    for(const tick of [10,11]){
        const report=sustain.assess(fixture(units,1000,[],0,tick)).hive;
        assert.equal(Object.values(report).filter(r=>r.status==='deferred').length,4);
        for(const id in report) if(report[id].status==='projected') seen.add(id);
    }
    assert.equal(seen.size,12);
});
test('remote support cannot cross rooms and unseen rooms stay unknown',()=>{
    const q=fixture([unit('helper',6,[[HEAL]])]);
    const inv={room:'R',byId:{},byTile:{},byType:{},missing:{}};
    q.realm.remotes={R:{observation:{safeMode:null}}};
    q.realm.infrastructure.remotes={R:{status:'visible',inventory:inv},U:{status:'unseen',inventory:null}};
    q.security.remotes={R:{contacts:[unit('a',6,moves(2))]},U:{contacts:[]}};
    q.security.defense=defense.assess(q);
    q.security.readiness=readiness.assess(q);
    const r=sustain.assess(q).remotes;
    assert.equal(r.U.contacts,null);
    assert.equal(r.R.contacts.a.supported.first.healing,0);
    assert.equal(r.R.contacts.a.supported.outcome,'holding');
    assert.equal(r.R.contacts.a.supported.first.raw,0);
});
