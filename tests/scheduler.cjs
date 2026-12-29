const test = require('node:test');
Object.assign(global, {FIND_TOMBSTONES:'tombstones', FIND_RUINS:'ruins'});
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const scheduler = require('tools.scheduler');
const main = require('main');

let used;
test.beforeEach(() => {
    used = 0;
    Object.assign(global,{MOVE:'move',CARRY:'carry',WORK:'work',BODYPART_COST:{move:50,work:100,carry:50}});
    global.Memory = {};
    global.Game = {
        time:100, cpu:{limit:100,tickLimit:500,bucket:8000,getUsed:()=>used},
        rooms:{}, creeps:{}, spawns:{}, flags:{}, gcl:{level:1}, getObjectById:()=>null
    };
});

function tick(action, bucket = Game.cpu.bucket) {
    Game.cpu.bucket = bucket;
    used = 0;
    scheduler.begin();
    try { action(); }
    finally { scheduler.finish(); }
    Game.time++;
    return global.bombus.scheduler;
}

test('bucket boundaries select operating modes and respect tickLimit', () => {
    for (const [bucket,mode] of [[0,'critical'],[999,'critical'],[1000,'restricted'],
        [4000,'conserving'],[7000,'healthy'],[9000,'abundant'],[10000,'abundant']]) {
        const report=tick(()=>{},bucket);
        assert.equal(report.mode,mode);
        assert.equal(report.bucket,bucket);
    }
    Game.cpu.tickLimit=80;
    const limited=tick(()=>{used=73; scheduler.run('activity',null,()=>assert.fail());});
    assert.equal(limited.budget,72);
    assert.equal(limited.tasks.activity.status,'budget');
});

test('falling reserves and spending pressure slow planning, recovery restores it',()=>{
    tick(()=>{used=80;},6050);
    const pressure=tick(()=>{},6000);
    assert.equal(pressure.bucketTrend,-50);
    assert.equal(pressure.ticksUntilEmpty,120);
    assert.equal(pressure.mode,'restricted');
    for(let i=0;i<12;i++) tick(()=>{},Game.cpu.bucket+30);
    assert.equal(Memory.bombusStats.mode,'conserving');
    assert.equal(Memory.bombusStats.ticksUntilEmpty,null);
    Game.time+=10;
    const high=tick(()=>{used=130;},10000);
    assert.equal(high.averageCpu,130);
    assert.equal(tick(()=>{},10000).mode,'healthy');
});

test('exclusive nested measurements are not double counted, even on errors',()=>{
    const r=tick(()=>{
        used=1;
        assert.throws(()=>scheduler.measure('queen',()=>{
            used+=2;
            scheduler.measure('bees',()=>{used+=3;});
            used+=1;
            throw Error('intentional');
        }),/intentional/);
        scheduler.measure('bees',()=>{used+=2;});
    });
    assert.equal(r.systems.queen.cpu,3);
    assert.equal(r.systems.bees.cpu,5);
    assert.equal(r.systems.bees.calls,2);
    assert.equal(r.unprofiled,1);
    assert.equal(r.cpu,9);
    assert.equal(Memory.bombusStats.cpu,9);
    assert.equal(Memory.bombusStats.systems,undefined);
});

test('per-Queen cadence survives skipped prerequisites and failures retry',()=>{
    const calls=[];
    function schedule(){
        const ready=scheduler.run('workforce','A',()=>true);
        scheduler.run('lifecycle','A',()=>{calls.push(Game.time);}, {ready});
    }
    tick(schedule,2000);
    assert.equal(tick(schedule).tasks['A/lifecycle'].status,'dependency');
    for(let i=0;i<49;i++) tick(schedule);
    assert.deepEqual(calls,[100,150]);
    const retry=()=>scheduler.run('workforce','B',()=>false);
    assert.equal(tick(retry).tasks['B/workforce'].status,'failed');
    assert.equal(tick(retry).tasks['B/workforce'].status,'failed');
});

test('abundant CPU runs every tick and current costs constrain subsequent jobs',()=>{
    let calls=0;
    const run=()=>scheduler.run('empress',null,()=>{calls++;});
    tick(run,10000);
    tick(run);
    assert.equal(calls,2);
    const report=tick(()=>{
        scheduler.run('workforce','A',()=>{used=151;});
        scheduler.run('workforce','B',()=>assert.fail());
    });
    assert.equal(report.tasks['B/workforce'].status,'budget');
    assert.equal(report.tasks['A/workforce'].cpu,151);
});

