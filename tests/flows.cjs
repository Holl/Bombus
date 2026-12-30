const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const flows = require('queen.flows');
const activity = require('tools.activity');
Object.assign(global, {ENERGY_DECAY:1000, EVENT_TRANSFER:12, EVENT_HARVEST:5, EVENT_BUILD:4, EVENT_REPAIR:7,
    EVENT_UPGRADE_CONTROLLER:9, EVENT_ATTACK:1, EVENT_HEAL:6, STRUCTURE_CONTAINER:'container',
    STRUCTURE_TOWER:'tower', TOWER_ENERGY_COST:10, BODYPART_COST:{work:100,move:50},
    RESOURCE_ENERGY:'energy', OK:0});

let a,b,logs,reads,start=0;
function queen(name) {
    Game.rooms[name] = {getEventLog(){reads++;return logs[name];}};
    Game.creeps[name] = {id:name,store:{energy:0},harvest:()=>OK};
    Game.spawns[name] = {};
    return {name,realm:{home:{drops:[],sources:[{id:name+'src'}],assets:[
        {id:name+'box',type:'container'}, {id:name+'tower',type:'tower',my:true}]}, remotes:{}},
        hive:{spawns:[name]}, colony:{[name]:{room:name,energy:0,role:'worker'}},
        inventory:{tick:Game.time,spawn:{available:300},rooms:{[name]:{energy:{storage:700,container:0}}},
            salvageIds:[name+'grave'],
            resources:{energy:{total:1000}},complete:true}};
}
test.beforeEach(()=>{
    start+=3000;
    global.Game={time:start,rooms:{},spawns:{},creeps:{}};
    logs={A:[],B:[]};
    reads=0;
    a=queen('A'); b=queen('B');
});
function advance(delta=0) {
    Game.time++;
    a.inventory.tick=b.inventory.tick=Game.time;
    a.inventory.resources.energy.total+=delta;
    return flows.observe(a);
}
function transfer(objectId,targetId,amount,resourceType='energy') {
    return {objectId,event:EVENT_TRANSFER,data:{targetId,amount,resourceType}};
}
test('harvest, work, tower energy and unexplained changes reconcile, sharing Activity reads',()=>{
    activity.act(Game.creeps.A,'harvest',{id:'Asrc'});
    activity.finish({A:a});
    assert.equal(flows.observe(a).status,'baseline');
    logs.A=[
        {objectId:'A',event:EVENT_HARVEST,data:{targetId:'Asrc',amount:10}},
        {objectId:'A',event:EVENT_HARVEST,data:{targetId:'mineral',amount:20}},
        {objectId:'invader',event:EVENT_HARVEST,data:{targetId:'Asrc',amount:10}},
        {objectId:'A',event:EVENT_BUILD,data:{amount:4}},
        {objectId:'A',event:EVENT_REPAIR,data:{amount:300,energySpent:3}},
        {objectId:'A',event:EVENT_UPGRADE_CONTROLLER,data:{amount:10,energySpent:5}},
        {objectId:'Atower',event:EVENT_ATTACK,data:{damage:600}},
        {objectId:'Atower',event:EVENT_REPAIR,data:{energySpent:10}}];
    const report=advance(-24);
    activity.finish({A:a});
    assert.equal(reads,1);
    assert.equal(a.colony.A.activity.previous.evidence,'event');
    assert.equal(report.last.tick,Game.time-1);
    assert.deepEqual(report.last.bySource,{Asrc:10});
    assert.deepEqual(report.last.spend,{spawn:0,build:4,repair:13,upgrade:5,defense:10});
    assert.equal(report.last.net,-22);
    assert.equal(report.last.stockChange,-24);
    assert.equal(report.last.unexplained,-2);
    assert.equal(report.trends[100].perTick.spent,32);
});
test('cargo, salvage and internal transfers do not create income',()=>{
    a.colony.A.activity={method:'pickup',code:0};
    flows.observe(a);
    logs.A=[transfer('Abox','A',40),transfer('A','Atower',40),transfer('Agrave','A',8),
        transfer('A','Atower',2,'H')];
    Game.creeps.A.store.energy=7;
    const {last}=advance();
    assert.equal(last.pickupEstimate,7);
    assert.equal(last.withdrawn,48);
    assert.equal(last.delivered,40);
    assert.equal(last.homeDelivered,40);
    assert.equal(last.internal,88);
    assert.equal(last.net,0);
    assert.equal(last.unexplained,0);
});
test('cross-Queen delivery balances against the previous owner even after travel',()=>{
    a.colony.A.room='B';
    flows.observe(a); flows.observe(b);
    logs.B=[transfer('A','Bbox',50)];
    a.colony.A.room='A';
    Game.time++;
    a.inventory.tick=b.inventory.tick=Game.time;
    b.inventory.resources.energy.total+=50;
    a.inventory.resources.energy.total-=50;
    const receiver=flows.observe(b).last;
    const donor=flows.observe(a).last;
    assert.equal(donor.exports,50);
    assert.equal(receiver.imports,50);
    assert.equal(donor.unexplained,0);
    assert.equal(receiver.unexplained,0);
    assert.equal(reads,2);
});
test('spawning charges a confirmed body once, even when the spawn stays busy',()=>{
    flows.observe(a);
    assert.equal(advance().last.spent,0);
    Game.spawns.A.spawning={name:'new'};
    Game.creeps.new={body:[{type:'work'},{type:'move'}]};
    const charged=advance(-150);
    assert.equal(charged.last.spend.spawn,150);
    assert.equal(charged.trends[1500].perTick.spawnSpent,75);
    assert.equal(advance().last.spend.spawn,0);
    assert.equal(advance().last.unexplained,0);
});
test('unseen stock, changed routes, unavailable evidence and skipped ticks break comparisons',()=>{
    flows.observe(a);
    a.inventory.complete=false;
    assert.equal(advance(-600).last,null);
    a.inventory.complete=true;
    assert.equal(advance(600).status,'incomplete');
    a.inventory.rooms.R={};
    a.realm.remotes.R={observation:{drops:[],assets:[],sources:[{id:'remote'}]}};
    Game.rooms.R={getEventLog(){return [{objectId:'A',event:EVENT_HARVEST,data:{amount:4,targetId:'remote'}}];}};
    assert.equal(advance(90).status,'scopeChanged');
    assert.equal(advance(4).last.bySource.remote,4);
    Game.rooms.R.getEventLog=()=>{throw Error('no log');};
    assert.deepEqual(advance().missingLogs,['R']);
    Game.rooms.R.getEventLog=()=>[];
    assert.equal(advance().trends[100].samples,1);
    Game.time+=5;
    assert.equal(advance(-400).status,'baseline');
    assert.equal(advance().trends[1500].samples,1);
});
test('rolling windows expire old samples exactly and never count one tick twice',()=>{
    flows.observe(a);
    logs.A=[{objectId:'A',event:EVENT_HARVEST,data:{targetId:'Asrc',amount:6}}];
    advance(100);
    logs.A=[];
    let report;
    for(let i=0;i<100;i++) report=advance(1);
    assert.equal(report.trends[100].perTick.stockChange,1);
    assert.deepEqual(report.trends[100].perTick.bySource,{});
    assert.equal(report.trends[1500].perTick.bySource.Asrc,6/101);
    assert.equal(report.trends[1500].samples,101);
    assert.equal(report.trends[1500].perTick.stockChange,200/101);
    assert.equal(flows.observe(a),report);
    for(let i=0;i<1400;i++) report=advance(1);
    assert.equal(report.trends[1500].samples,1500);
    assert.equal(report.trends[1500].perTick.stockChange,1);
});

