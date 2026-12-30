const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const {assess} = require('queen.resilience');
const {mapSupply} = require('tools.logistics');
const transport = require('tools.transport');
const {forecast} = require('queen.forecast');
const reserves = require('queen.reserves');
const independence = require('queen.independence');
const {summarize} = require('empress.treasury');
const health = require('queen.economicHealth');

Object.assign(global,{OK:0, MOVE:'move', WORK:'work', CARRY:'carry', CREEP_LIFE_TIME:1500,
    STRUCTURE_CONTAINER:'container',BODYPART_COST:{move:50,work:100,carry:50}});
const tick=80;
const job=(name,latestStart,cost=200,spawnTicks=9)=>({name,latestStart,cost,spawnTicks,role:'worker'});
const box=(id,x,energy)=>({id,x,y:10,energy,type:'container',free:2000-energy});
const bee=(role,source,room='A')=>({role,source,room,remoteRoom:room==='A'?null:room,
    physical:{capabilities:{harvest:2,carry:50,fatigueRecovery:2}}});

function queen({ready=400,stored=0,drones=0,lanes=[0,0],jobs=[],committed=0,
    spending=5,controller=2,downgrade=5000,prepare=()=>{}}={}) {
    const home={name:'A',sources:[{id:'a',x:10,y:10},{id:'b',x:12,y:10}],
        assets:[box('aBox',9,1000),box('shared',11,300),box('bBox',13,600)],
        storage:stored?'store':false,demand:[],hostiles:[],sites:[],drops:[],downgrade};
    const role=stored?'collector':'worker';
    const colony={a:bee('harvester','a'),b:bee('harvester','b'),x:bee(role,'a'),y:bee(role,'b')};
    for(let i=0;i<drones;i++) colony['d'+i]=bee('drone');
    const spawnAvailability=lanes.map((free,i)=>({name:'spawn'+i,free}));
    const perTick={harvested:10,bySource:{a:6,b:4},minedBySource:{a:6,b:4},spent:spending,
        spawnSpent:0,decayEstimate:0,unexplained:0,homeDelivered:5,stockChange:0,homeStockChange:0,
        imports:0,exports:0};
    const q={name:'A',realm:{home,remotes:{},maintenance:{tick,complete:true,
        priorities:{urgent:[],soon:[]},byId:{}}},colony,
        hive:{idleSpawns:[],sites:[],structures:[]},
        composition:{tick,homeServices:{controller,starters:0,repair:1},bySource:{}},
        flows:{tick,status:'observed',trends:{100:{samples:100,perTick},1500:{samples:300,perTick}}},
        lifecycle:{tick,horizon:100,spawnAvailability,replacements:jobs,unknownLifetime:[],unassessed:[],
            summary:{activeSpawns:lanes.length,energyPerTick:jobs.reduce((n,j)=>n+j.cost,0)/1500}}};
    const route=(refill,storage)=>({1500:{ticks:300,trips:0,refill,storage,deliveredPerTick:(refill+storage)/300}});
    const routes={a:route(stored?0:90,stored?90:0),b:route(stored?0:90,stored?90:0)};
    if (stored) routes.store=route(180,0);
    prepare(q,routes,route,perTick);
    const container=home.assets.reduce((sum,asset)=>sum+asset.energy,0);
    q.inventory={tick,complete:true,spawn:{available:ready,capacity:1200,deficit:1200-ready},
        rooms:{A:{energy:{storage:stored,container,terminal:10000}}}};
    q.logistics=mapSupply(q,tick);
    q.logistics.performance={tick,routes};
    q.logistics.transport=transport.assess(q);
    q.forecast=forecast(q);
    q.reserve=reserves.assess(q);
    q.independence=independence.assess(q,tick);
    summarize({tick,queens:{A:q}},{empireObject:{queens:['A']},queenObject:{A:{recovering:false}}},
        {aid:{queen:'A',amount:committed}});
    q.economicHealth=health.assess(q,tick);
    return q;
}
const report=q=>assess(q,tick);

