const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const architect = require('queen.architect');
const queen = require('queen');
const {mapSupply} = require('tools.logistics');
Object.assign(global,{STRUCTURE_CONTAINER:'container',STRUCTURE_ROAD:'road',STRUCTURE_WALL:'constructedWall',
    STRUCTURE_CONTROLLER:'controller',STRUCTURE_SPAWN:'spawn',STRUCTURE_EXTENSION:'extension',
    STRUCTURE_TOWER:'tower',STRUCTURE_STORAGE:'storage',FIND_MY_SPAWNS:1,FIND_SOURCES:2,
    CONTROLLER_STRUCTURES:{spawn:[0,1,1,1,1],extension:[0,0,5,10,20],road:[2500,2500,2500,2500,2500],
        container:[5,5,5,5,5],tower:{1:0,2:0,3:1,4:1},storage:{1:0,2:0,3:0,4:1}},
    CONSTRUCTION_COST:{extension:3000,road:300,storage:30000}});

function fixture(level=3) {
    const home={name:'A',level,sources:[{id:'s',x:5,y:6}],drops:[],
        assets:[{id:'origin',type:'spawn',x:25,y:25},{id:'built',type:'extension',x:25,y:23},
            {id:'road',type:'road',x:23,y:23}],
        sites:[{id:'project',type:'extension',x:25,y:22}]};
    const q={realm:{home,remotes:{}},hive:{structures:home.assets,sites:home.sites},colony:{}};
    return q;
}
function index(q) {
    q.logistics=mapSupply(q,7);
    return architect.realmInventory(q);
}

test('available slots, layout gaps and next-level changes are distinct observations',()=>{
    const inventory=index(fixture());
    const before=JSON.stringify(inventory);
    const r=architect.availability(inventory);
    assert.equal(JSON.stringify(inventory),before);
    assert.equal(r.tick,7);
    const {capacity,plan,sources}=r.hive;
    assert.deepEqual(capacity.byType.extension,{limit:10,unlocked:true,built:1,sites:1,
        available:8,overLimit:0,baseCost:3000});
    assert.equal(capacity.byType.storage.unlocked,false);
    assert.deepEqual(capacity.nextLevel,{extension:10,storage:1});
    assert.equal(capacity.byType.road.available,2499);
    assert.equal(plan.built,1);
    assert.equal(plan.sites,1);
    assert.equal(plan.missing.length,25);
    assert.deepEqual(plan.missing.find(p=>p.type==='tower'),
        {stage:3,type:'tower',x:23,y:23,occupants:['road'],inRoom:true});
    assert.equal(sources.s,'ground');
});
test('a full quota does not erase a layout mismatch or authorize work',()=>{
    const q=fixture(2);
    for(let i=0;i<3;i++) q.hive.structures.push({id:'extra'+i,type:'extension',x:i,y:10});
    const r=architect.availability(index(q)).hive;
    assert.equal(r.capacity.byType.extension.available,0);
    assert.equal(r.plan.missing.filter(p=>p.type==='extension').length,3);
    q.realm.home.level=1;
    const reduced=architect.availability(index(q)).hive;
    assert.equal(reduced.capacity.byType.extension.overLimit,5);
    assert.equal(reduced.plan.status,'noTemplate');
});
test('uncertain anchors and incomplete records never invent missing tiles',()=>{
    const q=fixture(4);
    q.hive.structures.push({id:'other',type:'spawn',x:30,y:30});
    assert.equal(architect.availability(index(q)).hive.plan.status,'uncertainAnchor');
    q.hive.structures.pop();
    q.hive.sites.push({id:'unclassified'});
    const r=architect.availability(index(q)).hive;
    assert.equal(r.plan.status,'partial');
    assert.equal(r.plan.missing.length,0);
    assert.equal(r.capacity.byType.extension.available,null);
    assert.equal(r.sources.s,'unknown');
    q.realm.home.level=undefined;
    assert.equal(architect.availability(index(q)).hive.capacity,null);
});
test('remote coverage uses unowned limits and never applies the home diamond outside the Hive',()=>{
    const q=fixture(4);
    const observation={name:'R',visible:true,assets:[],sources:[{id:'r',x:3,y:3}],drops:[],
        sites:[{id:'containerSite',type:'container',x:3,y:4,my:true}]};
    q.realm.remotes.R={observation};
    const r=architect.availability(index(q)).remotes.R.availability;
    assert.equal(r.sources.r,'building');
    assert.equal(r.capacity.level,0);
    assert.equal(r.capacity.byType.container.available,4);
    assert.equal(r.capacity.byType.storage,undefined);
    assert.equal(r.plan,undefined);
    q.realm.remotes.R={observation:{name:'R',visible:false},lastSeen:4};
    assert.deepEqual(architect.availability(index(q)).remotes.R,
        {status:'unseen',lastSeen:4,availability:null});
});
test('only the Queen level change gate issues the existing diamond and route orders',()=>{
    const orders=[];
    const room={controller:{pos:{x:12,y:12}},find:kind=>kind===FIND_MY_SPAWNS?[{pos:{x:25,y:25}}]:[],
        createConstructionSite:(x,y,type)=>orders.push([x,y,type]),
        getPositionAt:(x,y)=>({createConstructionSite:type=>orders.push([x,y,type]),
            findPathTo:()=>[{x:15,y:15},{x:14,y:14}]})};
    const q={level:2,levelUpBool:0,inactiveSpawns:[],imperialOrder:{type:'none'},bees:{},harvestedSources:[]};
    global.Game={time:1,rooms:{A:room}};
    global.Memory={census:{queenObject:{A:q}}};
    queen('A');
    architect.availability(index(fixture(3)));
    assert.equal(orders.length,0);
    q.levelUpBool=1;
    queen('A');
    assert.deepEqual(orders.splice(0),[[25,23,'extension'],[25,22,'extension'],[26,22,'extension'],
        [24,22,'extension'],[25,21,'extension'],[25,24,'road'],[24,23,'road'],[26,23,'road'],
        [27,22,'road'],[23,22,'road'],[26,21,'road'],[24,21,'road'],[25,20,'road']]);
    q.level=3;
    queen('A');
    assert.equal(orders.length,15);
    assert.deepEqual(orders[0],[23,23,'tower']);
    assert.deepEqual(orders[1],[25,29,'extension']);
    assert.deepEqual(orders[14],[15,15,'road']);
    orders.length=0;
    q.level=4;
    queen('A');
    assert.equal(orders.length,27);
    assert.deepEqual(orders[0],[27,23,'storage']);
    assert.deepEqual(orders[1],[22,26,'extension']);
    assert.deepEqual(orders[14],[28,26,'extension']);
});
