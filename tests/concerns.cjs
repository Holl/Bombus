const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../queen.assessment');
const {review} = require('../queen.priorities');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {identify} = require('queen.concerns');

const report = (status,fields={}) => ({tick:100,status,reasons:[],...fields});
function queen(overrides={}) {
    const q = {name:'A',independence:report('independent'),economicHealth:report('balanced'),
        resilience:report('buffered'),threatSeverity:report('clear'),developmentPotential:report('steady'),
        imperialCapacity:report('noSurplus'),...overrides};
    q.assessment = assess(q,100);
    return q;
}
const identifyItems = overrides => identify(queen(overrides),100).items;

test('healthy Queens, ordinary presence, transient economic signals and no surplus require no action',()=>{
    assert.deepEqual(identifyItems({}),[]);
    assert.deepEqual(identifyItems({economicHealth:report('surplus',{reasons:['homeStockNotGrowing']}),
        imperialCapacity:report('withheld',{reasons:['spawnPending']}),
        threatSeverity:report('watch',{rooms:{A:{status:'watch',findings:[{status:'watch',reason:'presence'}]}}}),
        developmentPotential:report('deferred',{routineGround:['source']})}),[]);
});

test('partial reports keep confirmed emergencies, merge local supply concerns and ignore missing history',()=>{
    const q = queen({independence:report('dependent',{complete:false,controller:{downgradeIn:42},
        reasons:['cannotSpawnStarter','noLocalChain','downgradeSoon','controllerUncovered','productionHistory']}),
        imperialCapacity:report('unknown',{localShortfall:300})});
    const before = JSON.stringify(q);
    const result = identify(q,100);
    assert.equal(result.complete,false);
    assert.deepEqual(result.items.map(p=>p.category),['survival','survival','stability']);
    assert.deepEqual(result.items[0].reasons,['cannotSpawnStarter','noLocalChain']);
    assert.equal(result.items[1].deadline,142);
    assert.equal(JSON.stringify(q),before);
});

test('two risks to one essential Bee yield one proposal with the earliest deadline and no live order',()=>{
    const [p,...rest] = identifyItems({independence:report('fragile',{
        reasons:['replacementRisk','replacementShortfall'],replacements:{
            firstRisk:{name:'Worker 4',dueIn:15},firstShortfall:{name:'Worker 4',dueIn:10}}})});
    assert.equal(rest.length,0);
    assert.equal(p.deadline,110);
    assert.equal(p.subject.bee,'Worker 4');
    assert.equal(p.status,undefined);
    assert.equal(p.reasons.length,2);
    const r = {status:'active',lastSeen:100,priorities:[]};
    assert.equal(review(r,p,100).id,p.id);
});

test('skipped, foreign and stale assessments cannot produce or resolve objectives',()=>{
    const q = queen({independence:report('dependent',{tick:99,reasons:['cannotSpawnStarter']})});
    assert.deepEqual(identify(q,100).items,[]);
    assert.equal(identify(q,101),null);
    q.assessment.queen = 'B';
    assert.equal(identify(q,100),null);
    delete q.assessment;
    assert.equal(identify(q,100),null);
});

test('unassisted breach deadlines escalate urgency without declaring a survival crisis',()=>{
    function breach(inTicks) {
        return identifyItems({threatSeverity:report('serious',{rooms:{R:{status:'serious',
            findings:[{status:'serious',reason:'projectedBreach',inTicks}]}}})})[0];
    }
    assert.equal(breach(26).urgency,'high');
    assert.equal(breach(25).urgency,'critical');
    assert.equal(breach(0).category,'stability');
    assert.equal(breach(0).consequence.effect,'projectedBreach');
    assert.equal(breach(undefined).urgency,'high');
});
