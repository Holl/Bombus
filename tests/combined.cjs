const test=require('node:test');
const assert=require('node:assert/strict');
process.env.NODE_PATH=require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open}=require('queen.deliberation');
const {analyze}=require('queen.relationships');
const {assess}=require('queen.contention');
const tick=50;
const record={home:'A',status:'active',lastSeen:tick,reign:1,priorities:[]};
function hive() {
    const priorityCandidates={tick,queen:'A',complete:true,items:['Miner','Courier'].map(bee=>({
        id:bee,objective:'preserveEssentialService',category:'continuity',subject:{room:'A',bee},
        reasons:['replacementRisk'],resources:['energy','spawn']}))};
    const replacements=priorityCandidates.items.map(({id:name},i)=>({name,spawn:'One',cost:300,ttl:30,
        spawnOnly:false,startIn:9*i,latestStart:9*i,slack:0,spawnTicks:9,travelMin:3}));
    return {name:'A',priorityCandidates,protections:{tick,queen:'A',reign:1,findings:{
        recovery:{details:{ready:500,spent:0}},solvency:{status:'secure',details:{localLimit:1000}},
        discretionaryReserve:{details:{floor:50000,remaining:50500}}}},
        lifecycle:{tick,replacements,spawnAvailability:[{name:'One',free:0}],unknownLifetime:[],unassessed:[]},
        inventory:{tick,spawn:{available:500}},imperialCapacity:{tick,backingGap:0},
        investments:{tick,funding:{eligible:60000,protectedReserve:2000,homeObligations:600,committed:1000,
            remoteWork:0,remoteRepairs:0,rampartSurvival:0,margin:1000}},
        economicHealth:{tick,funding:{projected:{100:1000,500:1000,1500:1000},firstDeadlineGapIn:null}},
        resilience:{tick,baseline:{firstGapIn:null}}};
}
function prepare(q) {
    q.priorityCandidates.relationships=analyze(q.priorityCandidates);
    q.forecast={tick,deadlines:q.lifecycle.replacements.map(j=>({name:j.name,cost:j.cost,dueIn:j.latestStart}))};
    q.contention=assess(q,tick);
    return q;
}
const review=q=>open(q,tick,record);
const use=q=>review(q).combined;
test('the same two bodies need a later refill or face an immediate shortage depending on deadlines',()=>{
    const q=prepare(hive());
    const before=JSON.stringify(q);
    const r=review(q);
    assert.equal(r.combined.status,'conditional');
    assert.deepEqual(r.combined.replacements,{count:2,replacementCost:600,spawnTicks:18,dueNow:300,
        ready:500,refill:0,replenishment:100});
    assert.ok(r.items.every(i=>i.recommendation===null));
    assert.equal(JSON.stringify(q),before);
    Object.assign(q.lifecycle.replacements[1],{latestStart:0,slack:-9});
    const blocked=use(prepare(q));
    assert.equal(blocked.status,'blocked');
    assert.equal(blocked.replacements.refill,100);
    assert.deepEqual(blocked.checks.filter(c=>c.request!==undefined).map(c=>c.status),['blocked','blocked']);
    q.protections.findings.recovery.details.ready=200;
    assert.equal(use(q).replacements.refill,400);
});
test('a project uses only net headroom and the preferred floor stays separate from feasibility',()=>{
    const q=hive();
    q.priorityCandidates.items.pop();
    q.priorityCandidates.items.push({id:'build',category:'development',objective:'improveDefense',
        subject:{room:'A'},resources:['energy','workforce'],reasons:['towerOpportunity']});
    q.developmentPotential={tick,status:'ready',best:{room:'A',status:'ready',type:'tower',benefit:'defense',
        energy:600,workTicks:100}};
    const r=use(prepare(q));
    assert.equal(r.status,'fits');
    assert.deepEqual(r.projects,{extra:600,limitAfter:400,balanceAfter:49900,preferredGap:100});
    assert.equal(r.replacements.replacementCost,300);
    q.protections.findings.solvency.details.localLimit=500;
    assert.equal(use(q).status,'blocked');
    delete q.developmentPotential.best.energy;
    const unknown=use(prepare(q));
    assert.equal(unknown.status,'unknown');
    assert.equal(unknown.projects.extra,null);
    assert.equal(unknown.projects.limitAfter,null);
});

test('an alternate queue cannot spend energy that is missing now or clear an independent bill',()=>{
    const q=hive();
    Object.assign(q.lifecycle.replacements[0],{latestStart:15,slack:15});
    Object.assign(q.lifecycle.replacements[1],{latestStart:4,slack:-5});
    const r=review(prepare(q));
    assert.equal(r.alternatives.length,1);
    const option=r.alternatives[0];
    assert.equal(option.kind,'changeSpawnOrder');
    assert.equal(option.first,'Courier');
    assert.equal(option.status,'conditional');
    assert.equal(option.firstGap,0);
    assert.ok(option.remaining.some(i=>r.combined.checks[i].reason==='refillBeforeLaterStarts'));
    q.resilience.baseline.firstGapIn=4;
    const withBill=review(prepare(q));
    const next=withBill.alternatives[0];
    assert.equal(next.status,'blocked');
    assert.ok(next.remaining.some(i=>withBill.combined.checks[i].reason==='scheduledCostsUnfunded'));
    q.resilience.baseline.firstGapIn=null;
    q.protections.findings.recovery.details.ready=100;
    const poor=review(prepare(q)).alternatives[0];
    assert.equal(poor.firstGap,200);
    assert.equal(poor.status,'blocked');
    q.contention.tick--;
    assert.deepEqual(review(q).alternatives,[]);
});
