const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {analyze} = require('queen.relationships');
const {assess} = require('queen.assessment');
const {identify} = require('queen.concerns');
const review = (items,complete=true) => analyze({tick:100,queen:'A',complete,items});
const item = (objective,resources,room='A') => ({objective,id:objective+'/'+room,subject:{room},resources,reasons:[]});

function replacement() {
    const q = {name:'A',independence:{tick:100,status:'fragile',
        reasons:['replacementRisk','replacementShortfall'],replacements:{
            firstRisk:{name:'Worker',dueIn:5},firstShortfall:{name:'Worker',dueIn:34,gap:250}}},
        economicHealth:{tick:100,status:'strained',reasons:['reserveShortfall','replacementGap'],
            funding:{margin:-300,firstDeadlineGapIn:40}}};
    q.assessment = assess(q,100);
    q.priorityCandidates = identify(q,100);
    return q;
}

test('one protected funding condition per Bee retains its own deadline despite earlier scheduling risk',()=>{
    const {items,relationships:r} = replacement().priorityCandidates;
    const [job,reserve,budget] = items;
    assert.equal(job.deadline,105);
    assert.deepEqual(r.dependencies,[{objective:job.id,requires:'protectReplacementFunding',
        gap:250,deadline:134,related:[budget.id,reserve.id]}]);
    assert.equal(r.complements.length,1);
    assert.equal(r.incompatible.length,0);
    assert.deepEqual(r.independent,[]);
    assert.equal(r.overlaps.length,1);
    assert.equal(r.questions[0].counselor,'economist');
});

test('large groups create one question per applicable specialty and resource without pairwise comparisons',()=>{
    const items = Array.from({length:100},(_,i)=>item('work'+i,['energy','spawn','workforce','infrastructure']));
    items.push(item('protectRealm',['infrastructure']));
    const r = review(items);
    assert.equal(r.overlaps.length,4);
    assert.equal(r.questions.length,5);
    assert.deepEqual(new Set(r.questions.map(q=>q.counselor)),new Set(['economist','architect','workforce','security']));
    assert.equal(r.overlaps.find(g=>g.resource==='energy').objectives.length,100);
    assert.equal(r.complements.length,0);
});

const {open} = require('queen.deliberation');
const record = {home:'A',status:'active',lastSeen:100,reign:1};
const deliberate = q => open(q,100,{...record,priorities:[]});
function fundedSpawn() {
    const q = replacement();
    q.lifecycle = {tick:100,replacements:[{name:'Worker',spawn:'One',cost:500,startIn:0,latestStart:5,spawnOnly:false}]};
    q.protections = {queen:'A',tick:100,reign:1,findings:{recovery:{details:{ready:500,spent:0}}}};
    return q;
}

test('a ready Spawn and one shared reserve condition have separate deadlines and consequences',()=>{
    const q = fundedSpawn();
    const before = JSON.stringify(q);
    const r = deliberate(q);
    const [worker,reserve,budget] = r.items;
    assert.equal(worker.feasibility.status,'ready');
    assert.equal(worker.readiness,'needsPreparation');
    assert.equal(worker.deadline,105);
    assert.equal(r.dependencies.length,1);
    assert.equal(r.dependencies[0].deadline,134);
    assert.equal(r.dependencies[0].gap,250);
    assert.equal(r.dependencies[0].status,'unmet');
    assert.deepEqual(worker.requires,[0]);
    for (const other of [reserve,budget]) {
        assert.deepEqual(other.relatedConditions,[0]);
        assert.deepEqual(other.requires,[]);
    }
    assert.equal(JSON.stringify(q),before);
});