test('urgent reviews bypass cadence, never the CPU safeguard',()=>{
    const run=urgent=>scheduler.run('empress',null,()=>true,{urgent});
    assert.equal(tick(()=>run(false),700).tasks.empress.status,'paused');
    assert.equal(tick(()=>run(true)).tasks.empress.status,'ran');
    assert.equal(tick(()=>{used=25;run(true);}).tasks.empress.status,'budget');
});

test('previous costs reserve time for core work and predict optional work',()=>{
    tick(()=>{
        scheduler.measure('queens',()=>scheduler.measure('bees',()=>{used+=62;}));
        scheduler.run('activity',null,()=>{used+=10;});
    });
    const report=tick(()=>{
        used=39;
        scheduler.run('empress',null,()=>assert.fail(),{urgent:true});
        used=91;
        scheduler.run('activity',null,()=>assert.fail());
    });
    assert.equal(report.tasks.empress.status,'budget');
    assert.equal(report.tasks.activity.status,'budget');
});

test('deferred Queen work rotates to avoid starvation',()=>{
    const winners=[];
    for(let i=0;i<3;i++) tick(()=>{
        for(const name of ['A','B','C']) scheduler.afterCore(()=>{
            scheduler.run('workforce',name,()=>{winners.push(name);used+=80;});
        });
        used=25;
        scheduler.drain();
    });
    assert.deepEqual(winners,['B','C','A']);
});

test('critical bucket and budget exhaustion preserve defense, spawn and Bee execution',()=>{
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_MY_STRUCTURES:2,FIND_SOURCES:3,
        FIND_STRUCTURES:4,FIND_DROPPED_RESOURCES:5,FIND_CONSTRUCTION_SITES:6,FIND_SOURCES_ACTIVE:7,
        STRUCTURE_SPAWN:'spawn',STRUCTURE_EXTENSION:'extension',STRUCTURE_TOWER:'tower',
        MOVE:'move',CARRY:'carry',WORK:'work',BODYPART_COST:{move:50,work:100,carry:50},
        ERR_INVALID_ARGS:-10, ERR_NOT_IN_RANGE:-9,OK:0,RESOURCE_ENERGY:'energy'});
    const calls=[];
    Game.cpu.bucket=50;
    const room=Game.rooms.A={name:'A',energyAvailable:300,energyCapacityAvailable:300,
        controller:{my:true,level:1},find(kind){
            if(kind===FIND_HOSTILE_CREEPS){calls.push('defense');used=95;}
            if(kind===FIND_SOURCES || kind===FIND_SOURCES_ACTIVE) return [{id:'src'}];
            return [];
        }};
    Game.spawns.S={room,spawnCreep(body,name,opts){calls.push(opts.memory.role);return OK;}};
    Game.creeps.s={room,id:'s',memory:{role:'starter',queen:'A'},store:{getFreeCapacity:()=>50},
        pos:{findClosestByRange:a=>a[0]},harvest(){calls.push('bee');return OK;}};
    main.loop();
    assert.deepEqual(calls,['defense','harvester','bee']);
    const r=global.bombus.scheduler;
    assert.equal(r.mode,'critical');
    assert.equal(global.bombus.census.queens.A.security.hive.status,'clear');
    assert.equal(r.systems.security.calls,1);
    assert.equal(r.tasks['A/defensiveCapabilities'].status,'dependency');
    assert.equal(r.tasks['A/readiness'].status,'dependency');
    assert.equal(r.tasks['A/exposure'].status,'dependency');
    assert.equal(global.bombus.census.queens.A.security.defense,undefined);
    assert.equal(r.tasks["A/economist"].status,"budget");
    assert.equal(r.tasks.activity.status,'paused');
    assert.equal(r.tasks.treasury.status,'budget');
    assert.equal(global.bombus.census.treasury,undefined);
    assert.equal(r.tasks.empress.status,'paused');
    assert.equal(r.tasks['A/workforce'].status,'budget');
    assert.equal(r.tasks['A/logistics'].status,'budget');
    assert.equal(r.tasks['A/infrastructure'].status,'dependency');
    assert.equal(r.tasks['A/maintenance'].status,'dependency');
    assert.equal(r.tasks['A/construction'].status,'dependency');
    assert.equal(r.tasks['A/availability'].status,'dependency');
    assert.equal(r.tasks['A/investments'].status,'dependency');
    assert.equal(global.bombus.census.queens.A.investments,undefined);
    assert.equal(global.bombus.census.queens.A.realm.availability,undefined);
    assert.equal(global.bombus.census.queens.A.realm.construction,undefined);
    assert.equal(global.bombus.census.queens.A.realm.maintenance,undefined);
    assert.equal(global.bombus.census.queens.A.hive.infrastructure,undefined);
    assert.equal(r.tasks['A/transport'].status,'dependency');
    assert.equal(r.tasks['A/diagnosis'].status,'dependency');
    assert.equal(global.bombus.census.queens.A.logistics,undefined);
    assert.equal(r.tasks['A/lifecycle'].status,'dependency');
    assert.equal(global.bombus.census.queens.A.composition,undefined);
    assert.equal(Memory.census.tick,100);
    for(const key of ['defense','imperialCensus','queenCensus','spawning','bees','architect','captain']){
        assert.ok(r.systems[key],key);
    }
});

