const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const {assess} = require('queen.independence');
const {forecast} = require('queen.forecast');
const reserves = require('queen.reserves');
const {mapSupply} = require('tools.logistics');
const workforce = require('queen.workforce');
const architect = require('queen.architect');

Object.assign(global, {MOVE:'move', CARRY:'carry', WORK:'work', CLAIM:'claim',
    BODYPART_COST:{move:50,carry:50,work:100}, CREEP_LIFE_TIME:1500, CREEP_SPAWN_TIME:3,
    HARVEST_POWER:2, CARRY_CAPACITY:50, BUILD_POWER:5, REPAIR_POWER:100,
    UPGRADE_CONTROLLER_POWER:1, DISMANTLE_POWER:50, REPAIR_COST:0.01,
    STRUCTURE_CONTAINER:'container', STRUCTURE_TOWER:'tower', STRUCTURE_WALL:'constructedWall',
    STRUCTURE_RAMPART:'rampart', STRUCTURE_ROAD:'road', ENERGY_DECAY:1000});

let time = 0;
function queen(stored=0, prepare=()=>{}) {
    const tick = time += 2000;
    const home = {name:'A',storage:stored ? 'store' : false,energyNow:500,energyMax:800,
        assets:[],drops:[],sites:[],sources:[{id:'src',x:20,y:10}],demand:[],hostiles:[],downgrade:5000};
    const q = {name:'A',realm:{home,remotes:{}},colony:{},
        hive:{spawns:['one'],idleSpawns:['one'],structures:home.assets,sites:[]}};
    global.Game = {time:tick,creeps:{},spawns:{one:{pos:{x:10,y:10}}}};
    function add(role, parts, ttl, source) {
        Game.creeps[role] = {id:role,body:parts.map(type=>({type,hits:100})),
            hits:parts.length*100,hitsMax:parts.length*100};
        q.colony[role] = {role,room:'A',source,ttl};
    }
    add('harvester',[WORK,WORK,MOVE],500,'src');
    if (stored) {
        add('collector',[MOVE,CARRY],700,'src');
        add('drone',[MOVE,CARRY],800);
        add('upgrader',[MOVE,CARRY,WORK],900);
    } else add('worker',[MOVE,CARRY,WORK],700,'src');
    const perTick = {harvested:5,spent:1,spawnSpent:0,decayEstimate:0,unexplained:0,
        bySource:{src:5},minedBySource:{src:5},homeDelivered:3,imports:0};
    q.flows = {tick,trends:{100:{samples:100,perTick},1500:{samples:200,perTick}}};
    prepare(q,add);
    q.inventory = {tick, complete:true, spawn:{available:home.energyNow,capacity:home.energyMax,
        deficit:home.energyMax-home.energyNow},rooms:{A:{energy:{storage:stored,terminal:0,container:0}}}};
    q.composition = workforce.assessColony(q.colony,q.realm);
    q.logistics = mapSupply(q,tick);
    const routes = {src:{1500:{ticks:200,refill:stored?0:100,storage:stored?100:0}}};
    if (stored) routes.store = {1500:{ticks:200,refill:100}};
    q.logistics.performance = {tick,routes};
    q.lifecycle = workforce.forecastLifecycle(q);
    q.forecast = forecast(q);
    q.reserve = reserves.assess(q);
    q.realm.maintenance = architect.maintenance(architect.realmInventory(q));
    return q;
}
const report = q => assess(q,Game.time);

test('one ground route with a Worker can sustain a young Queen below the imperial floor',()=>{
    const q = queen();
    const before = JSON.stringify(q);
    const result = report(q);
    assert.equal(q.logistics.sources.src.state,'ground');
    assert.equal(q.reserve.eligible,500);
    assert.equal(result.status,'independent');
    assert.deepEqual(result.reasons,[]);
    assert.equal(result.controller.capable,1);
    assert.equal(result.replacements.cost,450);
    assert.deepEqual(result.supply.delivering,['src']);
    assert.equal(JSON.stringify(q),before);
    assert.equal(report(queen(5000)).status,'independent');
});

