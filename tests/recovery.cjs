// Run with node --test tests/recovery.cjs. Resolve Screeps modules by filename.
const test = require('node:test');
Object.assign(global, {FIND_TOMBSTONES:'tombstones', FIND_RUINS:'ruins'});
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
for (const key of [
    'FIND_SOURCES','FIND_SOURCES_ACTIVE','FIND_MY_STRUCTURES','FIND_STRUCTURES',
    'FIND_MY_SPAWNS','FIND_HOSTILE_CREEPS','FIND_MY_CREEPS','FIND_CONSTRUCTION_SITES',
    'FIND_DROPPED_RESOURCES','STRUCTURE_SPAWN','STRUCTURE_EXTENSION','STRUCTURE_TOWER',
    'STRUCTURE_CONTAINER','STRUCTURE_CONTROLLER','STRUCTURE_WALL','STRUCTURE_RAMPART','STRUCTURE_ROAD','MOVE','WORK','CARRY'
]) global[key] = key;
Object.assign(global, {CARRY_CAPACITY:50, CREEP_SPAWN_TIME:3, RESOURCE_ENERGY:'energy', ENERGY_DECAY:1000, REPAIR_COST:0.01, OK:0, ERR_NOT_ENOUGH_ENERGY:-6,
    ERR_INVALID_ARGS:-10, ERR_NOT_IN_RANGE:-9, _: {difference:(a,b)=>a.filter(x=>!b.includes(x))}});
global.BODYPART_COST = {MOVE:50, WORK:100, CARRY:50};
const main = require('main');
const census = require('tools.census');
const helpers = require('tools.beeFunctions');
let calls, objects, errors;
const log = console.log;
test.beforeEach(() => {
    calls = [];
    objects = {};
    errors = [];
    console.log = msg => errors.push(msg);
    global.Memory = {};
    global.Game = {rooms:{}, spawns:{}, creeps:{}, flags:{}, gcl:{level:1}, time:100,
        cpu:{getUsed:()=>3, bucket:9000}, getObjectById:id=>objects[id] || null};
});
test.afterEach(() => {
    console.log = log;
    assert.deepEqual(errors, []);
});
function homeRoom(name='W1N1', energy=300) {
    const room = Game.rooms[name] = {name, controller:{my:true,level:1},
        energyAvailable:energy, energyCapacityAvailable:1300};
    const spawn = Game.spawns[name] = objects[name] = {room, name, id:name, my:true,
        structureType:STRUCTURE_SPAWN, store:{getFreeCapacity:()=>Math.max(0,300-energy)},
        spawnCreep(body, id, {memory}) {
            calls.push({body,id,memory});
            return room.result || OK;
        }};
    const source = objects[name+'src'] = {id:name+'src',pos:{findInRange:()=>[]}};
    room.find = type => ({
        [FIND_SOURCES]:[source], [FIND_SOURCES_ACTIVE]:[source], [FIND_MY_STRUCTURES]:[spawn], [FIND_MY_SPAWNS]:[spawn]
    })[type] || [];
    return room;
}