test('home stock separates retained energy from drops, remote stores and internal moves',()=>{
    const home=a.inventory.rooms.A.energy;
    a.inventory.rooms.R={energy:{container:0}};
    a.realm.remotes.R={observation:{drops:[],assets:[],sources:[]}};
    Game.rooms.R={getEventLog:()=>[]};
    flows.observe(a);
    home.storage-=50;
    a.inventory.spawn.available+=50;
    home.dropped=200;
    a.inventory.rooms.R.energy.container=300;
    const first=advance(500);
    assert.equal(first.last.stockChange,500);
    assert.equal(first.last.homeStockChange,0);
    home.container+=100;
    home.dropped-=100;
    const second=advance();
    assert.equal(second.last.stockChange,0);
    assert.equal(second.last.homeStockChange,100);
    assert.equal(second.trends[100].perTick.homeStockChange,50);
    for (let i=0;i<100;i++) advance();
    const report=flows.observe(a);
    assert.equal(report.trends[100].perTick.homeStockChange,0);
    assert.equal(report.trends[1500].perTick.homeStockChange,100/102);
});

test('decay uses opening energy per pile and exposes the remaining discrepancy',()=>{
    a.realm.home.drops=[{energy:1097},{energy:1},{energy:0}];
    flows.observe(a);
    a.realm.home.drops=[];
    const report=advance(-2);
    assert.equal(report.last.decayEstimate,3);
    assert.equal(report.last.operatingNet,0);
    assert.equal(report.last.net,-3);
    assert.equal(report.last.unexplained,1);
    assert.equal(advance().trends[100].perTick.decayEstimate,1.5);
});