test('the first 100 consecutive observations establish independence from actual route and flow reports',()=>{
    const activity = require('tools.activity');
    const routes = require('tools.routes');
    const flows = require('queen.flows');
    Object.assign(global,{EVENT_HARVEST:5,EVENT_TRANSFER:12,EVENT_BUILD:4,EVENT_REPAIR:7,
        EVENT_UPGRADE_CONTROLLER:9,RESOURCE_ENERGY:'energy',STRUCTURE_SPAWN:'spawn',
        STRUCTURE_EXTENSION:'extension',OK:0});
    const q = queen();
    const worker = Game.creeps.worker;
    const home = q.realm.home;
    const pile = {id:'pile',x:19,y:10,energy:10};
    const spawn = {id:'spawn',type:'spawn',my:true,hits:5000,hitsMax:5000};
    home.assets.push(spawn);
    home.drops.push(pile);
    worker.pickup = worker.transfer = ()=>OK;
    const harvest = {event:EVENT_HARVEST,objectId:'harvester',data:{amount:4,targetId:'src'}};
    const refill = {event:EVENT_TRANSFER,objectId:'worker',data:{amount:6,
        targetId:'spawn',resourceType:'energy'}};
    Game.rooms = {A:{getEventLog:()=>worker.store.energy ? [harvest] : [harvest,refill]}};
    q.inventory.salvageIds=[];
    for (let i=0;i<=100;i++) {
        Game.time++;
        // Four harvested and one lost to decay per tick. Deliver every other tick.
        worker.store={energy:i%2 ? 6 : 0};
        home.energyNow=500+6*Math.floor(i/2);
        q.inventory.spawn.available=home.energyNow;
        q.inventory.spawn.deficit=home.energyMax-home.energyNow;
        q.colony.worker.energy=worker.store.energy;
        if (worker.store.energy) activity.act(worker,'transfer',spawn,'energy');
        else activity.act(worker,'pickup',pile);
        activity.finish({A:q});
        q.inventory.tick=Game.time;
        q.inventory.resources={energy:{total:510+3*i}};
        q.flows=flows.observe(q);
        q.composition=workforce.assessColony(q.colony,q.realm);
        q.logistics=mapSupply(q,Game.time);
        q.logistics.performance=routes.measure(q);
        q.lifecycle=workforce.forecastLifecycle(q);
        q.forecast=forecast(q);
        q.reserve=reserves.assess(q);
        q.realm.maintenance=architect.maintenance(architect.realmInventory(q));
        assert.equal(report(q).status,i<100 ? 'unknown' : 'independent',String(Game.time));
    }
    assert.equal(report(q).supply.samples,100);
    assert.deepEqual(report(q).supply.delivering,['src']);
});

test('a large stockpile cannot replace a local chain or a working distribution leg',()=>{
    const q = queen(500000);
    q.logistics.performance.routes.store[1500].refill=0;
    q.logistics.performance.routes.remote={1500:{ticks:200,refill:300}};
    const r = report(q);
    assert.equal(r.status,'fragile');
    assert.deepEqual(r.reasons,['noLocalDelivery']);
    const lost = queen(500000,q=>delete q.colony.harvester);
    assert.equal(lost.reserve.shortfall,0);
    assert.ok(report(lost).reasons.includes('noLocalChain'));
    const stopped = queen(500000);
    stopped.flows.trends[1500].perTick.minedBySource={remote:10};
    assert.deepEqual(report(stopped).reasons,['noLocalHarvest']);
});

test('a full pool with no observed refill or a new route leaves delivery unproven',()=>{
    const q = queen();
    const route = q.logistics.performance.routes.src[1500];
    route.refill=0;
    q.inventory.spawn.deficit=0;
    assert.equal(report(q).status,'unknown');
    assert.deepEqual(report(q).reasons,['deliveryHistory']);
    q.inventory.spawn.deficit=200;
    route.ticks=10;
    assert.equal(report(q).status,'unknown');
    const newDrone=queen(5000);
    delete newDrone.logistics.performance.routes.store;
    assert.equal(report(newDrone).status,'unknown');
});

test('a cold start and a depleted source are inconclusive without proof of failure',()=>{
    const cold=queen(0,q=>q.flows.trends=null);
    assert.ok(cold.reserve.shortfall>0);
    assert.equal(report(cold).status,'unknown');
    const depleted=queen(0,q=>{
        q.realm.home.sources[0].energy=0;
        q.flows.trends[1500].perTick.minedBySource={};
    });
    assert.equal(report(depleted).status,'unknown');
    assert.deepEqual(report(depleted).reasons,['awaitingRegeneration']);
});

test('blocked spawning requires assistance, temporary depletion or a busy spawn does not',()=>{
    const inactive = queen(500000,()=>Game.spawns.one.isActive=()=>false);
    assert.equal(report(inactive).status,'dependent');
    assert.equal(report(inactive).reasons[0],'cannotSpawnStarter');
    const busy = queen(5000,q=>{
        Game.spawns.one.spawning={remainingTime:20};
        q.hive.idleSpawns=[];
        q.realm.home.energyNow=0;
    });
    assert.equal(report(busy).status,'independent');
    const starting = queen(0,(q,add)=>{
        q.realm.home.energyNow=0;
        q.colony={};
        add('starter',[MOVE,CARRY,WORK],1000);
    });
    assert.equal(report(starting).status,'fragile');
    assert.equal(report(starting).recovery.starters,1);
    assert.ok(report(starting).reasons.includes('recoveryShortfall'));
});

