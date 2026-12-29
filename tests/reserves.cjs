const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const reserves = require('queen.reserves');
const {mapSupply} = require('tools.logistics');
function assess(q) {
    q.logistics = mapSupply(q, q.forecast.tick);
    return reserves.assess(q);
}
Object.assign(global,{MOVE:'move',CARRY:'carry',WORK:'work',STRUCTURE_CONTAINER:'container',
    BODYPART_COST:{move:50,carry:50,work:100}});

function member(role,source) {
    return {role,room:'A',source,physical:{capabilities:{carry:50,fatigueRecovery:2,harvest:2}}};
}

function queen(storage=false) {
    return {
        name:'A',hive:{idleSpawns:['spawn']},realm:{home:{name:'A',storage,hostiles:[],sites:[],drops:[],
            sources:[{id:'a',x:10,y:11},{id:'b',x:12,y:10}],
            assets:[{id:'shared',type:'container',x:11,y:11,energy:400},{id:'other',type:'container',x:30,y:30,energy:800}]}},
        colony:{a:member('harvester','a'),b:member('harvester','b'),
            x:member(storage?'collector':'worker','a'),y:member(storage?'collector':'worker','b')},
        lifecycle:{summary:{activeSpawns:1}},
        flows:{trends:{100:{samples:100,perTick:{bySource:{a:4,b:4}}}}},
        inventory:{spawn:{capacity:500},rooms:{A:{energy:{storage:storage?2000:0,terminal:1000}}}},
        forecast:{tick:50,complete:true,funding:{ready:300,stored:storage?4200:2200},
            windows:{0:{cost:0,projectedBalance:null},100:{cost:600,projectedBalance:2300}},
            deadlines:[{dueIn:10,projectedBalance:1950},{dueIn:100,projectedBalance:2300}]}
    };
}

test('two demonstrated routes protect a Starter, one adds the priciest single specialist',()=>{
    const q=queen();
    assert.equal(assess(q).target,200);
    q.flows.trends[100].perTick.bySource.b=0;
    const single=assess(q);
    assert.equal(single.target,450);
    assert.deepEqual(single.reasons,['singleSource']);
    assert.deepEqual(single.supply.producing,['a']);
    q.flows.trends[100].perTick.bySource.a=0;
    assert.equal(assess(q).target,650);
    assert.ok(assess(q).reasons.includes('noRecentLocalHarvest'));
});
test('warmup, missing inventory or loss of haulers requires the whole recovery chain',()=>{
    const q=queen();
    q.forecast.complete=false;
    assert.equal(assess(q).target,650);
    q.forecast.complete=true;
    q.flows.trends[100].samples=99;
    assert.equal(assess(q).target,650);
    q.flows.trends=null;
    assert.ok(assess(q).reasons.includes('warmingUp'));
    q.colony.x.spawning=true;
    q.colony.y.physical.capabilities.fatigueRecovery=0;
    const r=assess(q);
    assert.equal(r.movable,0);
    assert.equal(r.shortfall,350);
    assert.deepEqual(r.reasons,['noLocalChain','underfunded']);
});
test('only home Bees can support local routes and a shared box is counted once',()=>{
    const q=queen();
    assert.equal(assess(q).movable,400);
    q.colony.x.room='B';
    q.colony.y.role='remoteWorker';
    q.colony.z=member('worker','outside');
    assert.equal(assess(q).movable,0);
    q.colony.y.role='worker';
    q.colony.b.physical.capabilities.harvest=0;
    assert.equal(assess(q).movable,400);
    assert.deepEqual(assess(q).supply.capable,[]);
});
test('storage needs a Drone and the shared distribution dependency raises reserves',()=>{
    const q=queen(true);
    assert.equal(assess(q).target,650);
    assert.equal(assess(q).movable,0);
    q.colony.d=member('drone');
    assert.equal(assess(q).movable,2400);
    assert.equal(assess(q).target,300);
    q.colony.e=member('drone');
    assert.equal(assess(q).target,200);
    q.colony.d.physical.capabilities.carry=0;
    assert.equal(assess(q).target,300);
});
test('starter readiness, busy spawns and threats stay visible with abundant stores',()=>{
    const q=queen();
    q.forecast.funding.ready=50;
    q.hive.idleSpawns=[];
    q.realm.home.hostiles=['invader'];
    const r=assess(q);
    assert.equal(r.starterGap,150);
    assert.equal(r.shortfall,0);
    assert.equal(r.busy,true);
    assert.ok(r.reasons.includes('hostiles'));
    q.lifecycle.summary.activeSpawns=0;
    assert.equal(assess(q).blocked,true);
    q.lifecycle.summary.activeSpawns=1;
    q.inventory.spawn.capacity=150;
    assert.equal(assess(q).blocked,true);
});
test('reserve survives scheduled bills once and catches an early dip before recovery',()=>{
    const q=queen();
    const r=assess(q);
    assert.deepEqual(r.windows[100],{due:600,required:800,shortfall:100,projectedShortfall:0});
    assert.equal(r.firstDeadlineBelowTargetIn,10);
    assert.equal(r.eligible,700);
    assert.equal(r.excludedStored,1800);
    assert.equal(r.windows[0].projectedShortfall,null);
    assert.equal(q.forecast.windows[100].projectedBalance,2300);
});
