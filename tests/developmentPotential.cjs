const test = require('node:test');
const assert = require('node:assert/strict');
const investments = require('../queen.investments');
const {assess} = require('../queen.developmentPotential');
Object.assign(global,{EXTENSION_ENERGY_CAPACITY:{3:50,4:50},STORAGE_CAPACITY:1000000,
    CONTAINER_CAPACITY:2000,REPAIR_COST:0.01,ROAD_DECAY_AMOUNT:100,ROAD_DECAY_TIME:1000,
    CONTAINER_DECAY:5000,CONTAINER_DECAY_TIME_OWNED:500,CONTAINER_DECAY_TIME:100});

const tick=40;
const tile=type=>({type,inRoom:true,occupants:[]});
const queue=()=>({status:'idle',remaining:0,sites:0,ticksLeft:0});
const room=()=>({capacity:{level:3,byType:{
    tower:{available:1,baseCost:5000},extension:{available:1,baseCost:3000},
    storage:{available:0,baseCost:30000},container:{available:1,baseCost:5000},
    road:{available:25,baseCost:300}},nextLevel:{storage:1}},
    plan:{status:'observed',missing:[tile('extension'),tile('tower')]},sources:{}});
function queen() {
    return {name:'A',realm:{home:{name:'A'},availability:{tick,hive:room(),remotes:{}},
        construction:{tick,complete:true,hive:queue(),summary:{remaining:0},remotes:{}},
        maintenance:{tick,complete:true,priorities:{urgent:[]},summary:{repairEnergy:0,rampartSurvivalEnergy:0},
            hive:{repairEnergy:0}}},
        contribution:{tick,available:6000,committed:6000,offer:0,reasons:[]},
        composition:{tick,byLocation:{A:{capabilities:{build:10}}}},
        logistics:{tick,sources:{},diagnosis:{tick,sources:{}}},
        independence:{tick,status:'independent'},resilience:{tick,status:'buffered'},
        threatSeverity:{tick,status:'clear',complete:true},
        economicHealth:{tick,status:'surplus',income:{net:2}}};
}
function read(q,imperial={attack:false,order:'none'}) {
    q.investments=investments.assess(q);
    return assess(q,tick,imperial);
}

test('independent projects share one already reconciled margin, with no imperial floor on local work',()=>{
    const q=queen(), r=read(q);
    const before=JSON.stringify(q);
    assert.equal(r.status,'ready');
    assert.equal(r.best.type,'tower');
    assert.equal(r.best.workTicks,500);
    assert.equal(r.margin,6000);
    assert.deepEqual(r.projects.map(p=>p.marginAfter),[1000,3000]);
    assert.equal(r.projects[1].gain.spawnEnergy,50);
    assert.equal(r.nextLevel.storage.energy,30000);
    assert.equal(r.projects.some(p=>p.type==='storage'),false);
    read(q);
    assert.equal(JSON.stringify(q),before);
    q.contribution.available=3000;
    assert.equal(read(q).best.type,'extension');
    q.contribution.available=2999;
    assert.equal(read(q).status,'deferred');
});

test('military and capture priorities pause optional work without erasing its value',()=>{
    const q=queen();
    for (const imperial of [{attack:true},{order:'capture'}]) {
        const r=read(q,imperial);
        assert.equal(r.status,'deferred');
        assert.equal(r.best,null);
        assert.equal(r.projects.length,2);
    }
    assert.equal(read(q,{order:'expand'}).status,'ready');
    q.threatSeverity.status='watch';
    q.contribution.reasons=['threat'];
    assert.equal(read(q).status,'ready');
    q.threatSeverity.status='serious';
    assert.equal(read(q).status,'deferred');
});

test('recovery, forecast risks and urgent repairs take precedence over expansion',()=>{
    for (const change of [q=>q.independence.status='fragile',q=>q.resilience.status='exposed',
        q=>q.economicHealth.status='deficit',q=>q.realm.maintenance.priorities.urgent.push('r'),
        q=>q.contribution.reasons.push('replacementRisk'),q=>q.composition.byLocation.A.capabilities.build=0]) {
        const q=queen();
        change(q);
        assert.equal(read(q).status,'deferred',String(change));
    }
});

test('stale or incomplete reports cannot give the Queen a ready project',()=>{
    const q=queen();
    q.economicHealth={tick,status:'unknown'};
    assert.equal(read(q).status,'unknown');
    q.investments.tick--;
    assert.equal(assess(q,tick,{}).best,null);
    const fresh=queen();
    fresh.contribution.reasons=['invalidLedger'];
    assert.equal(read(fresh).status,'unknown');
    fresh.contribution.reasons=[];
    fresh.threatSeverity.complete=false;
    assert.equal(read(fresh).best,null);
});