test('blank memory and no spawns survive consecutive ticks', () => {
    main.loop();
    Game.time++;
    main.loop();
    assert.equal(Memory.census.version,1);
    assert.equal(Memory.census.tick,101);
    assert.equal(Memory.bombusStats.bucket,9000);
});
test('partial legacy memory preserves strategy and resets remote assignments', () => {
    homeRoom();
    Memory.census = {queenObject:{W1N1:{remoteRooms:{X:{reserverBee:true, sources:[]}}}},
        empireObject:{dangerousRooms:['X']}};
    census();
    assert.deepEqual(Memory.census.empireObject.dangerousRooms,['X']);
    assert.equal(Memory.census.queenObject.W1N1.remoteRooms.X.reserverBee,false);
});
test('spawn loss keeps owned room and orphans visible, then adopts a local worker', () => {
    const room = Game.rooms.X = {name:'X',controller:{my:true}};
    for (const role of ['worker','harvester','reserver']) {
        Game.creeps[role] = {room,memory:{queen:'X',role,source:'gone',deliveryTargetID:'gone'}};
    }
    census();
    assert.deepEqual(Memory.census.empireObject.spawnlessRooms,['X']);
    assert.equal(Memory.census.empireObject.orphans.length,3);
    Game.creeps.worker.room = homeRoom();
    census();
    assert.equal(Game.creeps.worker.memory.source,'W1N1src');
    assert.equal(Game.creeps.worker.memory.deliveryTargetID,undefined);
    assert.equal(Memory.census.empireObject.orphans.length,2);
});
test('depleted hive saves for 200, then creates a starter', () => {
    const room = homeRoom('A',199);
    main.loop();
    assert.equal(calls.length,0);
    const wait=Memory.bombusGovernance.queens.A.decisions.find(d=>d.category==='workforce');
    assert.equal(wait.decision,'deferred');
    assert.equal(wait.evidence.cost,200);
    assert.match(global.bombus.explain('A','workforce'),/199 energy/);
    Memory=JSON.parse(JSON.stringify(Memory));
    room.energyAvailable = 200;
    Game.time++;
    main.loop();
    assert.deepEqual(calls[0].body,[MOVE,WORK,CARRY]);
    assert.equal(Memory.census.queenObject.A.spawnResult.code,OK);
    assert.match(global.bombus.explain('A','workforce'),/accepted starter_A_101/);
    const restart = global.bombus.census.queens.A.protections.findings.recovery.details;
    assert.equal(restart.spent,200);
    assert.equal(restart.ready,0);
    assert.equal(restart.starterIn,9);
    assert.match(global.bombus.protections('A'),/Starter in 9 ticks/);
    assert.match(global.bombus.explain('A','workforce',1),/199 energy/);
    assert.equal(global.bombus.scheduler.systems.decisions.calls,1);
    assert.equal(Memory.census.queenObject.A.spawnAttempts,undefined);
});
test('high capacity collapse and simultaneous recoveries use unique names', () => {
    homeRoom('A',1300);
    homeRoom('B',600);
    main.loop();
    assert.equal(new Set(calls.map(c=>c.id)).size,2);
    assert.ok(calls.every(c=>c.memory.role==='starter'));
});
test('an invalid governance record cannot block recovery in that Hive or another Queen',()=>{
    homeRoom('A');
    homeRoom('B');
    const bad={home:'A',reign:1,policies:'bad'};
    Memory.bombusGovernance={version:1,queens:{A:bad}};
    main.loop();
    assert.match(errors.shift(),/A\/governance.*Invalid policies/);
    assert.equal(Memory.bombusGovernance.queens.A,bad);
    assert.equal(bad.policies,'bad');
    assert.equal(Memory.bombusGovernance.queens.B.lastSeen,100);
    assert.deepEqual(calls.map(c=>c.memory.queen),['A','B']);
    assert.ok(calls.every(c=>c.memory.role==='starter'));
});
test('the live loop restores governance after a Census reset without restoring old queues',()=>{
    homeRoom('A');
    Memory.census={queenObject:{A:{season:{tick:90,current:'fall',since:20,established:true}}}};
    main.loop();
    const a=Memory.bombusGovernance.queens.A;
    assert.equal(a.season.current,'fall');
    assert.equal(a.season.tick,100);
    assert.equal(a.season.since,20);
    assert.equal(global.bombus.scheduler.systems.governance.calls,1);
    a.priorities.push('protectSupply');
    Memory=JSON.parse(JSON.stringify(Memory));
    delete Memory.census;
    Game.time++;
    main.loop();
    assert.equal(global.bombus.census.queens.A.season.current,'fall');
    assert.equal(Memory.census.queenObject.A.season.since,20);
    assert.equal(Memory.bombusGovernance.queens.A.createdAt,100);
    assert.deepEqual(Memory.bombusGovernance.queens.A.priorities,['protectSupply']);
    assert.equal(Memory.census.queenObject.A.priorities,undefined);
    assert.equal(Memory.census.queenObject.A.phase,'spring');
});
test('failed spawn is recorded and retried on the next tick', () => {
    const room = homeRoom();
    room.result = ERR_NOT_ENOUGH_ENERGY;
    main.loop();
    assert.equal(Memory.census.queenObject.W1N1.spawnResult.code,-6);
    room.result = OK;
    Game.time++;
    main.loop();
    assert.equal(calls.length,2);
    assert.equal(Memory.census.queenObject.W1N1.spawnResult.code,0);
    const attempts=Memory.bombusGovernance.queens.W1N1.decisions.filter(d=>d.category==='workforce');
    assert.deepEqual(attempts.map(d=>d.evidence.code),[-6,0]);
});
test('starter progresses to a miner then a worker', () => {
    const room = homeRoom();
    Game.creeps.first = {spawning:true,room,memory:{queen:room.name, role:'starter'}};
    main.loop();
    assert.equal(calls[0].memory.role,'harvester');
    const g=Memory.bombusGovernance.queens.W1N1;
    assert.equal(g.handoffs.W1N1src.path,'queen');
    assert.match(global.bombus.explain('W1N1','handoff'),/source coverage.*accepted/);
    Game.creeps[calls[0].id] = {spawning:true,room,memory:calls[0].memory};
    Game.time++;
    main.loop();
    assert.equal(calls[1].memory.role,'worker');
    assert.equal(g.handoffs.W1N1src.status,'spawning');
});
test('reserved delivery removes the current request before a second hauler selects it', () => {
    const room = homeRoom('A',250);
    Game.creeps.one = {room,store:{energy:50},memory:{queen:'A',role:'worker',deliveryTargetID:'A'}};
    census();
    assert.equal(helpers.deliver({memory:{}}, Memory.census.queenObject.A),false);
});
test('missing site and depleted container fall back to dropped energy', () => {
    const bee = {memory:{pickupID:'missing'},pickup:drop=>calls.push(drop.id)};
    const source = {pos:{findInRange:type=>type===FIND_DROPPED_RESOURCES?[{id:'drop'}]:[]}};
    helpers.collectEnergy(bee,source);
    objects.old = {structureType:STRUCTURE_CONTAINER,store:{energy:0},pos:{isNearTo:()=>true}};
    bee.memory.pickupID='old';
    helpers.collectEnergy(bee,source);
    assert.deepEqual(calls,['drop','drop']);
    assert.equal(bee.memory.pickupID,undefined);
});
test('miner retries failed construction without resubmitting every tick', () => {
    const source = objects.src = {id:'src',pos:{findInRange:()=>[]}};
    const bee = {memory:{container:1},pos:{isNearTo:()=>true},harvest:()=>OK,
        room:{createConstructionSite:()=>calls.push(Game.time)}};
    for (Game.time of [100,101,110]) helpers.mineSource(bee,source);
    assert.deepEqual(calls,[100,110]);
});
test('broken starter cannot stop other rooms or spam errors', () => {
    const room = homeRoom('A');
    homeRoom('B');
    Game.creeps.broken = {room,memory:{queen:'A',role:'starter'}};
    main.loop();
    Game.time++;
    main.loop();
    assert.equal(calls.filter(c=>c.memory.queen==='B').length,2);
    assert.match(errors.shift(),/A\/starter/);
});
test('defense runs before census failure and stale plans are skipped', () => {
    const room = homeRoom();
    room.find = type => {
        if (type===FIND_HOSTILE_CREEPS) return [{owner:{username:'hostile'}}];
        if (type===FIND_MY_STRUCTURES) return [{attack:()=>calls.push('defend')}];
        throw Error('broken census');
    };
    main.loop();
    assert.deepEqual(calls,['defend']);
    assert.match(errors.shift(),/broken census/);
});
test('starter harvests and refills the spawn on successive ticks', () => {
    const room = homeRoom('A',0);
    const bee = Game.creeps.s = {room,memory:{queen:'A',role:'starter'},
        store:{energy:0,getFreeCapacity:()=>50-bee.store.energy},
        pos:{findClosestByRange:items=>Array.isArray(items)?items[0]:objects.A},
        harvest:target=>calls.push(target.id),transfer:target=>calls.push(target.id)};
    main.loop();
    bee.store.energy=50;
    Game.time++;
    main.loop();
    assert.deepEqual(calls,['Asrc','A']);
});
test('completed site is replaced with a stocked container, then worker delivers', () => {
    const room = homeRoom('A',0);
    const container = {id:'box',structureType:STRUCTURE_CONTAINER,store:{energy:80}};
    objects.Asrc.pos.findInRange = (type,range,opts) => [container].filter(opts.filter);
    const bee = Game.creeps.w = {room,store:{energy:0},
        memory:{role:'worker',queen:'A',pickupID:'oldsite',source:'Asrc'},
        withdraw:target=>calls.push(target.id), transfer:target=>calls.push(target.id)};
    main.loop();
    assert.equal(bee.memory.pickupID,'box');
    bee.store.energy=50;
    bee.memory.deliveryTargetID='destroyed';
    Game.time++;
    main.loop();
    assert.deepEqual(calls,['box','A']);
});
test('Workers seed Storage and protect refills until a Drone takes over',()=>{
    const room=homeRoom('A',0);
    room.storage={id:'vault',store:{energy:0,getFreeCapacity:()=>1000}};
    const worker=require('bee.worker'), drone=require('bee.drone');
    const hive={storage:'vault',bees:{worker:['w'],drone:['d']},thirstyStructures:[]};
    Game.creeps.w={room,store:{energy:50},memory:{},transfer:t=>calls.push(t.id)};
    Game.creeps.d={room,spawning:true,store:{energy:0},memory:{},withdraw:t=>calls.push('from '+t.id)};
    worker('A',hive);
    hive.thirstyStructures=[{id:'A',thirst:300}];
    worker('A',hive);
    Game.creeps.d.spawning=false;
    worker('A',hive);
    room.storage.store.energy=50;
    drone('A',hive);
    hive.thirstyStructures=[];
    drone('A',hive);
    assert.deepEqual(calls,['vault','A','vault','from vault']);
});
test('unseen remote source sends worker toward its assigned room', () => {
    global.RoomPosition = class {constructor(x,y,name){this.roomName=name;}};
    const room = homeRoom('A',0);
    Game.creeps.w = {room,store:{energy:0},
        memory:{role:'remoteWorker',queen:'A',remoteRoom:'B',source:{id:'unknown'}},
        moveTo:target=>calls.push(target.roomName)};
    main.loop();
    assert.deepEqual(calls,['B']);
});

