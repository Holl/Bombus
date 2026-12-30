const test = require('node:test');
Object.assign(global, {FIND_TOMBSTONES:'tombstones', FIND_RUINS:'ruins'});
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const workforce = require('queen.workforce');
const main = require('main');

Object.assign(global, {
    MOVE:'move', WORK:'work', CARRY:'carry', CLAIM:'claim', TOUGH:'tough',
    HEAL:'heal', ATTACK:'attack', RANGED_ATTACK:'ranged_attack',
    CREEP_LIFE_TIME:1500, CREEP_CLAIM_LIFE_TIME:600, CREEP_SPAWN_TIME:3, HARVEST_POWER:2, CARRY_CAPACITY:50, BUILD_POWER:5,
    REPAIR_POWER:100, UPGRADE_CONTROLLER_POWER:1, DISMANTLE_POWER:50,
    ATTACK_POWER:30, RANGED_ATTACK_POWER:10, HEAL_POWER:12, RANGED_HEAL_POWER:4,
    BODYPART_COST:{move:50,work:100,carry:50,attack:80,ranged_attack:150,heal:250,claim:600,tough:10},
    BOOSTS:{
        work:{UO:{harvest:3},LH:{build:1.5,repair:1.5},GH:{upgradeController:1.5}},
        move:{ZO:{fatigue:2}},carry:{KH:{capacity:2}},
        attack:{UH:{attack:2}},heal:{LO:{heal:2,rangedHeal:2}}
    }
});

let nextId = 0;
function bee(...types) {
    return {id:'id'+nextId++,body:types.map(type=>({type,hits:100})),
        hits:types.length*100,hitsMax:types.length*100,spawning:false,
        memory:{role:'worker',queen:'A',source:'src'}};
}
test.beforeEach(()=>{
    global.Memory = {};
    global.Game = {time:100,creeps:{},rooms:{},spawns:{},flags:{},gcl:{level:1},
        cpu:{getUsed:()=>2,bucket:9500}};
});