test('late essential Bees matter, discretionary jobs do not spend the recovery reserve',()=>{
    const late = queen(500000,q=>q.colony.harvester.ttl=5);
    assert.equal(report(late).status,'fragile');
    assert.deepEqual(report(late).replacements.firstRisk,{name:'harvester',dueIn:0,risk:'late'});
    const scout = queen(0,(q,add)=>{
        add('scout',[MOVE,MOVE,MOVE,MOVE],1);
        q.colony.harvester.ttl=45;
        q.realm.home.energyNow=700;
    });
    assert.equal(scout.reserve.firstDeadlineBelowTargetIn,28);
    assert.equal(report(scout).status,'independent');
    assert.equal(report(scout).replacements.count,2);
});

test('a temporary projected gap is visible even with a positive long-term rate',()=>{
    const q = queen(0,q=>q.colony.harvester.ttl=45);
    assert.equal(q.reserve.shortfall,0);
    assert.equal(q.reserve.windows[1500].projectedShortfall,0);
    const r = report(q);
    assert.equal(r.status,'fragile');
    assert.deepEqual(r.replacements.firstShortfall,{name:'harvester',dueIn:28,gap:88});
});

test('imports cannot cover recurring replacement costs in the independence forecast',()=>{
    const q = queen(500000,q=>Object.assign(q.flows.trends[1500].perTick,{spent:5,imports:20}));
    assert.equal(report(q).status,'fragile');
    assert.deepEqual(report(q).reasons,['unsustainableReplacements']);
});

test('controller coverage excludes spawning, immobile and absent Bees and other roles',()=>{
    for (const change of [
        q=>q.colony.upgrader.spawning=true,
        q=>q.colony.upgrader.room='R',
        ()=>Game.creeps.upgrader.body[0].hits=0,
        ()=>Game.creeps.upgrader.body[2].hits=0
    ]) {
        const q=queen(5000,(q,add)=>{add('carpenter',[MOVE,WORK,CARRY],300); change(q);});
        assert.equal(report(q).controller.capable,0);
        assert.ok(report(q).reasons.includes('controllerUncovered'));
    }
    const near = queen(5000,q=>q.realm.home.downgrade=100);
    assert.deepEqual(report(near).reasons,['downgradeSoon']);
});

test('essential damage counts separately from remote wear and discretionary repairs',()=>{
    const q = queen(5000,q=>q.realm.home.assets.push(
        {id:'extension',type:'extension',hits:20,hitsMax:100},
        {id:'one',type:'spawn',hits:50,hitsMax:100}));
    const maintenance=q.realm.maintenance;
    maintenance.byId.remote={room:'R',essential:true};
    maintenance.priorities.urgent.push('remote');
    const r=report(q);
    assert.deepEqual(r.infrastructure,{urgent:[],soon:['one'],repairers:0});
    assert.deepEqual(r.reasons,['repairsUncovered']);
    const repaired = queen(5000,(q,add)=>{
        q.realm.home.assets.push({id:'one',type:'spawn',hits:50,hitsMax:100});
        add('carpenter',[MOVE,WORK,CARRY],300);
    });
    assert.equal(report(repaired).status,'independent');
    const critical=queen(5000,q=>q.realm.home.assets.push({id:'one',type:'spawn',hits:20,hitsMax:100}));
    assert.ok(report(critical).reasons.includes('urgentInfrastructure'));
});

test('partial, cold and stale reports cannot establish independence',()=>{
    for (const change of [
        q=>q.flows.trends[1500].samples=99, q=>q.flows.trends=null,
        q=>q.forecast.complete=false, q=>q.realm.maintenance.complete=false,
        q=>q.forecast.deadlines[0].projectedBalance=null,
        q=>q.forecast.hiveWork.downgradeIn=null, q=>q.reserve.tick--,
        q=>q.lifecycle.tick--,q=>q.logistics.performance.tick--,q=>delete q.composition
    ]) {
        const q=queen(5000);
        change(q);
        assert.equal(report(q).status,'unknown',String(change));
        assert.ok(report(q).reasons.length);
    }
});

test('independence and centralized distribution require different evidence',()=>{
    const young=queen();
    assert.equal(report(young).supply.economy,'direct');
    assert.equal(report(young).status,'independent');
    const q=queen(500000);
    const routes=q.logistics.performance.routes;
    routes.src[1500].refill=100;
    assert.equal(report(q).supply.economy,'transitioning');
    routes.src.collectorDeposit=Game.time-1;
    assert.equal(report(q).supply.economy,'centralized');
    routes.store[1500].refill=0;
    assert.equal(report(q).supply.economy,'transitioning');
    assert.equal(report(q).status,'independent');
    routes.store[1500].refill=100;
    routes.store[1500].ticks=99;
    assert.equal(report(q).supply.economy,'transitioning');
    routes.store[1500].ticks=100;
    q.colony.collector.spawning=true;
    assert.equal(report(q).supply.economy,'transitioning');
    q.colony.collector.spawning=false;
    routes.src.collectorDeposit=Game.time-1501;
    assert.equal(report(q).supply.economy,'transitioning');
});
