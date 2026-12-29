const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const architect = require('queen.architect');
const {mapSupply} = require('tools.logistics');
Object.assign(global,{STRUCTURE_ROAD:'road',STRUCTURE_CONTAINER:'container',STRUCTURE_WALL:'constructedWall',
    STRUCTURE_CONTROLLER:'controller',STRUCTURE_SPAWN:'spawn',STRUCTURE_EXTENSION:'extension',STRUCTURE_TOWER:'tower',
    ROAD_HITS:5000,ROAD_DECAY_AMOUNT:100,ROAD_DECAY_TIME:1000,
    CONTAINER_DECAY:5000,CONTAINER_DECAY_TIME:100,CONTAINER_DECAY_TIME_OWNED:500,
    RAMPART_DECAY_AMOUNT:300,RAMPART_DECAY_TIME:100,REPAIR_COST:0.01});

function asset(id,type,hits,hitsMax,ticksToDecay) {
    return {id,type,hits,hitsMax,ticksToDecay,x:10,y:10};
}
function fixture(assets,remoteAssets=[]) {
    const home={name:'A',sources:[{id:'s',x:9,y:9},{id:'other',x:11,y:10}],assets,drops:[],
        sites:[{id:'site',type:'road',x:10,y:10}]};
    const remote={name:'R',visible:true,sources:[],sites:[],assets:remoteAssets,drops:[]};
    const q={colony:{},realm:{home,remotes:{R:{observation:remote}}},hive:{structures:assets,sites:home.sites}};
    q.logistics=mapSupply(q,100);
    return architect.realmInventory(q);
}

test('assesses completed structures once, orders repairs and leaves Census untouched',()=>{
    const data=fixture([asset('spawn','spawn',1200,5000),asset('tower','tower',999,1000),
        asset('road','road',4800,5000,40),asset('box','container',245000,250000,75),
        asset('extension','extension',500,500),asset('badRoad','road',1000,5000,66)]);
    const original=JSON.stringify(data);
    const r=architect.maintenance(data);
    assert.equal(JSON.stringify(data),original);
    assert.equal(r.complete,true);
    assert.equal(r.summary.built,6);
    assert.equal(r.summary.healthy,1);
    assert.deepEqual(r.priorities.urgent,['spawn','badRoad']);
    assert.deepEqual(r.priorities.soon,['tower']);
    assert.deepEqual(r.priorities.routine,['road','box']);
    assert.equal(r.byId.box.essential,true);
    assert.equal(r.byId.site,undefined);
    assert.equal(r.summary.repairHits,13001);
    assert.equal(r.summary.repairEnergy,131);
});

test('uses the first timer, room-specific container intervals and terrain-scaled road loss',()=>{
    const r=architect.maintenance(fixture([asset('box','container',5001,250000,15),
        asset('swamp','road',500,25000,45)], [asset('remote','container',5001,250000,15)]));
    assert.equal(r.byId.box.decay.failureIn,515);
    assert.equal(r.byId.remote.decay.failureIn,115);
    assert.equal(r.byId.swamp.decay.amount,500);
    assert.equal(r.byId.swamp.decay.failureIn,45);
    assert.equal(r.byId.swamp.reason,'imminentDecay');
    assert.equal(r.priorities.urgent[0],'swamp');
    assert.equal(r.remotes.R.summary.decayEnergyPerTick,0.5);
    assert.equal(r.summary.repairEnergy,r.hive.repairEnergy+r.remotes.R.summary.repairEnergy);
});

test('fortifications have no assumed maximum repair obligation, but lethal decay is urgent',()=>{
    const r=architect.maintenance(fixture([asset('wall','constructedWall',1,300000000),
        asset('safe','rampart',301,10000000,1),asset('fragile','rampart',300,10000000,100),
        asset('new','rampart',1,10000000,3)]));
    assert.deepEqual(r.priorities.urgent,['new','fragile']);
    assert.equal(r.byId.safe.priority,'ungraded');
    assert.equal(r.summary.fortifications,4);
    assert.equal(r.summary.ungraded,2);
    assert.equal(r.summary.rampartSurvivalEnergy,4);
    assert.equal(r.summary.repairEnergy,0);
    assert.equal(r.summary.repairHits,0);
});

test('missing timers, IDs and invalid hits do not imply intact or destroyed structures',()=>{
    const r=architect.maintenance(fixture([asset('r','rampart',10,10000),
        asset('bad','road',6000,5000,1),asset('unknown','spawn',undefined,5000),asset(null,'tower',1,1000)]));
    assert.equal(r.complete,false);
    assert.equal(r.summary.unknown,3);
    assert.equal(r.summary.missingTimers,1);
    assert.equal(r.byId.r.decay.failureIn,null);
    assert.equal(r.byId.r.reason,'nextDecayLethal');
    assert.equal(r.summary.urgent,0);
    assert.equal(r.summary.healthy,0);
});

test('lost vision preserves last sighting and excludes remote costs without inventing zero damage',()=>{
    const data=fixture([asset('h','road',3000,5000,100)]);
    data.remotes.R={status:'unseen',lastSeen:55,inventory:null};
    data.summary.excludedRooms=['R'];
    data.summary.complete=false;
    const r=architect.maintenance(data);
    assert.equal(r.complete,false);
    assert.deepEqual(r.remotes.R,{status:'unseen',lastSeen:55,summary:null});
    assert.equal(r.summary.repairEnergy,20);
    assert.equal(r.byId.h.priority,'soon');
});