test('a home route outage strands only exclusive stock and leaves all input reports unchanged',()=>{
    const q=queen(), before=JSON.stringify(q);
    const r=report(q);
    assert.equal(r.status,'resilient');
    assert.equal(r.baseline.opening,2300);
    assert.equal(r.home.a.inaccessible,1000);
    assert.equal(r.home.a.opening,1300);
    assert.equal(r.home.a.remainingRoutes,1);
    assert.equal(r.home.a.rate,-1);
    assert.equal(r.home.a.minimum,1200);
    assert.equal(r.home.b.opening,1700);
    assert.equal(r.home.b.rate,1);
    assert.equal(r.drone,null);
    assert.equal(JSON.stringify(q),before);
});

test('a temporary harvest stop checks bills exactly once and never spends commitments or terminal stock',()=>{
    const r=report(queen({committed:300,jobs:[job('early',50,500),job('late',600,300)]}));
    assert.equal(r.noHarvest.opening,2000);
    assert.equal(r.noHarvest.rate,-5);
    assert.equal(r.noHarvest.due,800);
    assert.equal(r.noHarvest.firstGapIn,301);
    assert.equal(r.noHarvest.minimum,2000-7500-800);
    assert.equal(r.home.a.due,500);
    assert.equal(r.home.a.minimum,400);
    assert.equal(r.status,'resilient');
    assert.equal(report(queen({stored:20000,drones:2})).noHarvest.firstGapIn,null);
});

test('decay can exhaust remaining production but cannot drain retained energy',()=>{
    const q=queen({prepare(q,routes,route,rates){
        rates.decayEstimate=7;
        rates.unexplained=-1;
    }});
    const r=report(q);
    assert.equal(r.baseline.rate,-3);
    assert.equal(r.home.a.rate,-6);
    assert.equal(r.noHarvest.rate,-6);
    assert.equal(r.noHarvest.firstGapIn,384);
});

test('a replacement can breach funds between checkpoints even with a positive closing balance',()=>{
    const q=queen({ready:300,spending:1,jobs:[job('a',5,400)],prepare(q){
        q.realm.home.assets=[box('aBox',9,1000)];
    }});
    const r=report(q);
    assert.equal(r.home.a.minimum,-85);
    assert.equal(r.home.a.firstGapIn,5);
    assert.equal(r.home.a.status,'exposed');
    assert.equal(r.baseline.status,'resilient');
    assert.equal(r.status,'exposed');
    assert.ok(r.reasons.includes('homeRoute:a'));
    const now=report(queen({jobs:[job('now',0,1400)]}));
    assert.equal(now.home.a.firstGapIn,0);
});

test('one route can be buffered, and a shared container with no alternate hauler becomes exclusive',()=>{
    const q=queen({ready:800,prepare(q){delete q.colony.y;}});
    const r=report(q);
    assert.equal(r.home.a.inaccessible,1300);
    assert.equal(r.home.a.remainingRoutes,0);
    assert.equal(r.home.a.status,'buffered');
    assert.equal(r.status,'buffered');
    assert.equal(r.home.b,undefined);
    const empty=report(queen({ready:400,prepare(q){delete q.colony.y;}}));
    assert.equal(empty.home.a.firstGapIn,81);
    assert.equal(empty.status,'exposed');
});

test('a single Drone can strand two sources and a large Storage, but a backup protects them',()=>{
    const one=report(queen({stored:500000,drones:1}));
    assert.equal(one.drone.remainingDrones,0);
    assert.equal(one.drone.inaccessible,501900);
    assert.equal(one.drone.lostPerTick,10);
    assert.equal(one.drone.firstGapIn,81);
    assert.equal(one.status,'exposed');
    const two=report(queen({stored:500000,drones:2}));
    assert.equal(two.drone.inaccessible,0);
    assert.equal(two.drone.remainingDrones,1);
    assert.equal(two.drone.status,'resilient');
});

test('a direct Worker preserves shared containers and verified deliveries without a Drone',()=>{
    const q=queen({stored:5000,drones:1,prepare(q,routes,route){
        q.colony.x=bee('worker','a');
        routes.a=route(50,0);
    }});
    const r=report(q);
    assert.equal(r.drone.opening,1700);
    assert.equal(r.drone.lostPerTick,4);
    assert.equal(r.drone.remainingRoutes,1);
    assert.equal(r.drone.status,'resilient');
});

