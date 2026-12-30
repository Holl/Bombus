const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {publish} = require('queen.workOrders');
const orders = require('tools.workOrders');
Object.assign(global,{OK:0,ERR_NOT_IN_RANGE:-9,STRUCTURE_SPAWN:'spawn',STRUCTURE_CONTAINER:'container',
    STRUCTURE_TOWER:'tower',STRUCTURE_ROAD:'road',RESOURCE_ENERGY:'energy',CARRY_CAPACITY:50,
    REPAIR_COST:0.01,RAMPART_DECAY_AMOUNT:300,RAMPART_DECAY_TIME:100,
    CONTAINER_DECAY:5000,CONTAINER_DECAY_TIME_OWNED:500,
    Game:{time:1,getObjectById:id=>({id,my:true,hits:100,store:{getFreeCapacity:()=>1000}})}});
const bee = name=>({name,memory:{},pos:{x:2,y:2},store:{energy:100},
    build:()=>OK,repair:()=>OK,transfer:()=>OK});
const board = (home,colony={},security)=>publish({name:'A',realm:{home},colony,security},{},{},1);

test('a large build admits two, retains travelers and yields to imminent container loss',()=>{
    const sites = [2,8].map(x=>({id:String(x),type:'extension',x,y:2,progress:0,total:1500}));
    const a=bee('a'), b=bee('b'), c=bee('c');
    const colony={c:{role:'carpenter',workTarget:'2'}};
    const first=board({sites},colony);
    c.memory.constructionId='2';
    for (const unit of [a,b,c]) orders.work(unit,first);
    assert.deepEqual(first.structures.map(j=>j.claims.length),[2,1]);
    assert.equal(b.memory.constructionId,'8');
    const next=board({sites});
    orders.work(b,next);
    assert.equal(b.memory.constructionId,'8');
    const urgent=board({sites,sources:[{x:3,y:2}],assets:[
        {id:'box',type:'container',hits:100,hitsMax:250000,x:4,y:2,ticksToDecay:10}]});
    orders.work(b,urgent);
    assert.equal(b.memory.repairTarget,'box');
    assert.equal(urgent.structures[0].slots,2);
    assert.equal(b.memory.constructionId,undefined);
});

test('survival repairs stop at the decay floor and ignore unplanned walls',()=>{
    const rampart={type:'rampart',id:'r',hits:100,hitsMax:1e7};
    const assets=[rampart,{...rampart,id:'w',type:'constructedWall'}];
    const first=board({assets});
    assert.equal(first.structures.length,1);
    assert.equal(first.structures[0].targetHits,301);
    assert.equal(first.repairEnergy,3);
    rampart.hits=301;
    assert.equal(board({assets}).structures.length,0);
});

test('refills count incoming loads, redirect during an attack and release missing Bees',()=>{
    const demand=[{id:'s',type:'spawn',energy:150,thirst:150},{id:'t',type:'tower',energy:100,thirst:900}];
    const colony={a:{deliveryTarget:'s',role:'drone',energy:100}};
    const a=bee('a'), b=bee('b');
    a.memory.deliveryTargetID='s';
    const calm=board({demand},colony);
    b.transfer=(target,resource,amount)=>{assert.equal(amount,50);return OK;};
    orders.deliver(b,calm);
    assert.equal(calm.deliveries[0].remaining,0);
    const attack=board({demand},colony,{tick:1,hive:{contacts:[{capabilities:{attack:30}}]}});
    orders.deliver(a,attack);
    assert.equal(attack.deliveries[0].id,'t');
    assert.equal(attack.deliveries[0].claims[0].name,'a');
    assert.equal(attack.deliveries[1].remaining,150);
    assert.equal(board({demand}).deliveries[0].remaining,150);
});

test('a campaign pauses optional sites while retaining survival repairs and deliveries',()=>{
    const home={sites:[{type:'extension',id:'site',progress:0,total:3000}],
        assets:[{id:'box',type:'container',hits:100,hitsMax:250000,ticksToDecay:10}],
        demand:[{id:'s',type:'spawn',energy:150,thirst:150}]};
    const result=publish({name:'A',realm:{home},fiscal:{hold:true}},{},{},1);
    assert.equal(result.deliveries.length,1);
    assert.deepEqual(result.structures.map(j=>j.id),['box']);
    assert.equal(result.construction,0);
    assert.equal(result.essentialRepairs,2499);
});