test('live loop resumes deferred analysis after a budget spike without replaying stale snapshots',()=>{
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_MY_STRUCTURES:2,FIND_SOURCES:3,
        FIND_STRUCTURES:4,FIND_DROPPED_RESOURCES:5,FIND_CONSTRUCTION_SITES:6});
    const room=Game.rooms.A={name:'A',energyAvailable:0,energyCapacityAvailable:300,
        controller:{my:true,level:1},find:()=>[]};
    Game.spawns.home={room,spawning:{remainingTime:5}};
    main.loop();
    assert.equal(global.bombus.census.queens.A.lifecycle.tick,100);
    assert.equal(global.bombus.census.queens.A.forecast.tick,100);
    assert.equal(global.bombus.census.queens.A.logistics.tick,100);
    assert.equal(global.bombus.scheduler.systems.logistics.calls,1);
    assert.equal(global.bombus.scheduler.systems.infrastructure.calls,1);
    assert.equal(global.bombus.census.queens.A.security.defense.tick,100);
    assert.equal(global.bombus.census.queens.A.security.readiness.tick,100);
    assert.equal(global.bombus.scheduler.tasks['A/sustain'],undefined);
    assert.equal(global.bombus.census.queens.A.security.exposure.tick,100);
    assert.equal(global.bombus.scheduler.systems.maintenance.calls,1);
    assert.equal(global.bombus.scheduler.systems.construction.calls,1);
    assert.equal(global.bombus.scheduler.systems.availability.calls,1);
    assert.equal(global.bombus.census.queens.A.realm.availability.tick,100);
    assert.equal(global.bombus.scheduler.tasks['A/investments'].status,'ran');
    assert.equal(global.bombus.census.queens.A.investments.tick,100);
    assert.equal(global.bombus.census.queens.A.realm.construction.hive.status,'idle');
    assert.equal(global.bombus.census.queens.A.realm.maintenance.tick,100);
    assert.equal(global.bombus.census.queens.A.hive.infrastructure.tick,100);
    assert.equal(global.bombus.census.queens.A.logistics.performance.tick,100);
    assert.equal(global.bombus.scheduler.tasks['A/routes'].status,'ran');
    assert.equal(global.bombus.scheduler.tasks['A/transport'].status,'ran');
    assert.equal(global.bombus.census.queens.A.logistics.transport.tick,100);
    assert.equal(global.bombus.scheduler.tasks['A/diagnosis'].status,'ran');
    assert.equal(global.bombus.census.queens.A.logistics.diagnosis.tick,100);
    assert.equal(global.bombus.scheduler.tasks['A/staffing'].status,'ran');
    assert.equal(global.bombus.census.queens.A.staffing.tick,100);
    assert.equal(global.bombus.census.queens.A.reserve.tick,100);
    assert.equal(global.bombus.census.treasury.tick,100);
    assert.equal(global.bombus.census.queens.A.contribution.offer,0);
    assert.equal(Memory.bombusCommitments,undefined);
    assert.equal(global.bombus.scheduler.tasks['A/reserve'].status,'ran');
    assert.equal(global.bombus.scheduler.tasks['A/forecast'].status,'ran');
    Game.time++;
    used=102;
    main.loop();
    assert.equal(global.bombus.census.queens.A.lifecycle,undefined);
    assert.equal(global.bombus.census.queens.A.forecast,undefined);
    assert.equal(global.bombus.census.queens.A.logistics,undefined);
    assert.equal(global.bombus.census.queens.A.reserve,undefined);
    assert.equal(global.bombus.census.treasury,undefined);
    assert.equal(global.bombus.scheduler.tasks['A/reserve'].status,'dependency');
    assert.equal(global.bombus.scheduler.tasks['A/forecast'].status,'dependency');
    assert.equal(global.bombus.scheduler.tasks['A/workforce'].status,'budget');
    assert.equal(global.bombus.scheduler.tasks['A/lifecycle'].age,1);
    assert.equal(global.bombus.scheduler.tasks['A/staffing'].status,'dependency');
    assert.equal(global.bombus.census.queens.A.staffing,undefined);
    Game.time++;
    used=1;
    main.loop();
    assert.ok(global.bombus.census.queens.A.composition);
    assert.equal(global.bombus.scheduler.tasks['A/lifecycle'].status,'notDue');
    assert.deepEqual(global.bombus.census.treasury.missing,['A']);
    assert.equal(global.bombus.census.queens.A.investments,undefined);
    assert.equal(global.bombus.scheduler.tasks.empress.status,'notDue');
    Game.time++;
    Game.cpu.bucket=10000;
    main.loop();
    assert.equal(global.bombus.census.queens.A.lifecycle.tick,103);
    assert.equal(global.bombus.census.queens.A.forecast.tick,103);
    assert.equal(global.bombus.census.queens.A.reserve.tick,103);
    assert.equal(Object.hasOwn(Memory.census.queenObject.A,'reserve'),false);
    assert.equal(JSON.stringify(Memory).includes('forecast'),false);
    assert.equal(global.bombus.scheduler.tasks.empress.status,'ran');
    assert.equal(global.bombus.scheduler.systems.workforce.calls,1);
});