test('imperial index classifies bees once without inspecting rooms', () => {
    const room = homeRoom('A');
    Game.spawns.second = {room,name:'second', spawning:true};
    room.find = () => { throw Error('unexpected scan'); };
    let passes = 0;
    Game.creeps = new Proxy({
        local:{memory:{queen:'A',role:'worker'}},
        free:{memory:{swarmName:'red'}}, lost:{memory:{queen:'X',role:'reserver'}}
    }, {ownKeys(obj) { passes++; return Reflect.ownKeys(obj); }});
    Memory.creeps = {dead:{},local:{}};
    Memory.flags = {gone:{}};
    const index = census.imperialCensus();
    assert.equal(passes,1);
    assert.deepEqual(index.empireObject.queens,['A']);
    assert.deepEqual(index.spawns.A,['A','second']);
    assert.deepEqual(index.beesByQueen.A,['local']);
    assert.deepEqual(index.empireObject.freeBee,['free']);
    assert.deepEqual(index.empireObject.swarmArray.red,['free']);
    assert.deepEqual(index.empireObject.orphans,['lost']);
    assert.deepEqual(Memory.creeps,{local:{}});
    assert.deepEqual(Memory.flags,{});
});

test('shared remote is scanned once per tick, then unknown without vision', () => {
    homeRoom('A'); homeRoom('B');
    let scans = 0;
    Game.rooms.R = {name:'R',find(type) {
        if (type===FIND_SOURCES) { scans++; return [{id:'s',energy:150}]; }
        return [];
    }};
    Memory.census = {queenObject:{}};
    for (const name of ['A','B']) {
        Memory.census.queenObject[name] = {remoteRooms:{
            R:{sources:[{id:'s'}]}, scouted:{sources:[]}
        }};
        Game.creeps[name] = {id:name, memory:{queen:name,role:'remoteWorker',
            remoteRoom:'R',source:{id:'s'}}};
    }
    census();
    const queens = global.bombus.census.queens;
    assert.equal(scans,1);
    assert.equal(queens.A.realm.remotes.R.observation,queens.B.realm.remotes.R.observation);
    assert.equal(queens.A.realm.remotes.R.observation.sources[0].energy,150);
    assert.deepEqual(queens.A.realm.remotes.R.assigned,['A']);
    assert.deepEqual(queens.B.scoutedRooms.scouted.assigned,[]);
    assert.equal(queens.B.realm.remotes.scouted,undefined);
    assert.deepEqual(Memory.census.empireObject.remoteConflicts.R,['A','B']);
    assert.deepEqual(Memory.census.queenObject.A.remoteRooms.R.hauledSourceObject.s,['A']);
    Game.time++;
    census();
    assert.equal(scans,2);
    delete Game.rooms.R;
    Game.time++;
    Memory = JSON.parse(JSON.stringify(Memory));
    census();
    const unseen = global.bombus.census.queens.A.realm.remotes.R;
    assert.equal(unseen.lastSeen,101);
    assert.deepEqual(unseen.observation,{name:'R',visible:false});
    assert.equal(unseen.conflict,true);
});