test('miner can harvest and dismantle without cargo space',()=>{
    const miner = bee(WORK,WORK,WORK,WORK,WORK,MOVE);
    const p = workforce.assessBee(miner);
    assert.deepEqual(p.design,{parts:{work:5,move:1},cost:550,spawnTicks:18});
    assert.equal(p.capabilities.harvest,10);
    assert.equal(p.capabilities.dismantle,250);
    assert.equal(p.capabilities.fatigueRecovery,2);
    for (const k of ['carry','build','repair','upgrade']) assert.equal(p.capabilities[k],0);
});
test('damage, loss of CARRY and healing change effective power while design persists',()=>{
    const worker = bee(CARRY,WORK,WORK,MOVE);
    const initial = workforce.assessBee(worker);
    Game.time++;
    assert.equal(workforce.assessBee(worker),initial);
    worker.body[0].hits = 45;
    worker.hits = 345;
    Game.time++;
    const injured = workforce.assessBee(worker);
    assert.equal(injured.disabled,0);
    assert.equal(injured.capabilities.build,10);
    worker.body[0].hits = 0;
    worker.body[1].hits = 0;
    worker.hits = 200;
    Game.time++;
    const hurt = workforce.assessBee(worker);
    assert.equal(hurt.design,initial.design);
    assert.equal(hurt.disabled,2);
    assert.deepEqual(hurt.activeParts,{work:1,move:1});
    assert.equal(hurt.capabilities.harvest,2);
    assert.equal(hurt.capabilities.upgrade,0);
    worker.body[1].hits = worker.body[0].hits = 100;
    worker.hits = 400;
    Game.time++;
    assert.deepEqual(workforce.assessBee(worker),initial);
});
test('boost and unboost changes are detected at full health and apply per part',()=>{
    const worker = bee(WORK,WORK,WORK,CARRY,MOVE);
    const original = workforce.assessBee(worker);
    for (const [i,boost] of ['UO','LH','GH','KH','ZO'].entries()) worker.body[i].boost=boost;
    Game.time++;
    const boosted = workforce.assessBee(worker);
    assert.equal(boosted.boosted,5);
    assert.equal(boosted.design,original.design);
    assert.deepEqual(boosted.capabilities,{harvest:10,build:17.5,repair:350,upgrade:3.5,carry:100,
        fatigueRecovery:4,dismantle:150,attack:0,rangedAttack:0,heal:0,rangedHeal:0,claim:0});
    for (const part of worker.body) delete part.boost;
    Game.time++;
    assert.deepEqual(workforce.assessBee(worker),original);
});
test('spawning Bees retain body cost but supply no available power',()=>{
    const warrior = bee(TOUGH,ATTACK,RANGED_ATTACK,HEAL,CLAIM,MOVE);
    warrior.body[1].boost='UH';
    warrior.body[3].boost='LO';
    warrior.spawning=true;
    const p=workforce.assessBee(warrior);
    assert.equal(p.design.cost,1140);
    assert.ok(Object.values(p.capabilities).every(v=>v===0));
    Game.time++;
    warrior.spawning=false;
    const power=workforce.assessBee(warrior).capabilities;
    assert.equal(power.attack,60);
    assert.equal(power.rangedAttack,10);
    assert.equal(power.heal,24);
    assert.equal(power.rangedHeal,8);
    assert.equal(power.claim,1);
});
test('Queen publishes only her own Bee profiles without changing orders or Memory layout',()=>{
    const worker = bee(WORK,CARRY,MOVE);
    worker.spawning=true;
    worker.memory.role='starter';
    const before = JSON.stringify(worker.memory);
    const room = Game.rooms.A = {name:'A',controller:{my:true,level:1},find:()=>[],
        energyAvailable:0,energyCapacityAvailable:300};
    Game.spawns.home = {room,spawning:true};
    Game.creeps.mine = worker;
    Game.creeps.free = {memory:{}};
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_STRUCTURES:2,FIND_SOURCES:3,
        FIND_MY_STRUCTURES:4,FIND_CONSTRUCTION_SITES:5,FIND_DROPPED_RESOURCES:6});
    main.loop();
    const colony = global.bombus.census.queens.A.colony;
    assert.deepEqual(Object.keys(colony),['mine']);
    assert.equal(colony.mine.physical.design.cost,200);
    const report = global.bombus.census.queens.A.composition;
    assert.equal(report.totals.population,1);
    assert.equal(report.byRole.starter.spawning,1);
    assert.deepEqual(global.bombus.census.queens.A.lifecycle.spawning,['mine']);
    assert.equal(JSON.stringify(Memory).includes('lifecycle'),false);
    assert.equal(JSON.stringify(Memory).includes('composition'),false);
    assert.equal(JSON.stringify(worker.memory),before);
    assert.equal(JSON.stringify(Memory).includes('physical'),false);
    assert.deepEqual(Memory.census.empireObject.failedQueens,[]);
});
test('a failed assessment does not prevent emergency spawning',()=>{
    const room = Game.rooms.A = {name:'A',controller:{my:true,level:1},find:()=>[],
        energyAvailable:300,energyCapacityAvailable:300};
    const orders = [];
    Game.spawns.home = {room,spawnCreep(body,name,options) {
        orders.push(options.memory.role);
        return OK;
    }};
    Game.creeps.mine = bee(MOVE,CARRY);
    Game.creeps.mine.spawning = true;
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_STRUCTURES:2,FIND_SOURCES:3,
        FIND_MY_STRUCTURES:4,FIND_CONSTRUCTION_SITES:5,FIND_DROPPED_RESOURCES:6,
        OK:0,ERR_INVALID_ARGS:-10});
    const log = console.log;
    const messages = [];
    const original = workforce.assessColony;
    try {
        console.log = msg=>messages.push(msg);
        workforce.assessColony = ()=>{ throw Error('forced failure'); };
        main.loop();
    } finally {
        console.log = log;
        workforce.assessColony = original;
    }
    assert.match(messages[0],/A\/workforce/);
    assert.equal(messages.length,1);
    assert.deepEqual(orders,['starter']);
    assert.deepEqual(Memory.census.empireObject.failedQueens,[]);
});

function sampleRealm() {
    return {
        home:{name:'A',sources:[{id:'local'},{id:'idle'}]},
        remotes:{R:{observation:{name:'R',visible:false}}}
    };
}

function composition(entries) {
    const colony = {};
    for (const [name, body, assignment] of entries) {
        Game.creeps[name] = body;
        colony[name] = {room:'A', spawning:body.spawning, ...assignment};
    }
    return workforce.assessColony(colony,sampleRealm());
}