test('a failed census still publishes profiling without running dependent work',()=>{
    const log=console.log;
    const messages=[];
    Object.defineProperty(Game,'spawns',{get(){throw Error('broken index');}});
    try {
        console.log=msg=>messages.push(msg);
        main.loop();
    } finally { console.log=log; }
    assert.match(messages[0],/broken index/);
    assert.equal(Memory.bombusStats.tick,100);
    assert.equal(global.bombus.scheduler.systems.imperialCensus.calls,1);
    assert.equal(global.bombus.scheduler.systems.queens,undefined);
    assert.deepEqual(global.bombus.scheduler.tasks,{});
});

test('a contact activates sustain forecasts and peace clears them on the next tick',()=>{
    Object.assign(global,{FIND_HOSTILE_CREEPS:1,FIND_MY_STRUCTURES:2,FIND_SOURCES:3,
        FIND_STRUCTURES:4,FIND_DROPPED_RESOURCES:5,FIND_CONSTRUCTION_SITES:6,
        ATTACK:'attack',RANGED_ATTACK:'ranged_attack',TOUGH:'tough',CREEP_SPAWN_TIME:3,
        STRUCTURE_TOWER:'tower',RESOURCE_ENERGY:'energy'});
    Game.time=922;
    const visitor={id:'visitor',owner:{username:'red'},pos:{x:10,y:10},
        hits:100,hitsMax:100,body:[{type:MOVE,hits:100}],getActiveBodyparts:t=>Number(t===MOVE)};
    const room=Game.rooms.A={name:'A',energyAvailable:0,energyCapacityAvailable:300,
        controller:{my:true,level:1},find:type=>type===FIND_HOSTILE_CREEPS ? [visitor] : []};
    Game.spawns.home={room,spawning:{remainingTime:5}};
    main.loop();
    assert.equal(global.bombus.scheduler.tasks['A/sustain'].status,'ran');
    assert.equal(global.bombus.census.queens.A.security.survival.tick,922);
    const result=global.bombus.census.queens.A.security.sustain.hive.visitor;
    assert.equal(result.supported.outcome,'holding');
    assert.equal(result.supported.remaining,100);
    room.find=()=>[];
    Game.time++;
    main.loop();
    assert.equal(global.bombus.scheduler.tasks['A/sustain'],undefined);
    assert.equal(global.bombus.census.queens.A.security.sustain,undefined);
    assert.equal(global.bombus.census.queens.A.security.survival,undefined);
});
