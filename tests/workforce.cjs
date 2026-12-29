const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const workforce = require('counselor.workforce');
const main = require('main');

Object.assign(global, {
    MOVE:'move', WORK:'work', CARRY:'carry', CLAIM:'claim', TOUGH:'tough',
    HEAL:'heal', ATTACK:'attack', RANGED_ATTACK:'ranged_attack',
    CREEP_SPAWN_TIME:3, HARVEST_POWER:2, CARRY_CAPACITY:50, BUILD_POWER:5,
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