test('each breakdown reconciles with the Colony and preserves a remote route across travel',()=>{
    const entries = [
        ['miner',bee(WORK,WORK,MOVE),{role:'harvester',source:'local'}],
        ['worker',bee(WORK,CARRY,MOVE),{role:'worker',source:'local'}],
        ['remote',bee(CARRY,CARRY,MOVE),{role:'remoteWorker',remoteRoom:'R',source:'far'}],
        ['upgrade',bee(WORK,CARRY,MOVE),{role:'upgrader'}],
        ['drone',bee(CARRY,MOVE),{role:'drone'}],
        ['scout',bee(MOVE),{role:'scout',targetRoom:'X',room:'Y'}]
    ];
    const report = composition(entries);
    const {totals, bySource, byRole, byAssignment, byAssignedRoom, byLocation} = report;
    assert.equal(totals.population,6);
    assert.equal(totals.bodyCost,950);
    assert.equal(totals.capabilities.harvest,8);
    assert.equal(totals.capabilities.carry,250);
    assert.deepEqual(totals.allocated,{harvest:4,haulCapacity:150,distributionCapacity:50,upgrade:1});
    assert.equal(byRole.worker.capabilities.harvest,2);
    assert.equal(byRole.worker.allocated.harvest,0);
    assert.equal(byAssignment.haul.population,2);
    assert.equal(bySource.local.allocated.harvest,4);
    assert.equal(bySource.local.allocated.haulCapacity,50);
    assert.equal(bySource.idle.population,0);
    assert.equal(bySource.far.allocated.haulCapacity,100);
    assert.equal(bySource.none.population,3);
    assert.equal(byAssignedRoom.R.population,1);
    assert.equal(byAssignedRoom.X.population,1);
    assert.equal(byLocation.A.population,5);
    assert.equal(byLocation.Y.population,1);
    for (const groups of [bySource,byRole,byAssignment,byAssignedRoom,byLocation]) {
        for (const field of ['population','spawned','spawning','bodyCost']) {
            assert.equal(Object.values(groups).reduce((n,g)=>n+g[field],0),totals[field]);
        }
        for (const key of Object.keys(totals.capabilities)) {
            assert.equal(Object.values(groups).reduce((n,g)=>n+g.capabilities[key],0),totals.capabilities[key]);
        }
    }
    Game.time++;
    entries[2][2].room='R';
    const next=composition(entries);
    assert.equal(next.byLocation.R.population,1);
    assert.equal(next.byLocation.A.population,4);
    assert.deepEqual(next.byAssignedRoom.R,byAssignedRoom.R);
});

test('spawning, boosted and damaged Bees contribute only effective power',()=>{
    const spawning=bee(WORK,MOVE);
    spawning.spawning=true;
    const damaged=bee(WORK,WORK,MOVE);
    damaged.body[0].hits=0;
    damaged.hits=200;
    damaged.body[1].boost='UO';
    const report=composition([
        ['soon',spawning,{role:'harvester',source:'local'}],
        ['hurt',damaged,{role:'harvester',source:'local'}]
    ]);
    const group=report.bySource.local;
    assert.equal(group.population,2);
    assert.equal(group.spawned,1);
    assert.equal(group.spawning,1);
    assert.equal(group.damaged,1);
    assert.equal(group.bodyCost,400);
    assert.equal(group.allocated.harvest,6);
    assert.equal(group.capabilities.harvest,6);
});

test('missing assignments and bodies stay visible without inventing capacity',()=>{
    const report=composition([
        ['missing',bee(WORK,MOVE),{role:'harvester'}],
        ['lost',bee(CARRY,MOVE),{role:'remoteWorker',source:'far'}],
        ['unknown',{},{}]
    ]);
    assert.equal(report.byAssignment.unknown.population,3);
    assert.equal(report.byAssignedRoom.unknown.population,2);
    assert.equal(report.totals.unassessed,1);
    assert.equal(report.totals.allocated.harvest,0);
    assert.equal(report.totals.allocated.haulCapacity,0);
});

test('empty Colony reports known rooms and uncovered sources without phantom workers',()=>{
    const report=composition([]);
    assert.equal(report.totals.population,0);
    assert.equal(report.bySource.local.allocated.harvest,0);
    assert.equal(report.byAssignedRoom.A.population,0);
    assert.equal(report.byAssignedRoom.R.population,0);
    assert.deepEqual(Object.keys(report.byRole),[]);
});

test('Queen reports stay separate when a remote Bee visits another home',()=>{
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_STRUCTURES:2,FIND_SOURCES:3,
        FIND_MY_STRUCTURES:4,FIND_CONSTRUCTION_SITES:5,FIND_DROPPED_RESOURCES:6});
    for (const name of ['A','B']) {
        const room = Game.rooms[name] = {name,controller:{my:true,level:1},find:()=>[]};
        Game.spawns[name] = {room,spawning:true};
    }
    const courier = Game.creeps.courier = bee(CARRY,MOVE);
    courier.room = Game.rooms.B;
    courier.memory = {queen:'A',role:'remoteWorker',remoteRoom:'R',source:{id:'far'}};
    const scout = Game.creeps.scout = bee(MOVE);
    scout.room = Game.rooms.B;
    scout.memory = {queen:'B',role:'scout',targetRoom:'X'};
    const census = require('tools.census');
    census(require('queen').observe);
    const {A,B} = global.bombus.census.queens;
    assert.equal(A.composition.byLocation.B.population,1);
    assert.equal(A.composition.bySource.far.allocated.haulCapacity,50);
    assert.equal(A.composition.byAssignedRoom.R.population,1);
    assert.equal(B.composition.byAssignedRoom.X.population,1);
    assert.equal(B.composition.totals.population,1);
    assert.equal(B.composition.totals.capabilities.carry,0);
    assert.equal(B.composition.bySource.far,undefined);
    delete Game.creeps.courier;
    Game.time++;
    census(require('queen').observe);
    assert.equal(global.bombus.census.queens.A.composition.totals.population,0);
});