test('inventory stays independent of mutable queues and preserves legacy spawn state', () => {
    const room = homeRoom('A',250);
    Game.spawns.second = {room,name:'second',spawning:true};
    const find = room.find;
    let threats = 0;
    room.find = type => {
        if (type === FIND_HOSTILE_CREEPS) threats++;
        if (type === FIND_STRUCTURES) return [{id:'box',structureType:STRUCTURE_CONTAINER,
            hits:50,hitsMax:100,ticksToDecay:45,store:{energy:70}}];
        if (type === FIND_DROPPED_RESOURCES) return [{id:'drop',resourceType:'energy',amount:25}];
        if (type === FIND_CONSTRUCTION_SITES) return [{id:'site',progress:20,progressTotal:100}];
        return find(type);
    };
    Game.creeps.one = {spawning:true,room,store:{energy:50},
        memory:{queen:'A',role:'worker',deliveryTargetID:'A',source:'Asrc'}};
    main.loop();
    const queen = Memory.census.queenObject.A;
    const {realm: {home}, colony, hive} = global.bombus.census.queens.A;
    assert.deepEqual(hive.spawns,['A','second']);
    assert.deepEqual(hive.idleSpawns,['A']);
    assert.equal(hive.structures[0].id,'box');
    assert.equal(hive.sites[0].id,'site');
    assert.equal(threats,1);
    assert.deepEqual(queen.inactiveSpawns,['A']);
    assert.deepEqual(queen.repairStructures,['box']);
    assert.deepEqual(queen.thirstyStructures,[]);
    assert.equal(home.demand[0].thirst,50);
    assert.equal(home.assets[0].energy,70);
    assert.equal(home.assets[0].ticksToDecay,45);
    assert.equal(global.bombus.census.queens.A.realm.maintenance.summary.repairEnergy,1);
    assert.equal(JSON.stringify(Memory).includes('maintenance'),false);
    assert.equal(home.drops[0].energy,25);
    assert.equal(home.sites[0].progress,20);
    assert.equal(colony.one.source,'Asrc');
    assert.equal(calls.length,1);
});