test('a Spawn pause respects busy backups, deadlines, and a job due on the return tick',()=>{
    const one=report(queen({lanes:[0]}));
    assert.equal(one.spawns.spawn0.status,'buffered');
    const r=report(queen({lanes:[0,30],jobs:[job('early',20)]}));
    assert.deepEqual(r.spawns.spawn0,{status:'exposed',missed:'early',dueIn:20,startIn:30});
    assert.equal(r.spawns.spawn1.status,'resilient');
    const boundary=report(queen({lanes:[0],jobs:[job('return',100)]}));
    assert.equal(boundary.spawns.spawn0.missed,null);
    const packed=report(queen({jobs:[job('a',1),job('b',5)]}));
    assert.equal(packed.spawns.spawn0.missed,'b');
    assert.equal(packed.spawns.spawn0.startIn,9);
});

test('controller coverage distinguishes a backup, a tolerable wait and a downgrade',()=>{
    assert.equal(report(queen()).controller.status,'resilient');
    assert.equal(report(queen({controller:1})).controller.status,'buffered');
    const r=report(queen({controller:1,downgrade:100}));
    assert.equal(r.controller.status,'exposed');
    assert.ok(r.reasons.includes('controller'));
});

test('the baseline preserves a current recovery failure and distinguishes drawing on the reserve',()=>{
    const blocked=report(queen({lanes:[]}));
    assert.equal(blocked.status,'exposed');
    assert.ok(blocked.reasons.includes('localRecovery'));
    const r=report(queen({ready:250,prepare(q){
        q.realm.home.assets=[];
    }}));
    assert.equal(r.baseline.status,'resilient');
    assert.equal(r.home.a.remainingRoutes,1);
    assert.equal(r.home.a.minimum,150);
    assert.equal(r.home.a.firstGapIn,null);
    assert.equal(r.home.a.status,'buffered');
    assert.equal(r.home.b.status,'resilient');
    assert.equal(r.status,'buffered');
});

test('a direct Worker needs traced refill evidence to count as a distribution backup',()=>{
    const q=queen({stored:5000,drones:1,prepare(q){
        q.colony.extra=bee('worker','a');
    }});
    const r=report(q);
    assert.equal(r.drone.opening,1700);
    assert.equal(r.drone.remainingRoutes,0);
    assert.equal(r.drone.lostPerTick,10);
    assert.equal(r.drone.status,'buffered');
});

test('missing or stale inputs never turn into evidence of resilience',()=>{
    for (const change of [q=>q.independence.status='unknown',q=>q.economicHealth.status='unknown',
        q=>q.forecast.tick--,q=>q.logistics.transport.tick--,q=>q.reserve.tick--,
        q=>q.lifecycle.spawnAvailability[0].free=null,q=>q.flows.trends=null,
        q=>delete q.logistics.performance,q=>q.flows.trends[1500].samples=99]) {
        const q=queen();
        change(q);
        assert.equal(report(q).status,'unknown',String(change));
    }
});

const continuity = require('queen.continuity');
function continuityReport(q) {
    q.resilience = report(q);
    return continuity.assess(q,tick);
}
function outage(f, service, subject) {
    return f.details.interruptions.find(x=>x.service===service && (!subject || x.subject===subject));
}

test('continuity distinguishes a stranded distribution chain from a redundant Drone',()=>{
    const one = continuityReport(queen({stored:500000,drones:1}));
    assert.equal(outage(one,'distribution').status,'essential');
    assert.equal(outage(one,'distribution').limit,81);
    assert.equal(outage(continuityReport(queen({stored:500000,drones:2})),'distribution').status,'tolerable');
});

test('a missed Harvester replacement can have temporary cover, not a permanent exemption',()=>{
    const q = queen({jobs:[{...job('a',20),role:'harvester',risk:'late'}]});
    const f = continuityReport(q);
    assert.equal(f.details.coveredReplacement,'a');
    assert.equal(f.status,'strained');
    const only = queen({jobs:[{...job('a',20),role:'harvester',risk:'late'}],prepare(q){delete q.colony.y;}});
    assert.equal(continuityReport(only).status,'atRisk');
});

test('a pending spawn or missing forecast prevents using an obsolete schedule',()=>{
    const q = queen();
    q.spawnAttempts=[{name:'new',code:OK}];
    assert.equal(continuityReport(q).status,'unknown');
    delete q.spawnAttempts;
    q.forecast.tick--;
    assert.equal(continuity.assess(q,tick).status,'unknown');
});
