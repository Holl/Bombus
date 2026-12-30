const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open} = require('queen.deliberation');
const {analyze} = require('queen.relationships');
const {assess} = require('queen.contention');
const tick=100;
const record={home:'A',reign:1,lastSeen:tick,status:'active',priorities:[]};
const review=q=>open(q,tick,record);
function hive(items) {
    const priorityCandidates={tick,queen:'A',complete:true,items};
    priorityCandidates.relationships=analyze(priorityCandidates);
    return {name:'A',priorityCandidates,protections:{tick,queen:'A',reign:1,findings:{
        recovery:{details:{ready:2000,spent:0}},continuity:{details:{horizon:100}}
    }}};
}
const concern=(objective,category='continuity')=>({id:objective,objective,category,
    subject:{room:'A'},resources:[],reasons:[],deadline:null});
function replacements() {
    const q=hive(['Miner','Courier'].map(bee=>({...concern('preserveEssentialService'),
        id:bee,subject:{room:'A',bee},resources:['spawn'],deadline:100,
        consequence:{effect:'essentialServiceInterrupted'}})));
    const jobs=['Miner','Courier'].map((name,i)=>({name,spawn:'One',spawnTicks:9,travelMin:4,
        ttl:13,startIn:i*9,latestStart:0,slack:-i*9,cost:i?200:1500,spawnOnly:false}));
    q.lifecycle={tick,spawnAvailability:[{name:'One',free:0}],unknownLifetime:[],unassessed:[],replacements:jobs};
    q.contention=assess(q,tick);
    return q;
}

test('temporary cover shifts consequence toward the uncovered service regardless of body price',()=>{
    const q=replacements();
    assert.equal(review(q).competition[0].consequence.status,'tied');
    q.protections.findings.continuity.details.coveredReplacement='Miner';
    const before=JSON.stringify(q);
    const r=review(q);
    const group=r.competition[0];
    assert.equal(group.precedence.status,'tied');
    assert.deepEqual(group.consequence.leading,['Courier']);
    assert.deepEqual(group.judgment,{status:'preferred',basis:'consequence',reason:'greaterServiceImpact',
        leading:['Courier'],readiness:'blocked'});
    assert.equal(group.timing.plans[1].delays[0].covered,true);
    assert.equal(group.timing.plans[0].delays[0].covered,false);
    assert.equal(r.items[0].consequence.leadTime,13);
    assert.equal(r.items[0].consequence.replacementEnergy,1500);
    assert.equal(r.items[1].consequence.lateBy,9);
    assert.ok(r.items.every(i=>i.recommendation===null));
    assert.equal(JSON.stringify(q),before);
});

test('last level and last Spawn losses require outside help, remote events do not inherit home evidence',()=>{
    const q=hive([concern('protectController'),concern('protectRealm'),concern('restoreLocalSupply')]);
    const f=q.protections.findings;
    f.sovereignty={details:{level:1,owned:true,downgradeIn:8,activeSpawns:1,spawnLossIn:5}};
    f.recovery.details.restart='blocked';
    assert.ok(review(q).items.every(i=>i.consequence.recoverability==='externalHelp'));
    f.sovereignty.details.level=6;
    q.priorityCandidates.items[1].subject.room='R';
    f.recovery.details.restart='funded';
    f.recovery.details.earliestHarvestIn=10;
    const r=review(q);
    assert.equal(r.items[0].consequence.recoverability,'requiresWork');
    assert.equal(r.items[1].consequence.severity,'unknown');
    assert.equal(r.items[2].consequence.earliestHarvestIn,10);
});
