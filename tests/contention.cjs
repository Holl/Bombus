const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {assess} = require('queen.contention');
const {analyze} = require('queen.relationships');

function item(objective,resource,bee) {
    return {objective,id:objective+'/'+(bee || 'A'),resources:[resource],
        reasons:[],subject:{room:'A',bee}};
}
function queen(items) {
    const review = {tick:50,queen:'A',items,complete:true};
    review.relationships = analyze(review);
    return {name:'A',priorityCandidates:review,realm:{},security:{}};
}
function funding() {
    const project = item('improveDefense','energy');
    project.category = 'development';
    project.reasons.push('towerOpportunity');
    const q = queen([project,item('preserveEssentialService','energy','Worker'),
        item('secureImperialPledges','energy')]);
    q.investments = {tick:50,funding:{eligible:5000,protectedReserve:2000,homeObligations:900,
        committed:1000,remoteWork:50,remoteRepairs:25,rampartSurvival:25,margin:1000}};
    q.developmentPotential = {tick:50,status:'ready',best:{room:'A',type:'tower',energy:600}};
    q.imperialCapacity = {tick:50,backingGap:0};
    q.economicHealth = {tick:50,funding:{firstDeadlineGapIn:null,projected:{100:700,500:800,1500:900}}};
    q.resilience = {tick:50,baseline:{firstGapIn:null}};
    q.inventory = {tick:50,spawn:{available:200}};
    q.forecast = {tick:50,deadlines:[{name:'Worker',dueIn:10,cost:500}]};
    return q;
}
const first = q => assess(q,50).answers[0];

test('energy reuses net headroom, deducts only the new project and checks time horizons',()=>{
    const q = funding();
    const before = JSON.stringify(q);
    const a = first(q);
    assert.equal(a.status,'covered');
    assert.equal(a.after,400);
    assert.equal(a.balance,400);
    assert.equal(JSON.stringify(q),before);
    q.economicHealth.funding.projected[500] = 599;
    assert.equal(first(q).belowTargetAt,500);
    assert.equal(first(q).status,'atRisk');
    q.developmentPotential.best.energy = 1100;
    assert.equal(first(q).status,'shortfall');
    assert.equal(first(q).balance,-100);
});

test('energy due now requires actual Spawn energy even with healthy storage',()=>{
    const q = funding();
    q.forecast.deadlines[0].dueIn = 0;
    assert.equal(first(q).refill,300);
    assert.equal(first(q).reason,'spawnRefillNeededNow');
    q.inventory.spawn.available = 500;
    assert.equal(first(q).status,'covered');
    q.imperialCapacity.backingGap = 10;
    assert.equal(first(q).reason,'pledgeBackingGap');
});

test('unpriced alternatives and stale data cannot authorize a positive capacity finding',()=>{
    const q = funding();
    q.developmentPotential.tick--;
    assert.equal(first(q).status,'unknown');
    q.resilience.baseline.firstGapIn = 0;
    assert.equal(first(q).reason,'scheduledCostsUnfunded');
    q.resilience.tick--;
    assert.equal(first(q).status,'unknown');
    assert.equal(assess(q,51),null);
    q.priorityCandidates.queen = 'B';
    assert.equal(assess(q,50),null);
});

test('Spawn comparison preserves the existing queue, travel uncertainty and earlier deadlines',()=>{
    const q = queen(['a','b'].map(bee=>item('preserveEssentialService','spawn',bee)));
    const a = {name:'a',startIn:0,latestStart:0,slack:0,spawn:'one'};
    const b = {name:'b',startIn:10,latestStart:9,slack:-1,spawn:'one'};
    q.lifecycle = {tick:50,unknownLifetime:[],unassessed:[],replacements:[a,b]};
    assert.equal(first(q).reason,'queueMissesDeadline');
    Object.assign(b,{startIn:1,spawn:'two',slack:8});
    assert.equal(first(q).status,'covered');
    b.spawnOnly = true;
    assert.equal(first(q).status,'unknown');
    b.blocked = 'bodyExceedsCapacity';
    assert.equal(first(q).reason,'bodyExceedsCapacity');
});

test('one Starter cannot simultaneously harvest and tend the controller',()=>{
    const supply = item('restoreLocalSupply','workforce');
    supply.reasons.push('noLocalChain');
    const q = queen([supply,item('protectController','workforce')]);
    const homeServices = {starters:1,controller:1,sharedStarters:1,repair:0};
    q.composition = {tick:50,totals:{unassessed:0},homeServices};
    assert.equal(first(q).reason,'sameStarterNeededTwice');
    homeServices.controller++;
    assert.equal(first(q).status,'covered');
    homeServices.controller = 0;
    assert.deepEqual(first(q).missing,['controller']);
    q.composition.tick--;
    assert.equal(first(q).status,'unknown');
});
