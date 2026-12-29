const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../tools.transport.js');

function carrier(carry, role='worker', fatigueRecovery=2) {
    return {role, physical:{capabilities:{carry,fatigueRecovery}}};
}
function fixture() {
    const trend = {samples:100,perTick:{minedBySource:{a:10,b:10}}};
    const trip = duration => ({ticks:100,trips:1,outbound:duration/2,returning:duration/2,
        tripWait:0,loadFactor:0.9,deliveredPerTick:2});
    return {realm:{home:{demand:[{thirst:50},{thirst:75}]}},
        colony:{worker:carrier(200),remote:carrier(200,'remoteWorker')},
        flows:{tick:101,trends:{100:trend,1500:trend}},
        logistics:{tick:101,sinks:{storage:null},sources:{
            a:{room:'Home',haulers:['worker']},b:{room:'Remote',haulers:['remote']}},
            performance:{tick:101,routes:{a:{100:trip(20)},b:{1500:trip(80)}}}}};
}
test('equal production needs four times the capacity on an 80 tick route versus 20',()=>{
    const report=assess(fixture());
    const short=report.sources.a[100], long=report.sources.b[1500];
    assert.equal(report.refillFree,125);
    assert.equal(short.requiredCarry,200);
    assert.equal(short.carryGap,0);
    assert.equal(long.requiredCarry,800);
    assert.equal(long.carryGap,600);
    assert.equal(long.maxCycleTicks,20);
    assert.equal(long.fullLoadPerTick,2.5);
    assert.equal(long.deliveredPerTick,2);
    assert.equal(report.sources.b[100].requiredCarry,null);
});
test('explicit endpoint waits do not inflate the capacity estimate and a full Hive is visible',()=>{
    const q=fixture();
    q.realm.home.demand=[];
    q.logistics.performance.routes.b[1500].tripWait=60;
    q.logistics.sinks={storage:'store',storageFree:300};
    q.colony.worker.role='collector';
    const {a,b}=assess(q).sources;
    assert.equal(a.destinationOpen,true);
    assert.equal(b.destinationOpen,false);
    assert.equal(b[1500].requiredCarry,200);
    q.logistics.sinks.storageFree=0;
    assert.equal(assess(q).sources.a.destinationOpen,false);
    delete q.logistics.sinks.storageFree;
    assert.equal(assess(q).sources.a.destinationOpen,null);
});
test('mobile capacity excludes spawns and immobilized Bees, preserving unknowns',()=>{
    const q=fixture();
    Object.assign(q.colony,{boosted:carrier(400),damaged:carrier(100,'worker',0),
        newborn:{spawning:true},missing:{physical:null}});
    q.logistics.sources.a.haulers.push('boosted','damaged','newborn','missing');
    const a=assess(q).sources.a;
    assert.equal(a.knownCarry,600);
    assert.equal(a.mobile,2);
    assert.deepEqual(a.unknown,['missing']);
    assert.equal(a.availableCarry,null);
    assert.equal(a[100].carryGap,null);
    q.logistics.sources.a.haulers.pop();
    assert.equal(assess(q).sources.a[100].carryGap,-400);
});
test('unserved sources and startup distinguish zero from missing evidence',()=>{
    const q=fixture();
    q.logistics.sources.a.haulers=[];
    q.logistics.performance.routes={};
    let a=assess(q).sources.a;
    assert.equal(a.availableCarry,0);
    assert.equal(a[100].maxCycleTicks,0);
    assert.equal(a[100].requiredCarry,null);
    q.flows.trends=null;
    a=assess(q).sources.a;
    assert.equal(a[100].minedPerTick,null);
    assert.equal(a[100].maxCycleTicks,null);
});
test('zero observed mining, stale flow data and stale timings are distinct',()=>{
    const q=fixture();
    q.flows.trends[100].perTick.minedBySource={};
    assert.equal(assess(q).sources.a[100].requiredCarry,0);
    q.flows.tick--;
    assert.equal(assess(q).sources.a[100].requiredCarry,null);
    q.logistics.performance.tick--;
    assert.equal(assess(q).sources.a[100].cycleTicks,null);
});
