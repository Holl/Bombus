const test = require('node:test');
const assert = require('node:assert/strict');
const {measure} = require('../tools.routes.js');

// Each step gives the current cargo and intent, plus last tick's resolved outcome.
function fixture(role='worker', count=1) {
    let tick=0;
    return (energy, method, target, result={}, options={}) => {
        tick += options.gap || 1;
        const from=options.from || (role==='drone' ? 'store' : 'src');
        const map={queen:'A',tick,carriers:{},unresolved:{},
            pickups:{box:{sources:['src'],kind:'containers'}},
            sinks:{storage:options.storage || 'store',refill:['spawn','tower']}};
        if (target==='pile') map.pickups.pile={sources:['src'],kind:'drops'};
        const colony={};
        for (let i=0;i<count;i++) {
            map.carriers[i]={role,from,energy};
            if (options.reason) map.unresolved[i]={reason:options.reason};
            colony[i]={physical:options.unknown ? null : {capabilities:{carry:100}},
                activity:{method,target,previous:options.reset ? null : {tick:tick-1,...result}}};
        }
        const snapshot={logistics:map,colony};
        const report=measure(snapshot);
        assert.equal(measure(snapshot),report);
        return options.cycles ? report.collectors[0] : report.routes[from];
    };
}
const event=amount=>({amount,evidence:'event'});
const move={evidence:'positionChanged'};
test('split deliveries close at the next pickup, with waits and actual movement separated',()=>{
    const step=fixture('remoteWorker');
    step(0,'withdraw','box');
    step(80,'moveTo','spawn',event(80));
    step(80,'transfer','spawn',move,{reason:'unseen'});
    const partial=step(50,'transfer','tower',event(30))[100];
    assert.equal(partial.delivered,30);
    assert.equal(partial.meanTripTicks,null);
    step(0,'moveTo','box',event(50));
    step(0,null,null,move);
    step(0,'pickup','pile',{reason:'noPickupEnergy'});
    const r=step(20,null,null,{evidence:'cargoIncreased',amount:20})[100];
    assert.equal(r.trips,1);
    assert.equal(r.tripWait,1);
    assert.equal(r.meanOutbound,3);
    assert.equal(r.meanReturn,3);
    assert.equal(r.cycleEnergyPerTick,80/6);
    assert.equal(r.deliveredPerTick,80/7);
    assert.equal(r.loadFactor,0.5);
    assert.equal(r.groundEstimate,20);
    assert.deepEqual([r.loadedMoves,r.emptyMoves,r.pickupWait],[1,1,1]);
});
test('fallback spending preserves attributable deliveries but excludes mixed cycles',()=>{
    const step=fixture();
    step(0,'withdraw','box');
    step(50,'transfer','spawn',event(50));
    step(30,'upgradeController','controller',event(20));
    step(25,null,null,{noDemand:true,type:'upgrading',evidence:'event'});
    step(25,'transfer','tower',{type:'waiting',reason:'noDeliveryDemand',noDemand:true});
    step(0,'withdraw','box',event(25));
    const r=step(50,null,null,event(50))[100];
    assert.deepEqual([r.delivered,r.fallback,r.deliveryWait,r.trips],[45,1,1,0]);
});
test('multiple collectors share elapsed ticks and Drones have a separate origin',()=>{
    for (const role of ['collector','drone']) {
        const step=fixture(role,2);
        const drone=role==='drone';
        step(0,'withdraw',drone?'store':'box',{}, {unknown:true});
        step(40,'transfer',drone?'tower':'store',event(40));
        const r=step(0,null,null,event(40))[100];
        assert.equal(r.carrierTicks,4);
        assert.equal(r.loadFactor,null);
        assert.equal(r.deliveredPerTick,40);
        assert.equal(r[drone?'refill':'storage'],80);
    }
});
test('gaps, replacement, disputed routes and changed assignments discard pending loads',()=>{
    for (const opt of [{gap:2},{reset:true},{reason:'conflict'},{from:'other'}]) {
        const step=fixture();
        step(0,'withdraw','box');
        step(40,'transfer','spawn',event(40));
        assert.equal(step(0,null,null,event(40),opt),undefined);
    }
});
test('unmapped or unconfirmed actions never establish delivery',()=>{
    for (const [source,sink,proof] of [['other','spawn',event(50)],['box','other',event(50)],
        ['box','spawn',{evidence:'unconfirmed'}]]) {
        const step=fixture();
        step(0,'withdraw',source);
        step(50,'transfer',sink,proof);
        assert.equal(step(0,null,null,event(50))[100].delivered,0);
    }
});
test('both rolling windows expire samples independently',()=>{
    const step=fixture();
    step(0);
    step(0,null,null,{reason:'noMovement'});
    let r;
    for(let i=1;i<=1500;i++) {
        r=step(0);
        if(i===100) assert.deepEqual([r[100].stopped,r[1500].stopped],[0,1]);
    }
    assert.equal(r[1500].ticks,1500);
    assert.equal(r[1500].stopped,0);
});

test('only a confirmed Collector load into the current Storage proves the inbound leg',()=>{
    for (const role of ['collector','worker','remoteWorker']) {
        const step=fixture(role);
        step(0,'withdraw','box');
        step(50,'transfer','store',event(50));
        const delivered=step(0,null,null,event(50));
        assert.equal(delivered.collectorDeposit,role==='collector'?2:undefined);
        assert.equal(step(0).collectorDeposit,delivered.collectorDeposit);
        assert.equal(step(0,null,null,{}, {storage:'new'}).collectorDeposit,undefined);
    }
    const step=fixture('collector');
    step(0,'pickup','pile');
    step(50,'transfer','store',{amount:50,evidence:'cargoIncreased'});
    assert.equal(step(0,null,null,{amount:50,evidence:'unconfirmed'}).collectorDeposit,undefined);
});

test('Collector timings require complete, uninterrupted cycles to the same Storage',()=>{
    const step=fixture('collector');
    step(0,'withdraw','box');
    for (let i=0;i<2;i++) {
        step(60,'transfer','store',event(60));
        step(0,'moveTo','box',event(60));
        step(0,'withdraw','box',move);
    }
    const cycles=step(60,'transfer','store',event(60),{cycles:true});
    assert.equal(cycles.previous,3);
    assert.equal(cycles.ticks,3);
    assert.equal(step(0,null,null,event(60),{storage:'new',cycles:true}),undefined);
});