test('Economist starts projecting at 100 real intervals and removes past spawn costs',()=>{
    const {forecast}=require('../queen.forecast.js');
    a.realm.home.demand=[];
    a.hive.sites=[];
    a.hive.structures=[];
    a.inventory.spawn={available:300};
    a.inventory.rooms.A.energy={storage:700,terminal:0,container:0};
    a.lifecycle={replacements:[{name:'A',role:'worker',latestStart:100,cost:150}],
        summary:{energyPerTick:0.1},unknownLifetime:[],unassessed:[]};
    flows.observe(a);
    logs.A=[{objectId:'A',event:EVENT_HARVEST,data:{targetId:'Asrc',amount:4}},
        {objectId:'A',event:EVENT_UPGRADE_CONTROLLER,data:{energySpent:1}}];
    Game.creeps.new={body:[{type:'work'},{type:'move'}]};
    for (let i=1;i<=100;i++) {
        Game.spawns.A.spawning=i<=6 ? {name:'new'} : null;
        a.flows=advance(i===1 ? -147 : 3);
        a.inventory.rooms.A.energy.storage=a.inventory.resources.energy.total-300;
        if (i===99) assert.equal(forecast(a).windows[100].projectedBalance,null);
    }
    const result=forecast(a);
    assert.equal(result.rate.samples,100);
    assert.equal(result.rate.perTick,3);
    assert.equal(result.recentRate.perTick,3);
    assert.equal(result.funding.opening,1150);
    assert.equal(result.windows[100].projectedBalance,1300);
    logs.A=[];
    for (let i=0;i<100;i++) a.flows=advance();
    const paused=forecast(a);
    assert.equal(paused.rate.perTick,1.5);
    assert.equal(paused.recentRate.perTick,0);
    Game.time++;
    a.flows=advance();
    assert.equal(forecast(a).windows[100].projectedBalance,null);
    assert.equal(forecast(a).recentRate.perTick,null);
});
test('only dedicated local and remote mining creates transport demand, using roles at harvest',()=>{
    a.colony.A.role='harvester';
    for(const role of ['starter','remoteHarvester']) {
        a.colony[role]={room:'A',role};
        Game.creeps[role]={id:role};
    }
    flows.observe(a);
    a.colony.A.role='starter';
    logs.A=['A','starter','remoteHarvester'].map(objectId=>({objectId,event:EVENT_HARVEST,
        data:{targetId:'Asrc',amount:4}}));
    const report=advance(12);
    assert.equal(report.last.harvested,12);
    assert.equal(report.trends[100].perTick.bySource.Asrc,12);
    assert.equal(report.trends[100].perTick.minedBySource.Asrc,8);
    logs.A=[];
    for(let i=0;i<99;i++) advance();
    const later=advance();
    assert.deepEqual(later.trends[100].perTick.minedBySource,{});
    assert.equal(later.trends[1500].perTick.minedBySource.Asrc,8/101);
});

test('only accelerated upgrades are added back when pricing the next discretionary budget',()=>{
    a.colony.A.accelerated=true;
    flows.observe(a);
    logs.A=[{objectId:'A',event:EVENT_UPGRADE_CONTROLLER,data:{energySpent:4}}];
    assert.equal(advance(-4).trends[100].perTick.acceleratedSpent,4);
    a.colony.A.accelerated=false;
    logs.A=[];
    advance();
    logs.A=[{objectId:'A',event:EVENT_UPGRADE_CONTROLLER,data:{energySpent:1}}];
    const report=advance(-1);
    assert.equal(report.last.spend.upgrade,1);
    assert.equal(report.last.acceleratedSpent,0);
});
