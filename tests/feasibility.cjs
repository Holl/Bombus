const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {assess} = require('queen.feasibility');

const tick=100;
function hive() {
    return {name:'A',reserve:{tick,movable:10000},
        lifecycle:{tick,summary:{activeSpawns:1},replacements:[{name:'Worker',cost:500,spawn:'One',
            startIn:0,latestStart:8,spawnOnly:false}]},
        protections:{tick,queen:'A',reign:2,findings:{
            recovery:{details:{ready:200,spent:0,restart:'funded',starterCost:200,harvestIn:0}},
            sovereignty:{details:{owned:true,downgradeIn:10,upgradeBlocked:0,capable:1}},
            continuity:{details:{repairers:1}},
            security:{details:{rooms:{A:{protectResponse:true,ready:1,refill:150}}}},
            solvency:{details:{net:3,localLimit:500}},
            imperialFidelity:{details:{backingGap:400}}}}};
}
const check=(q,objective,extra={})=>assess(q,{objective,subject:{room:'A',bee:'Worker'},...extra},tick);

test('a named replacement needs ready spawn energy, known travel and a timely start',()=>{
    const q=hive();
    const job=q.lifecycle.replacements[0];
    const energy=q.protections.findings.recovery.details;
    const result=()=>check(q,'preserveEssentialService');
    assert.equal(result().status,'needsPreparation');
    assert.equal(result().details.refill,300);
    job.latestStart=0;
    assert.equal(result().reason,'refillTooLate');
    energy.ready=500;
    assert.equal(result().status,'ready');
    energy.spent=200;
    assert.equal(result().reason,'startAlreadyUsed');
    energy.spent=0;
    job.startIn=1;
    assert.equal(result().reason,'queueMissesDeadline');
    job.latestStart=5;
    assert.equal(result().reason,'waitForSpawnSlot');
    job.spawnOnly=true;
    assert.equal(result().status,'unknown');
    job.blocked='bodyExceedsCapacity';
    assert.equal(result().status,'blocked');
    job.name='Other';
    assert.equal(result().status,'unknown');
    q.lifecycle.tick--;
    assert.equal(result().reason,'missingLifecycle');
});

test('local recovery separates a viable restart, an accepted Starter and a stranded Hive',()=>{
    const q=hive();
    const r=q.protections.findings.recovery;
    const result=()=>check(q,'restoreLocalSupply');
    assert.equal(result().status,'ready');
    r.details.restart='inProgress';
    r.details.starterIn=7;
    assert.equal(result().details.wait,7);
    r.details.restart='needsRefill';
    r.details.ready=50;
    assert.equal(result().details.refill,150);
    r.evidence=[{source:'hive',reasons:['noDemonstratedRefillPath']}];
    assert.equal(result().status,'blocked');
    r.details.starters=1;
    assert.equal(result().reason,'starterAvailable');
});
