const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const architect = require('queen.architect');
const {mapSupply} = require('tools.logistics');
Object.assign(global,{STRUCTURE_CONTAINER:'container',STRUCTURE_ROAD:'road',STRUCTURE_WALL:'constructedWall',
    STRUCTURE_CONTROLLER:'controller',STRUCTURE_SPAWN:'spawn',STRUCTURE_EXTENSION:'extension',STRUCTURE_TOWER:'tower'});

function site(id,progress,total=1000,type='road',x=4) {
    return {id,progress,total,type,x,y:6,my:true};
}
function room(name,sites,assets=[]) {
    return {name,sites,assets,visible:true,drops:[],sources:[]};
}
function run(tick, sites, assets=[], remote=null, name='A') {
    const home=room(name,sites,assets);
    const remotes=remote ? {R:{observation:remote,lastSeen:remote.visible ? tick : tick-1}} : {};
    const q={realm:{home,remotes},hive:{structures:assets,sites},colony:{}};
    q.logistics=mapSupply(q,tick);
    const inventory=architect.realmInventory(q);
    const r=architect.construction(inventory);
    assert.equal(architect.construction(inventory),r);
    return r;
}

test('reports a genuinely idle room without a synthetic finish date',()=>{
    const r=run(1,[]);
    assert.equal(r.hive.status,'idle');
    assert.equal(r.hive.rates,null);
    assert.deepEqual(r.summary,{sites:0,remaining:0,unknown:0,ticksLeft:0,finishTick:null});
});

test('progress across simultaneous sites forecasts the whole queue, including idle ticks',()=>{
    let r;
    for (let i=0;i<=10;i++) {
        r=run(10+i,[site('one',100+Math.floor(i/2)*10),site('two',5*i,500,'extension',9)]);
        if (i<10) assert.equal(r.hive.finishTick,null);
    }
    assert.equal(r.hive.status,'building');
    assert.equal(r.hive.remaining,1300);
    assert.equal(r.hive.byType.extension.remaining,450);
    assert.equal(r.hive.byId.one.lastWorked,19);
    assert.equal(r.hive.byType.extension.lastWorked,19);
    assert.equal(r.hive.byType.road.lastWorked,19);
    assert.equal(r.hive.rates[100].perTick,10);
    assert.equal(r.hive.ticksLeft,130);
    assert.equal(r.summary.finishTick,150);
});

test('the last construction increment needs a new matching structure on the original tile',()=>{
    run(30,[site('a',98,100),site('b',75,100,'extension',2),site('c',0,1000,'road',7)]);
    const r=run(31,[site('c',3,1000,'road',7)],[
        {id:'built',type:'road',x:4,y:6},{id:'other',type:'rampart',x:2,y:6},
        {id:'elsewhere',type:'extension',x:1,y:6}]);
    assert.deepEqual(r.hive.completed,['a']);
    assert.deepEqual(r.hive.disappeared,['b']);
    assert.equal(r.hive.gained,5);
    const done=run(32,[],[{id:'done',type:'road',x:7,y:6}]);
    assert.equal(done.hive.gained,997);
    assert.equal(done.hive.status,'idle');
    assert.equal(done.hive.finishTick,null);
    assert.deepEqual(run(33,[]).hive.completed,[]);
});

test('new sites, cancelled work and unrelated queues cannot inflate build speed',()=>{
    run(40,[site('first',10),site('keep',10,1000,'tower',8)]);
    const r=run(41,[site('new',900),site('keep',15,1000,'tower',8)]);
    assert.equal(r.hive.gained,5);
    assert.deepEqual(r.hive.disappeared,['first']);
    assert.equal(r.hive.byId.new.gained,null);
    const next=run(42,[site('replacement',450)]);
    assert.equal(next.hive.rates,null);
    assert.equal(next.hive.finishTick,null);
});

test('stalled work loses its estimate and resumed work uses the recent rate',()=>{
    let r;
    for(let i=0;i<=101;i++) r=run(100+i,[site('a',i?5:0)]);
    assert.equal(r.hive.status,'stalled');
    assert.equal(r.hive.rates[100].perTick,0);
    assert.equal(r.hive.rates[1500].perTick,5/101);
    assert.equal(r.summary.ticksLeft,null);
    r=run(202,[site('a',15)]);
    assert.equal(r.hive.rates[100].perTick,0.1);
    assert.equal(r.hive.ticksLeft,9850);
});

test('observations reset after a gap, backwards progress or incomplete readings',()=>{
    run(300,[site('a',0)]);
    assert.equal(run(302,[site('a',10)]).hive.gained,null);
    assert.equal(run(303,[site('a',1)]).hive.rates,null);
    const r=run(304,[site('a',5),site('unknown',undefined),site(null,50)]);
    assert.equal(r.hive.status,'incomplete');
    assert.equal(r.complete,false);
    assert.equal(r.summary.unknown,2);
    assert.equal(r.summary.remaining,995);
    assert.equal(r.summary.finishTick,null);
    assert.equal(run(305,[site('a',20)]).hive.gained,null);
});

test('Queens and rooms have separate pacing, with missing vision distinct from completion',()=>{
    let r,b;
    for(let i=0;i<=10;i++) {
        r=run(400+i,[site('a',i*10)],[],room('R',[site('r',i*5)]));
        b=run(400+i,[site('b',i*20)],[],null,'B');
    }
    assert.equal(b.summary.ticksLeft,40);
    assert.equal(r.hive.ticksLeft,90);
    assert.equal(r.remotes.R.work.ticksLeft,190);
    assert.equal(r.summary.ticksLeft,190);
    const absent=run(411,[site('a',110)],[],{name:'R',visible:false});
    assert.equal(absent.complete,false);
    assert.equal(absent.remotes.R.lastSeen,410);
    assert.equal(absent.remotes.R.work,null);
    assert.equal(absent.hive.ticksLeft,89);
    assert.equal(absent.summary.ticksLeft,null);
    const back=run(412,[site('a',120)],[],room('R',[site('r',500)]));
    assert.equal(back.remotes.R.work.gained,null);
    assert.equal(back.summary.ticksLeft,null);
});

test('a fresh snapshot at the same tick never borrows an earlier empty report',()=>{
    assert.equal(run(500,[]).hive.status,'idle');
    const fresh=run(500,[site('s',40)]);
    assert.equal(fresh.hive.remaining,960);
    assert.equal(fresh.hive.status,'observing');
    assert.equal(run(501,[site('s',50)]).hive.gained,10);
});

test('long and short windows expire independently and an old building cannot prove completion',()=>{
    let r;
    for(let i=0;i<=1501;i++) {
        r=run(600+i,[site('a',i===0?0:10)]);
        if (i===1500) assert.equal(r.hive.rates[1500].perTick,10/1500);
    }
    assert.equal(r.hive.rates[1500].perTick,0);
    const old=[{id:'old',type:'road',x:4,y:6}];
    run(2500,[site('site',900)],old);
    assert.deepEqual(run(2501,[],old).hive.disappeared,['site']);
});