function lifecycleFixture() {
    const home = {name:'W0N0', energyNow:200, energyMax:800,
        sources:[{id:'src',x:22,y:10}]};
    const snapshot = {name:home.name, colony:{}, realm:{home, remotes:{}}, hive:{spawns:[]}};
    function spawn(name, remaining, x=10) {
        snapshot.hive.spawns.push(name);
        Game.spawns[name] = {pos:{x,y:10}, spawning:remaining ? {remainingTime:remaining} : null};
    }
    function member(name, ttl, body, assignment={}) {
        Game.creeps[name] = body;
        snapshot.colony[name] = {role:'harvester', source:'src', room:home.name,
            spawning:!!body.spawning,ttl,...assignment};
    }
    function forecast(horizon) {
        workforce.assessColony(snapshot.colony, snapshot.realm);
        return workforce.forecastLifecycle(snapshot,horizon);
    }
    return {spawn, member, forecast, snapshot};
}

test('forecast separates natural deaths from deadlines and sums losses through the horizon',()=>{
    const {spawn, member, forecast} = lifecycleFixture();
    spawn('home',5);
    member('scout',14,bee(MOVE),{role:'scout',targetRoom:'E0N0'});
    member('miner',20,bee(WORK,WORK,MOVE));
    member('worker',101,bee(CARRY,MOVE),{role:'worker'});
    const f = forecast();
    assert.deepEqual(f.departures.map(row=>row.name),['scout','miner','worker']);
    assert.equal(f.departures[0].expiresAt,114);
    assert.equal(f.departures[1].capabilitiesLost.harvest,4);
    assert.equal(f.expiring.population,2);
    assert.equal(f.expiring.bodyCost,300);
    assert.equal(f.expiring.allocated.harvest,4);
    assert.equal(f.expiring.allocated.haulCapacity,0);
    const [miner,scout] = f.replacements;
    assert.equal(miner.name,'miner');
    assert.equal(miner.spawnTicks,9);
    assert.equal(miner.travelMin,10);
    assert.equal(miner.latestStart,1);
    assert.equal(miner.startIn,5);
    assert.equal(miner.slack,-4);
    assert.equal(miner.affordableNow,false);
    assert.equal(scout.startIn,14);
    assert.equal(scout.spawnOnly,true);
    assert.equal(scout.slack,-3);
    assert.equal(f.summary.atRisk,2);
    assert.equal(f.summary.averageTTL,45);
    assert.equal(forecast(14).expiring.population,1);
});

test('CLAIM lifespan, current damage and spawning work have separate accounting',()=>{
    const {spawn, member, forecast} = lifecycleFixture();
    spawn('one',7);
    spawn('two',0);
    const reserver = bee(CLAIM,MOVE);
    reserver.body[0].hits=0;
    reserver.hits=100;
    member('reserver',30,reserver,{role:'reserver',remoteRoom:'E0N0'});
    member('miner',45,bee(WORK,MOVE));
    const pending=bee(WORK,MOVE);
    pending.spawning=true;
    member('pending',undefined,pending);
    const f=forecast();
    assert.deepEqual(f.spawning,['pending']);
    assert.equal(f.replacements.length,2);
    assert.equal(f.summary.replacementCost,800);
    assert.equal(f.summary.energyPerTick,650/600+150/1500);
    assert.equal(f.summary.spawnTicksPerTick,6/600+6/1500);
    assert.equal(f.summary.spawnLoad,(6/600+6/1500)/2);
    assert.equal(f.departures[0].capabilitiesLost.claim,0);
    assert.equal(f.replacements[0].spawn,'two');
    assert.equal(f.replacements[1].startIn,6);
    assert.deepEqual(f.spawnAvailability,[{name:'one',free:7},{name:'two',free:0}]);
});