test('one failed inventory isolates its Queen and preserves orders across ticks', () => {
    const room = homeRoom('A');
    homeRoom('B');
    const find = room.find;
    room.find = type => {
        if (type===FIND_SOURCES) throw Error('A scan failed');
        return find(type);
    };
    Memory.census = {queenObject:{A:{imperialOrder:{type:'capture',target:'R'}}}};
    main.loop();
    assert.match(errors.shift(),/A\/census/);
    assert.deepEqual(Memory.census.empireObject.failedQueens,['A']);
    assert.deepEqual(Object.keys(global.bombus.census.queens),['B']);
    assert.deepEqual(Memory.census.empireObject.spawnlessRooms,[]);
    assert.deepEqual(Object.keys(Memory.census.queenObject),['B']);
    assert.deepEqual(calls.map(c=>c.memory.queen),['B']);
    room.find = find;
    Memory = JSON.parse(JSON.stringify(Memory));
    Game.time++;
    main.loop();
    assert.equal(Memory.census.queenObject.A.imperialOrder.target,'R');
    assert.deepEqual(Memory.census.deferred,{});
    assert.deepEqual(Memory.census.empireObject.failedQueens,[]);
});

test('Queen separates Realm, Colony and Hive from other imperial holdings', () => {
    const home = homeRoom('A');
    const find = home.find;
    home.find = type => {
        if (type === FIND_STRUCTURES) return [
            {id:'controller',structureType:STRUCTURE_CONTROLLER,my:true},
            {id:'road',structureType:STRUCTURE_ROAD},
            {id:'enemy',structureType:STRUCTURE_TOWER,my:false}
        ];
        if (type === FIND_CONSTRUCTION_SITES) return [{id:'otherSite',my:false}];
        return find(type);
    };
    Game.rooms.X = {name:'X',controller:{my:true}};
    Game.creeps.miner = {room:{name:'R'},memory:{
        queen:'A',role:'remoteHarvester',remoteRoom:'R',source:{id:'ore'}
    }};
    census();
    const queen = global.bombus.census.queens.A;
    assert.equal(queen.realm.home.name,'A');
    assert.deepEqual(Object.keys(queen.realm.remotes),['R']);
    assert.deepEqual(Memory.census.empireObject.spawnlessRooms,['X']);
    assert.equal(queen.colony.miner.room,'R');
    assert.equal(queen.colony.miner.source,'ore');
    assert.deepEqual(queen.hive.structures.map(s=>s.id),['road']);
    assert.deepEqual(queen.hive.sites,[]);
    assert.equal(queen.realm.home.assets.length,3);
    assert.deepEqual(Memory.census.queenObject.A.remoteRooms,{});
});

