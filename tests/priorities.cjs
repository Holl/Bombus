const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {review,ranked} = require('queen.priorities');
const {reconcile} = require('queen.governance');

function census(tick, homes = ['A','B']) {
    Memory.census = {tick,queenObject:Object.fromEntries(homes.map(name => [name,{}])),
        empireObject:{ownedRooms:homes,failedQueens:[]}};
    return reconcile(Memory);
}
function proposal(overrides = {}) {
    return {objective:'preserveProduction',category:'continuity',urgency:'high',
        reasons:['replacementWindowClosing'],resources:['spawn','energy'],
        subject:{room:'R',source:'abc'},deadline:180,...overrides};
}
test.beforeEach(() => {global.Memory = {};});

test('a concern survives reload and escalation without retaining mutable evidence or authorizing work',()=>{
    const {A,B} = census(10);
    const initial = proposal();
    const {id} = review(A,initial,10);
    initial.subject.source = 'other';
    initial.reasons.push('other');
    assert.equal(A.priorities[0].subject.source,'abc');
    assert.equal(A.priorities[0].reasons.length,1);
    global.Memory = JSON.parse(JSON.stringify(Memory));
    const next = census(20).A;
    const p = review(next,proposal({category:'survival',urgency:'critical',deadline:25}),20);
    assert.equal(p.id,id);
    assert.equal(p.established,10);
    assert.equal(p.lastReviewed,20);
    assert.equal(p.deadline,25);
    assert.equal(next.priorities.length,1);
    assert.deepEqual(B.priorities,[]);
    assert.deepEqual(next.orders,[]);
    assert.deepEqual(next.projects,{});
    census(21,['B']);
    const replacement = census(22).A;
    assert.deepEqual(replacement.priorities,[]);
    assert.deepEqual(replacement.previousReign.priorities,[p]);
});

test('different targets coexist and a deferred entry stays deferred on review',()=>{
    const {A} = census(10);
    const first = review(A,proposal(),10);
    first.status = 'deferred';
    review(A,proposal({subject:{room:'R',asset:'abc'}}),10);
    review(A,proposal({subject:{room:'R',bee:'Worker 2'}}),10);
    review(A,proposal(),10);
    assert.equal(A.priorities.length,3);
    assert.equal(ranked(A)[2].status,'deferred');
});

test('invalid proposals and stale observations leave existing priorities intact',()=>{
    const {A} = census(10);
    review(A,proposal(),10);
    const before = JSON.stringify(A);
    for (const invalid of [{subject:{room:'R',source:'a',asset:'b'}},{urgency:'maybe'},
        {category:'other'},{deadline:NaN},{reasons:[{}]},{resources:['gold']}]) {
        assert.throws(()=>review(A,proposal(invalid),10));
    }
    assert.throws(()=>review(A,proposal(),11));
    assert.equal(JSON.stringify(A),before);
});
