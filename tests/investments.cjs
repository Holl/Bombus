const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../queen.investments.js');
Object.assign(global,{EXTENSION_ENERGY_CAPACITY:{3:50,4:50},STORAGE_CAPACITY:1000000,
    CONTAINER_CAPACITY:2000,REPAIR_COST:0.01,ROAD_DECAY_AMOUNT:100,ROAD_DECAY_TIME:1000,
    CONTAINER_DECAY:5000,CONTAINER_DECAY_TIME_OWNED:500,CONTAINER_DECAY_TIME:100});

function fixture() {
    const capacity={level:3,byType:{
        storage:{available:0,baseCost:30000},extension:{available:1,baseCost:3000},
        road:{available:2490,baseCost:300},container:{available:2,baseCost:5000}
    },nextLevel:{storage:1,extension:10}};
    const hive={capacity,plan:{missing:[
        {type:'extension',occupants:[],inRoom:true},
        {type:'extension',occupants:['other'],inRoom:true},
        {type:'road',occupants:[],inRoom:false}]},sources:{s:'ground'}};
    return {
        realm:{home:{name:'A'},availability:{tick:7,hive,remotes:{}},
            construction:{tick:7,complete:true,summary:{remaining:200},
                hive:{remaining:200,status:'building',rates:{100:{perTick:5}}},remotes:{}},
            maintenance:{tick:7,complete:true,summary:{repairEnergy:100,rampartSurvivalEnergy:2},
                hive:{repairEnergy:100}}},
        contribution:{tick:7,available:40002,committed:5000,local:6000,offer:0,reasons:['warmingUp']},
        composition:{byLocation:{A:{capabilities:{build:15},unassessed:0}}},
        logistics:{sources:{s:{groundEnergy:250,decayEstimate:1}}}
    };
}

test('uses uncommitted energy once, preserves holds and compares independent scenarios',()=>{
    const q=fixture(), before=JSON.stringify(q);
    const r=assess(q);
    assert.equal(JSON.stringify(q),before);
    assert.equal(r.funding.margin,40000);
    assert.deepEqual(r.funding.holds,['warmingUp']);
    assert.equal(r.hive.units.storage,undefined);
    const {storage,extension}=r.hive.nextLevel;
    assert.equal(storage.level,4);
    assert.equal(storage.gain.storage,1000000);
    assert.equal(storage.energy,30000);
    assert.equal(storage.marginAfter,10000);
    assert.equal(storage.workTicks,2000);
    assert.equal(storage.extraTicksAtPace,6000);
    assert.equal(storage.breakEvenPerTick,20);
    assert.equal(extension.gain.spawnEnergy,500);
    assert.equal(extension.marginAfter,10000);
    assert.equal(r.hive.layout.extension.withinLimit,false);
    assert.equal(r.hive.layout.extension.occupied,1);
    assert.equal(r.hive.layout.road.terrainDependent,true);
    assert.equal(r.hive.layout.road.outsideRoom,1);
    assert.equal(r.hive.sources.s.container.decayPerTick,0.1);
});
test('remote commitments and repairs reduce the shared margin, project labor stays local',()=>{
    const q=fixture(), realm=q.realm;
    realm.construction.summary.remaining+=1000;
    realm.maintenance.summary.repairEnergy+=500;
    realm.availability.remotes.R={status:'visible',availability:{sources:{r:'ground'},
        capacity:{level:0,byType:{container:{available:5,baseCost:5000}}}}};
    q.logistics.sources.r={groundEnergy:500,decayEstimate:1};
    realm.construction.remotes.R={work:{remaining:1000,status:'waiting'}};
    const r=assess(q);
    assert.equal(r.funding.margin,38500);
    const option=r.remotes.R.estimates.sources.r.container;
    assert.equal(option.decayPerTick,0.5);
    assert.equal(option.marginAfter,33500);
    assert.equal(option.workTicks,null);
    assert.equal(option.extraTicksAtPace,null);
    realm.availability.remotes.R={status:'unseen',lastSeen:6,availability:null};
    realm.construction.complete=false;
    assert.equal(assess(q).funding.margin,null);
    assert.equal(assess(q).remotes.R.estimates,null);
});
test('unknown finances, invalid costs and low confidence do not invent feasibility',()=>{
    const q=fixture();
    q.contribution.reasons=['invalidLedger'];
    q.composition.byLocation.A.unassessed=1;
    q.realm.construction.hive.status='idle';
    q.realm.availability.hive.capacity.byType.extension.baseCost=null;
    const r=assess(q);
    assert.equal(r.funding.margin,null);
    assert.equal(r.hive.units.extension.energy,null);
    assert.equal(r.hive.nextLevel.storage.marginAfter,null);
    assert.equal(r.hive.nextLevel.storage.workTicks,null);
    assert.equal(r.hive.nextLevel.storage.extraTicksAtPace,null);
    q.contribution.tick=6;
    assert.equal(assess(q),null);
});
test('route comparison quantifies a required speedup without assigning a road benefit',()=>{
    const q=fixture();
    const trend={samples:300,routeTicks:300,trips:4,minedPerTick:10,cycleTicks:30,loadFactor:0.8};
    q.logistics.transport={tick:7,sources:{s:{1500:trend}}};
    const team={missing:[],pending:0,carry:400,next:{name:'w',carry:150}};
    q.staffing={tick:7,sources:{s:{team}}};
    const source=()=>assess(q).hive.sources.s;
    assert.equal(source().cycleWithoutNext,20);
    assert.equal(source().ticksToSave,10);
    team.carry=150;
    assert.equal(source().ticksToSave,null);
    team.carry=400;
    trend.trips=1;
    assert.equal(source().ticksToSave,null);
    q.realm.availability.hive.sources.s='building';
    assert.equal(source().container,null);
});