test('Economist reconciles stock by resource without counting the spawn pool or storage twice', () => {
    const room = homeRoom('A',250);
    const find = room.find;
    function asset(type, energy, my=true) {
        return {id:type,structureType:type,my,store:{energy}};
    }
    room.storage = objects.storage = asset('storage',1000);
    room.storage.store.H = 200;
    const terminal = asset('terminal',50);
    const box = asset(STRUCTURE_CONTAINER,90,undefined);
    delete box.my;
    const structures = [room.storage,terminal,box,asset(STRUCTURE_TOWER,40),
        asset('link',10),asset('lab',20),asset(STRUCTURE_SPAWN,200),
        asset(STRUCTURE_EXTENSION,50),asset('storage',999,false)];
    room.find = type => {
        if (type===FIND_STRUCTURES) return structures;
        if (type===FIND_DROPPED_RESOURCES) return [{resourceType:'energy',amount:30},{resourceType:'H',amount:5}];
        if (type===FIND_TOMBSTONES) return [{store:{energy:8,H:2}}];
        if (type===FIND_RUINS) return [{store:{energy:12}}];
        return find(type);
    };
    main.loop();
    const inv = global.bombus.census.queens.A.inventory;
    assert.equal(inv.complete,true);
    const staffing = global.bombus.census.queens.A.staffing;
    assert.equal(calls[0].memory.role,'drone');
    assert.equal(staffing.distribution.reason,'awaitSpawnConfirmation');
    assert.equal(JSON.stringify(Memory).includes('staffing'),false);
    assert.deepEqual(inv.spawn,{available:250,capacity:1300,deficit:1050});
    assert.deepEqual(inv.resources.energy,{spawn:250,storage:1000,terminal:50,container:90,
        tower:40,link:10,other:20,dropped:30,tombstone:8,ruin:12,cargo:0,total:1510});
    assert.equal(inv.resources.H.total,207);
    assert.equal(inv.rooms.A.H.storage,200);
    assert.equal(JSON.stringify(Memory).includes('inventory'),false);
    assert.equal(calls.length,1);
    room.storage.store.energy -= 80;
    terminal.store.energy += 80;
    Game.time++;
    main.loop();
    const next = global.bombus.census.queens.A.inventory;
    assert.equal(next.resources.energy.total,inv.resources.energy.total);
    assert.equal(next.resources.energy.terminal,130);
    assert.equal(inv.resources.energy.terminal,50);
});

