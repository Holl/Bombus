const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open} = require('queen.deliberation');
const {analyze} = require('queen.relationships');

function fixture() {
    const scope = {queen:'A',tick:100};
    const record = {home:'A',status:'active',lastSeen:100,reign:2,
        priorities:[{id:'one',status:'deferred'},{id:'two',status:'withdrawn'}]};
    const items = ['one','two'].map(id=>({id,objective:id,subject:{room:'A'},category:'stability',
        urgency:'high',deadline:null,resources:['energy'],reasons:['cost']}));
    const review = {...scope,complete:true,items};
    review.relationships = analyze(review);
    const q = {name:'A',priorityCandidates:review,protections:{...scope,reign:2},
        imperialOrder:{type:'war'},contention:{...scope,answers:[]}};
    return {q,record,review,request:review.relationships.questions[0]};
}

test('current candidates keep standing state distinct from recommendations and share unresolved questions',()=>{
    const {q,record,review,request} = fixture();
    const before = JSON.stringify({q,record});
    const r = open(q,100,record);
    assert.deepEqual(r.items.map(i=>i.standing),['deferred',null]);
    assert.ok(r.items.every(i=>i.recommendation === null));
    assert.deepEqual(r.items.map(i=>i.questions),[[0],[0]]);
    assert.equal(r.questions.length,1);
    assert.equal(JSON.stringify({q,record}),before);
    q.contention.answers = [{...request,status:'unknown',reason:'pendingSpawnCost'}];
    assert.equal(open(q,100,record).questions[0].reason,'pendingSpawnCost');
    q.contention.answers = [{...request,status:'shortfall',unpriced:['two']}];
    assert.equal(open(q,100,record).questions[0].reason,'unpricedOptions');
    q.contention.answers = [{...request,status:'shared',partial:true}];
    assert.equal(open(q,100,record).questions[0].reason,'partialAnswer');
    q.contention.answers = [{...request,status:'shortfall'}];
    assert.deepEqual(open(q,100,record).questions,[]);
    q.contention.answers[0].objectives = ['other'];
    assert.equal(open(q,100,record).questions[0].reason,'awaitingAssessment');
    q.contention.answers = [{...request,status:'covered'}];
    q.contention.tick--;
    review.complete = false;
    assert.equal(open(q,100,record).assessmentComplete,false);
    assert.equal(open(q,100,record).questions.length,1);
});

test('scope requires current candidates, safeguards and the same active reign',()=>{
    const {q,record} = fixture();
    for (const patch of [{home:'B'},{lastSeen:99},{reign:3},{status:'absent'}]) {
        assert.equal(open(q,100,{...record,...patch}),null);
    }
    assert.equal(open(q,100,null),null);
    assert.equal(open(q,101,record),null);
    q.protections.queen = 'B';
    assert.equal(open(q,100,record),null);
    q.protections.queen = 'A';
    q.priorityCandidates.tick--;
    assert.equal(open(q,100,record),null);
});

test('partial coverage and scoped gaps do not invalidate independent evidence',()=>{
    const {q,record,review,request}=fixture();
    review.complete=false;
    review.items[0].objective='protectController';
    review.items[0].deadline=110;
    q.protections.findings={sovereignty:{details:{owned:true,level:1,downgradeIn:10,upgradeBlocked:12}}};
    review.relationships.dependencies=[{objective:'two',requires:'protectReplacementFunding',related:[]}];
    q.contention.answers=[{...request,partial:true,status:'covered'}];
    const r=open(q,100,record);
    assert.equal(r.confidence.coverage,'partial');
    assert.equal(r.items[0].confidence.readiness,'supported');
    assert.equal(r.items[0].feasibility.status,'blocked');
    assert.equal(r.items[0].confidence.consequence,'supported');
    assert.equal(r.items[0].confidence.safeDelay,'unknown');
    assert.equal(r.items[0].confidence.sharedResources,'unknown');
    assert.equal(r.items[1].confidence.prerequisite,'unknown');
    assert.equal(r.competition[0].confidence.coverage,'partial');
    q.contention.tick--;
    const stale=open(q,100,record);
    assert.equal(stale.competition[0].confidence.contention,'unknown');
    assert.equal(stale.competition[0].confidence.coverage,undefined);
    review.items=[];
    assert.equal(open(q,100,record).confidence.coverage,'partial');
});