test('simultaneous replacements obey the Queen start limit and never overlap a spawn',()=>{
    const {spawn, member, forecast} = lifecycleFixture();
    spawn('one',0);
    spawn('two',0);
    for (const name of ['a','b','c','d']) member(name,16,bee(WORK,MOVE));
    const f=forecast();
    assert.deepEqual(f.replacements.map(row=>row.startIn),[0,1,6,7]);
    assert.deepEqual(f.replacements.map(row=>row.slack),[0,-1,-6,-7]);
    assert.equal(f.summary.atRisk,3);
    assert.equal(f.summary.spawnLoad,4*6/1500/2);
});

test('remote travel across the meridian falls back to spawn-only without vision',()=>{
    const {spawn, member, forecast, snapshot} = lifecycleFixture();
    spawn('west',0,47);
    snapshot.realm.remotes.E0N0={observation:{name:'E0N0',sources:[{id:'far',x:5,y:10}]}};
    member('remote',100,bee(CARRY,MOVE),{role:'remoteWorker',remoteRoom:'E0N0',source:'far'});
    const visible=forecast();
    assert.equal(visible.replacements[0].travelMin,6);
    assert.equal(visible.expiring.allocated.haulCapacity,50);
    snapshot.realm.remotes.E0N0.observation={name:'E0N0',visible:false};
    const unseen=forecast().replacements[0];
    assert.equal(unseen.travelMin,null);
    assert.equal(unseen.spawnOnly,true);
    assert.equal(unseen.latestStart,94);
});

test('unavailable bodies and spawns cannot create fictitious replacement slots',()=>{
    const {spawn, member, forecast} = lifecycleFixture();
    spawn('inactive',0);
    Game.spawns.inactive.isActive=()=>false;
    member('tooLarge',8,bee(CLAIM,CLAIM,MOVE));
    member('small',9,bee(WORK,MOVE));
    const f=forecast();
    assert.equal(f.summary.spawnLoad,null);
    assert.equal(f.summary.atRisk,2);
    assert.equal(f.replacements[0].blocked,'bodyExceedsCapacity');
    assert.equal(f.replacements[1].blocked,'noKnownSpawnAvailability');
    spawn('ready',0);
    assert.equal(forecast().replacements[1].startIn,0);
});

test('unknown TTL or missing physical data stays explicit, and empty forecasts are safe',()=>{
    const {spawn, member, forecast} = lifecycleFixture();
    spawn('home',0);
    assert.equal(forecast().summary.averageTTL,null);
    member('unknown',undefined,bee(WORK,MOVE));
    member('missing',0,{});
    const f=forecast();
    assert.deepEqual(f.unknownLifetime,['unknown']);
    assert.deepEqual(f.unassessed,['missing']);
    assert.equal(f.departures[0].capabilitiesLost,null);
    assert.equal(f.expiring.unassessed,1);
    assert.equal(f.replacements.length,0);
    assert.equal(f.summary.replacementCost,150);
});

test('a deadline today distinguishes energy shortfall from future demand',()=>{
    const {spawn,member,forecast,snapshot}=lifecycleFixture();
    spawn('home',0);
    member('miner',19,bee(WORK,WORK,MOVE));
    const first=forecast();
    assert.equal(first.summary.dueNow,1);
    assert.equal(first.summary.atRisk,1);
    assert.equal(first.replacements[0].slack,0);
    assert.equal(first.replacements[0].risk,'energyShortfall');
    snapshot.realm.home.energyNow=250;
    Game.time++;
    const second=forecast();
    assert.equal(second.summary.atRisk,0);
    assert.equal(second.replacements[0].affordableNow,true);
    assert.equal(first.replacements[0].risk,'energyShortfall');
});

test('relief counts only mobile, cross-trained, active home Bees without changing their duties',()=>{
    const report=composition([
        ['a',bee(WORK,CARRY,MOVE),{role:'carpenter',ttl:50}],
        ['b',bee(WORK,CARRY,MOVE),{role:'upgrader',ttl:50}],
        ['c',bee(WORK,MOVE),{role:'upgrader',ttl:50}],
        ['d',bee(WORK,CARRY),{role:'carpenter',ttl:50}],
        ['e',bee(WORK,CARRY,MOVE),{role:'carpenter',ttl:50,room:'R'}],
        ['f',bee(WORK,CARRY,MOVE),{role:'upgrader',ttl:50,spawning:true}],
        ['g',bee(WORK,CARRY,MOVE),{role:'upgrader',ttl:0}]
    ]);
    assert.deepEqual(report.relief,{carpenters:1,upgraders:1});
    assert.equal(report.byAssignment.maintain.population,3);
    assert.equal(report.byAssignment.upgrade.population,4);
});