test('Economist follows Colony cargo across borders and excludes disputed, scouted and unseen rooms', () => {
    homeRoom('A'); const b = homeRoom('B');
    const observe = require('queen').observe;
    const read = () => {
        census(observe);
        Game.time++;
        return global.bombus.census.queens;
    };
    const remote = name => ({name,find:type=>type===FIND_STRUCTURES ?
        [{structureType:STRUCTURE_CONTAINER,store:{energy:500}}] :
        type===FIND_SOURCES ? [{id:'source',energy:3000}] : []});
    Game.rooms.R = remote('R');
    Game.rooms.X = remote('X');
    Memory.census = {queenObject:{A:{remoteRooms:{X:{sources:[]}}}}};
    Game.creeps.hauler = {room:b,store:{energy:40,O:3},memory:{
        queen:'A',role:'remoteWorker',remoteRoom:'R',source:'source'}};
    let queens = read();
    assert.equal(queens.A.inventory.resources.energy.total,840);
    assert.equal(queens.A.inventory.rooms.R.energy.container,500);
    assert.equal(queens.A.inventory.rooms.X,undefined);
    assert.deepEqual(queens.A.inventory.cargoByRoom.B,{energy:40,O:3});
    assert.equal(queens.B.inventory.resources.energy.total,300);
    Game.creeps.second = {room:b,store:{energy:0},memory:{
        queen:'B',role:'remoteWorker',remoteRoom:'R',source:'source'}};
    queens = read();
    for (const q of Object.values(queens)) {
        assert.equal(q.inventory.excludedRooms.R,'conflict');
        assert.equal(q.inventory.resources.energy.container,0);
        assert.equal(q.inventory.complete,false);
    }
    delete Game.creeps.second;
    delete Game.rooms.R;
    const unseen = read().A.inventory;
    assert.equal(unseen.excludedRooms.R,'unseen');
    assert.equal(unseen.rooms.R,undefined);
    assert.equal(unseen.resources.energy.total,340);
    assert.equal(unseen.complete,false);
});

test('a failed salvage scan leaves workforce reporting and game actions intact', () => {
    const room = homeRoom('A');
    const find = room.find;
    room.find = type => {
        if (type===FIND_RUINS) throw Error('salvage unavailable');
        return find(type);
    };
    main.loop();
    assert.match(errors.shift(),/A\/economist: Error: salvage unavailable/);
    assert.equal(calls.length,1);
    assert.equal(global.bombus.scheduler.tasks['A/economist'].status,'failed');
    assert.equal(global.bombus.census.queens.A.inventory,undefined);
    assert.ok(global.bombus.census.queens.A.composition);
});

