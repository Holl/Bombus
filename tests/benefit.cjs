const test=require('node:test');
const assert=require('node:assert/strict');
process.env.NODE_PATH=require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open}=require('queen.deliberation');
const {analyze}=require('queen.relationships');
const {assess}=require('queen.contention');
const tick=100;
const record={home:'A',status:'active',lastSeen:tick,reign:2,priorities:[]};
function hive(items) {
    const review={tick,queen:'A',complete:true,items};
    review.relationships=analyze(review);
    return {name:'A',priorityCandidates:review,protections:{tick,queen:'A',reign:2,findings:{
        recovery:{details:{ready:1500,spent:0}},solvency:{details:{localLimit:6000}}}}};
}
const read=q=>open(q,tick,record);
const item=objective=>({objective,id:objective,category:'stability',subject:{room:'A'},reasons:[],resources:[]});
function replacements() {
    const names=['a','b'];
    const q=hive(names.map(bee=>({...item('preserveEssentialService'),id:bee,category:'continuity',
        subject:{room:'A',bee},resources:['spawn'],deadline:tick})));
    q.lifecycle={tick,unknownLifetime:[],unassessed:[],spawnAvailability:[{name:'One',free:0}],
        replacements:names.map((name,i)=>({name,spawn:'One',cost:500,startIn:i*9,latestStart:0,slack:-9*i,
            spawnTicks:9,travelMin:3,ttl:12,spawnOnly:false}))};
    q.colony={};
    q.logistics={tick,sources:{},transport:{tick,sources:{}}};
    for (const name of names) {
        const source='s'+name;
        q.colony[name]={role:'harvester',source};
        q.logistics.sources[source]={room:'A',harvesters:[name]};
        const rate=name==='a'?8:4;
        q.logistics.transport.sources[source]={room:'A',destinationOpen:true,
            100:{samples:100,routeTicks:100,minedPerTick:10,deliveredPerTick:rate},
            1500:{samples:650,routeTicks:620,trips:5,minedPerTick:rate,deliveredPerTick:10}};
    }
    q.contention=assess(q,tick);
    return q;
}
test('production comparisons require sustained observed delivery and do not allocate or decide',()=>{
    const q=replacements();
    const before=JSON.stringify(q);
    const r=read(q);
    assert.equal(JSON.stringify(q),before);
    assert.equal(r.items[0].benefit.recentThroughput,8);
    assert.equal(r.items[0].benefit.longThroughput,8);
    assert.deepEqual(r.competition[0].benefit.leading,['a']);
    assert.equal(r.competition[0].precedence.status,'tied');
    assert.ok(r.items.every(i=>i.recommendation===null));
    const route=q.logistics.transport.sources.sa;
    route[100].deliveredPerTick=2;
    assert.equal(read(q).competition[0].benefit.reason,'productionTrendsDisagree');
    route[1500].minedPerTick=2;
    assert.deepEqual(read(q).competition[0].benefit.leading,['b']);
});

test('comparative judgment uses comparable benefits only after equal responsibility and loss',()=>{
    const q=replacements();
    const judge=()=>read(q).competition[0].judgment;
    assert.deepEqual(judge(),{status:'preferred',basis:'benefit',reason:'higherObservedThroughput',
        leading:['a'],readiness:'ready'});
    const route=q.logistics.transport.sources.sa;
    route[100].deliveredPerTick=2;
    assert.deepEqual(judge(),{status:'unresolved',basis:'benefit',reason:'productionTrendsDisagree',leading:[]});
    route[100].deliveredPerTick=route[1500].minedPerTick=4;
    assert.equal(judge().status,'tied');
    assert.deepEqual(judge().leading,['a','b']);
    route[1500].trips=0;
    assert.equal(judge().status,'unresolved');
    q.priorityCandidates.items[1].category='survival';
    assert.deepEqual(judge(),{status:'preferred',basis:'authority',reason:'preserveHive',
        leading:['b'],readiness:'blocked'});
});
