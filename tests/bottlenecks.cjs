const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../tools.transport.js');
const {diagnose} = require('../tools.bottlenecks.js');

function fixture() {
    const mining = samples => ({samples,perTick:{minedBySource:{src:10}}});
    const window = ticks => ({ticks,carrierTicks:ticks,stopped:0,pickupWait:0,deliveryWait:0,
        fallback:0,trips:2,loadFactor:1,outbound:40,returning:40,tripWait:0,deliveredPerTick:5});
    return {realm:{home:{demand:[{thirst:100}],storedEnergy:1000}},
        colony:{bee:{role:'worker',physical:{capabilities:{carry:200,fatigueRecovery:2}}}},
        flows:{tick:501,trends:{100:mining(100),1500:mining(500)}},
        logistics:{tick:501,sinks:{storage:null,drones:[]},
            sources:{src:{room:'A',energy:500,state:'ground',harvesters:['miner'],haulers:['bee'],
                pickupEnergy:600,stockedTicks:100}},
            performance:{tick:501,routes:{src:{100:window(100),1500:window(500)}}}}};
}
function check(q) {
    q.logistics.transport=assess(q);
    return diagnose(q).sources.src;
}

test('persistent stock, high loads and confirmed shortfalls support limited hauling',()=>{
    const q=fixture();
    const result=check(q);
    assert.equal(result.status,'haulLimited');
    assert.equal(result.evidence.carryGap,200);
    const original=JSON.stringify(q);
    assert.deepEqual(diagnose(q).counts,{haulLimited:1});
    assert.equal(JSON.stringify(q),original);
    q.realm.home.demand=[];
    assert.equal(check(q).status,'destinationClosed');
    q.realm.home.demand=[{thirst:1}];
    q.logistics.performance.routes.src[100].fallback=25;
    assert.equal(check(q).status,'demandLimited');
});
test('movement and pickup waits outrank a capacity gap',()=>{
    const q=fixture(), recent=q.logistics.performance.routes.src[100];
    recent.stopped=30;
    assert.equal(check(q).status,'movementLimited');
    recent.stopped=0;
    recent.pickupWait=30;
    assert.equal(check(q).status,'pickupLimited');
    recent.pickupWait=1;
    assert.equal(check(q).reason,'intermittentWaits');
});
test('ordinary ground piles, sparse trips and contradictory trends cannot establish a shortage',()=>{
    for (const change of [
        (s,r)=>s.stockedTicks=1, (s,r)=>r[1500].trips=1,
        (s,r)=>r[1500].ticks=200, (s,r)=>r[100].loadFactor=0.7,
        (s,r)=>r[1500].deliveredPerTick=11, (s,r)=>r[100].outbound=0,
        (s,r)=>r[100].deliveryWait=1
    ]) {
        const q=fixture();
        change(q.logistics.sources.src,q.logistics.performance.routes.src);
        assert.equal(check(q).status,'inconclusive');
    }
    const q=fixture();
    q.logistics.performance.routes.src[100].deliveredPerTick=10;
    assert.equal(check(q).status,'keepingUp');
});
test('unknown observations stay visible instead of blaming haulers',()=>{
    const q=fixture();
    q.flows.trends=null;
    assert.equal(check(q).status,'unknown');
    q.logistics.performance.tick--;
    assert.equal(check(q).reason,'missingCurrentReport');
    q.logistics.performance.tick++;
    q.colony.bee.physical=null;
    assert.equal(check(q).reason,'missingCarrierProfile');
    q.logistics.sources.src.pickupEnergy=null;
    assert.equal(check(q).reason,'ambiguousPickupStock');
});
test('distinguishes uncovered hauling, missing miners, regeneration and stalled production',()=>{
    const q=fixture(), s=q.logistics.sources.src;
    s.haulers=[];
    assert.equal(check(q).status,'unserved');
    s.pickupEnergy=0;
    s.harvesters=[];
    assert.equal(check(q).status,'noMiner');
    s.harvesters=['miner'];
    s.energy=0;
    assert.equal(check(q).status,'depleted');
    s.energy=500;
    q.flows.trends[100].perTick.minedBySource={};
    assert.equal(check(q).status,'productionLimited');
});
test('storage distribution is assessed separately and respects missing Drone profiles',()=>{
    const q=fixture();
    q.logistics.sinks.storage='store';
    q.colony.bee.role='collector';
    q.logistics.sinks.storageFree=100;
    check(q);
    const status=()=>diagnose(q).distribution.status;
    assert.equal(status(),'noMobileDrone');
    q.logistics.sinks.drones.push('drone');
    q.colony.drone={};
    assert.equal(status(),'unknown');
    q.colony.drone.physical=q.colony.bee.physical;
    q.logistics.performance.routes.store={100:{ticks:100,carrierTicks:100,stopped:32,refill:50}};
    assert.equal(status(),'movementLimited');
    q.realm.home.storedEnergy=0;
    assert.equal(status(),'emptyStorage');
    q.realm.home.demand=[];
    assert.equal(check(q).status,'haulLimited');
    assert.equal(status(),'noRefillDemand');
});