test('Logistics, the Architect and reserves share one room scan', () => {
    const room = homeRoom('A');
    room.controller.id='control';
    room.controller.pos={x:0,y:48};
    const find = room.find;
    const counts = {};
    room.find = kind => {
        counts[kind] = (counts[kind] || 0) + 1;
        if (kind===FIND_SOURCES) return [{id:'Asrc',pos:{x:8,y:8}}];
        if (kind===FIND_STRUCTURES) return [{id:'box',structureType:STRUCTURE_CONTAINER,
            pos:{x:7,y:8},store:{energy:1900,H:100,getFreeCapacity:()=>0}}];
        if (kind===FIND_DROPPED_RESOURCES) return [{id:'p',resourceType:'energy',amount:22,pos:{x:7,y:8}}];
        if (kind===FIND_CONSTRUCTION_SITES) return [{id:'site',structureType:STRUCTURE_CONTAINER,
            pos:{x:9,y:9},my:true,progress:5,progressTotal:5000}];
        return find(kind);
    };
    Game.creeps.carrier={room,spawning:true,store:{energy:10},pos:{x:12,y:13},
        memory:{queen:'A',role:'worker',source:'Asrc',deliveryTargetID:'A'}};
    main.loop();
    const q=global.bombus.census.queens.A;
    const inventory=q.hive.infrastructure;
    assert.equal(q.realm.infrastructure.hive,inventory);
    assert.equal(q.realm.infrastructure.summary.built,1);
    assert.deepEqual(inventory.totals,{built:1,sites:1});
    assert.deepEqual(inventory.controller,{id:'control',level:1,x:0,y:48});
    assert.deepEqual(inventory.sources.Asrc,{x:8,y:8,containers:['box'],containerSites:['site']});
    assert.equal(inventory.byId.box.record.energy,1900);
    assert.equal(inventory.byId.site.record.progress,5);
    assert.equal(q.realm.construction.hive.remaining,4995);
    assert.equal(q.realm.construction.hive.remaining,q.forecast.hiveWork.construction);
    assert.equal(q.realm.construction.hive.status,'observing');
    assert.equal(JSON.stringify(Memory).includes('finishTick'),false);
    assert.equal(JSON.stringify(Memory).includes('infrastructure'),false);
    const route=q.logistics.sources.Asrc;
    assert.deepEqual(route.overflowTiles,['box']);
    assert.deepEqual(route.sites,['site']);
    assert.deepEqual(route.haulers,['carrier']);
    assert.equal(q.colony.carrier.x,12);
    assert.equal(q.logistics.carriers.carrier.deliveryTarget,'A');
    assert.equal(q.reserve.supply.containers,0);
    assert.equal(q.inventory.resources.energy.dropped,22);
    assert.equal(global.bombus.scheduler.tasks['A/logistics'].status,'ran');
    assert.equal(JSON.stringify(Memory).includes('logistics'),false);
    for(const kind of [FIND_STRUCTURES,FIND_CONSTRUCTION_SITES,FIND_DROPPED_RESOURCES]) {
        assert.equal(counts[kind],1,kind);
    }
});

test('accelerated Upgraders share one allowance and pause even while carrying energy',()=>{
    const room=homeRoom('A');
    room.storage={id:'s',store:{energy:200000}};
    const hive={storage:'s',localSources:[],harvestedSources:[],bees:{upgrader:['a','b']}};
    Memory.census={queenObject:{A:hive}};
    for(const name of hive.bees.upgrader) Game.creeps[name]={room,memory:{accelerated:true},
        pos:{isNearTo:()=>true},store:{energy:0,getFreeCapacity:()=>50},
        withdraw:(s,resource,amount)=>{calls.push(amount);return OK;},
        upgradeController:()=>{calls.push('upgrade');return OK;}};
    const act=require('bee.upgrader'), allowance={credit:75};
    act('A',hive,allowance);
    assert.deepEqual(calls,[50]);
    assert.equal(allowance.credit,25);
    Game.creeps.a.store.energy=50;
    act('A',hive);
    assert.deepEqual(calls,[50]);
    act('A',hive,allowance);
    assert.deepEqual(calls,[50,'upgrade']);
});
