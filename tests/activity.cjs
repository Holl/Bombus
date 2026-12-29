const test = require('node:test');
Object.assign(global, {FIND_TOMBSTONES:'tombstones', FIND_RUINS:'ruins'});
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const activity = require('tools.activity');
const helpers = require('tools.beeFunctions');
const main = require('main');
Object.assign(global, {
    MOVE:'move', WORK:'work', CARRY:'carry', BODYPART_COST:{move:50,work:100,carry:50},
    OK:0, ERR_NOT_IN_RANGE:-9, ERR_TIRED:-11, ERR_NO_PATH:-2, ERR_INVALID_TARGET:-7,
    ERR_NOT_ENOUGH_RESOURCES:-6, ERR_FULL:-8, RESOURCE_ENERGY:'energy', EVENT_HARVEST:5,
    EVENT_TRANSFER:12, EVENT_UPGRADE_CONTROLLER:9, EVENT_REPAIR:7,
    FIND_SOURCES:1, FIND_STRUCTURES:2, FIND_MY_STRUCTURES:3, FIND_HOSTILE_CREEPS:4,
    FIND_CONSTRUCTION_SITES:5, FIND_DROPPED_RESOURCES:6, STRUCTURE_CONTAINER:'container',
    STRUCTURE_SPAWN:'spawn', STRUCTURE_EXTENSION:'extension', STRUCTURE_TOWER:'tower'
});
let room, bee, events, reads;
function makeBee(id) {
    return {id, room, pos:{roomName:'A',x:10,y:5}, store:{energy:0},
        memory:{queen:'A',role:'worker',source:'src'},
        moveTo:()=>OK, transfer:()=>OK, withdraw:()=>OK, harvest:()=>OK, pickup:()=>OK};
}
test.beforeEach(()=>{
    events=[];
    reads=0;
    room={name:'A',energyAvailable:300,energyCapacityAvailable:300,controller:{my:true,level:1},find:()=>[],getEventLog(){reads++;return events;}};
    bee=makeBee('one');
    global.Memory={};
    global.Game={time:100,rooms:{A:room},creeps:{one:bee},spawns:{},flags:{},gcl:{level:1},
        cpu:{getUsed:()=>1,bucket:1000}};
});
function finish() {
    const queens={};
    for (const [name,b] of Object.entries(Game.creeps)){
        const q=b.memory.queen;
        if (!queens[q]) queens[q]={colony:{}};
        queens[q].colony[name]={room:b.room.name,energy:b.store.energy,role:b.memory.role,spawning:b.spawning};
    }
    activity.finish(queens);
    Game.time++;
    return queens;
}
test('out-of-range work falls back to travel and forwards calls without changing the result',()=>{
    const source={id:'src'};
    const opts={range:1};
    const calls=[];
    bee.harvest=function(target){assert.equal(this,bee); calls.push(target);return ERR_NOT_IN_RANGE;};
    bee.moveTo=function(target,options){calls.push(target,options);return OK;};
    assert.equal(activity.act(bee,'harvest',source),ERR_NOT_IN_RANGE);
    assert.equal(activity.act(bee,'moveTo',source,opts),OK);
    assert.deepEqual(calls,[source,source,opts]);
    const first=finish().A.colony.one.activity;
    assert.equal(first.type,'travelling');
    assert.equal(first.target,'src');
    assert.equal(first.previous,null);
    bee.pos.x++;
    activity.act(bee,'moveTo',source);
    const next=finish().A.colony.one.activity;
    assert.equal(next.since,100);
    assert.equal(next.previous.evidence,'positionChanged');
    assert.equal(next.recent.confirmed.travelling,1);
    const stopped=finish().A.colony.one.activity;
    assert.equal(stopped.previous.reason,'noMovement');
    assert.equal(stopped.recent.waits.noMovement,1);
    assert.equal(stopped.type,'idle');
    assert.equal(reads,0);
});
test('accepted work outranks movement and only matching previous events confirm it',()=>{
    const source={id:'src'};
    activity.act(bee,'moveTo',source);
    activity.act(bee,'harvest',source);
    assert.deepEqual(finish().A.activity.now,{harvesting:1});
    events=[{objectId:'one',event:EVENT_HARVEST,data:{targetId:'different',amount:2}}];
    activity.act(bee,'harvest',source);
    assert.equal(finish().A.colony.one.activity.previous.evidence,'unconfirmed');
    events[0].data.targetId='src';
    const report=finish().A.activity;
    assert.equal(report.recent.ticks.harvesting,2);
    assert.equal(report.recent.confirmed.harvesting,1);
    assert.equal(report.recent.samples,2);
    assert.equal(report.byRole.worker.evidence.unconfirmed,1);
});
test('withdrawals and deliveries match energy direction and share one room log',()=>{
    Game.creeps.two=makeBee('two');
    activity.act(bee,'withdraw',{id:'box'},RESOURCE_ENERGY);
    activity.act(Game.creeps.two,'transfer',{id:'spawn'},RESOURCE_ENERGY);
    finish();
    events=['box','two'].map((objectId,i)=>({event:EVENT_TRANSFER,objectId,
        data:{targetId:i?'spawn':'one',resourceType:'energy',amount:50}}));
    const queen=finish().A;
    assert.equal(queen.colony.one.activity.previous.amount,50);
    assert.equal(queen.colony.two.activity.previous.amount,50);
    const summary=queen.activity.recent;
    assert.equal(reads,1);
    assert.deepEqual(summary.confirmed,{collecting:1,delivering:1});
    assert.equal(summary.samples,2);
});
test('pickup uses cargo evidence and a log error leaves work unconfirmed',()=>{
    activity.act(bee,'pickup',{id:'drop'});
    finish();
    bee.store.energy=10;
    activity.act(bee,'harvest',{id:'src'});
    assert.equal(finish().A.colony.one.activity.previous.evidence,'cargoIncreased');
    room.getEventLog=()=>{throw Error('log unavailable');};
    assert.equal(finish().A.colony.one.activity.previous.evidence,'unconfirmed');
});
test('wait reasons, spawning and scout observations count once per Bee',()=>{
    const source={id:'src',pos:{findInRange:()=>[]}};
    helpers.collectEnergy(bee,source);
    assert.equal(finish().A.colony.one.activity.reason,'noPickupEnergy');
    bee.harvest=()=>ERR_NOT_ENOUGH_RESOURCES;
    activity.act(bee,'harvest',source);
    assert.equal(finish().A.colony.one.activity.reason,'sourceDepleted');
    bee.moveTo=()=>ERR_TIRED;
    activity.act(bee,'moveTo',source);
    assert.equal(finish().A.colony.one.activity.reason,'fatigue');
    bee.spawning=true;
    activity.wait(bee,'noEnergy');
    assert.equal(finish().A.colony.one.activity.type,'spawning');
    bee.spawning=false;
    activity.scout(bee);
    const q=finish().A;
    assert.deepEqual(q.activity.now,{scouting:1});
    assert.deepEqual(q.activity.recent.waits,{noPickupEnergy:1,sourceDepleted:1,fatigue:1});
    assert.equal(q.activity.recent.samples,4);
});
test('rolling window expires old samples and drops gaps, changed allegiance and dead Bees',()=>{
    activity.wait(bee,'noEnergy');
    finish();
    for (let i=0;i<100;i++) finish();
    const history=finish().A.activity.recent;
    assert.equal(history.samples,100);
    assert.deepEqual(history.ticks,{idle:100});
    assert.deepEqual(history.waits,{});
    bee.memory.queen='B';
    assert.equal(finish().B.activity.recent.samples,0);
    Game.time++;
    assert.equal(finish().B.activity.recent.samples,0);
    delete Game.creeps.one;
    finish();
    Game.creeps.one=makeBee('replacement');
    assert.equal(finish().A.activity.recent.samples,0);
});
test('full loop exposes observations without issuing extra orders or writing activity into Memory',()=>{
    const calls=[];
    const pickup={id:'box',structureType:STRUCTURE_CONTAINER,store:{energy:50}};
    const source={id:'src',pos:{findInRange:()=>[pickup]}};
    room.find=kind=>kind===FIND_SOURCES?[source]:[];
    Game.getObjectById=id=>id==='src'?source:null;
    Game.spawns.home={room,spawning:true};
    bee.withdraw=function(target,resource){calls.push([target.id,resource]); return ERR_NOT_IN_RANGE;};
    bee.moveTo=function(target){calls.push([target.id]); return OK;};
    main.loop();
    const q=global.bombus.census.queens.A;
    assert.deepEqual(calls,[['box','energy'],['box']]);
    assert.equal(q.colony.one.activity.type,'travelling');
    assert.deepEqual(q.activity.now,{travelling:1});
    assert.equal(JSON.stringify(Memory).includes('activity'),false);
    assert.equal(bee.memory.role,'worker');
});
test('no refill demand remains visible when a Worker falls back to other work',()=>{
    activity.wait(bee,'noDeliveryDemand');
    activity.act(bee,'moveTo',{id:'controller'});
    finish();
    bee.pos.x++;
    const result=finish().A.colony.one.activity.previous;
    assert.equal(result.noDemand,true);
    assert.equal(result.evidence,'positionChanged');
});
