const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {assess,evaluate} = require('queen.protections');
const {commands} = require('empress.dispatches');
Object.assign(global,{OK:0,MOVE:'move',WORK:'work',CARRY:'carry',CREEP_SPAWN_TIME:3,
    BODYPART_COST:{move:50,work:100,carry:50}});
function hive() {
    const tick = 100;
    return {name:'A',realm:{home:{name:'A',visible:true,lastSeen:tick,controllerOwned:true,
        level:6,downgrade:5000,safeMode:{upgradeBlocked:0},energyNow:500,energyMax:800,
        sources:[{energy:3000}]}},
        lifecycle:{tick,horizon:100,summary:{activeSpawns:1,activeSpawnIds:['s1']},spawnAvailability:[{name:'One',free:0}]},
        composition:{tick,homeServices:{controller:1,starters:0},totals:{unassessed:0}},
        independence:{tick,complete:true,supply:{delivering:['source']},reasons:[]},
        threatSeverity:{tick,rooms:{A:{status:'clear',gaps:[],findings:[]}}},
        reserve:{tick,eligible:4000,target:700,movable:3500},
        priorityCandidates:{tick,queen:'A',items:[]}};
}
const findings = q => assess(q,100).findings;
const reasons = f => f.evidence.flatMap(e=>e.reasons || []);

test('affirmative control, observed delivery and a fully funded restart secure both safeguards',()=>{
    const q = hive();
    const before = JSON.stringify(q);
    const {sovereignty,recovery} = findings(q);
    assert.equal(sovereignty.status,'secure');
    assert.equal(recovery.status,'secure');
    assert.equal(recovery.details.starterCost,200);
    assert.equal(recovery.details.starterIn,9);
    assert.equal(recovery.details.reserveGap,0);
    assert.equal(JSON.stringify(q),before);
});

test('large stranded stores cannot launch a Starter and imported income cannot prove recovery',()=>{
    const q = hive();
    q.realm.home.storedEnergy = 300000;
    q.realm.home.energyNow = 199;
    q.reserve = {tick:100,eligible:199,movable:0,target:700};
    q.independence.supply.delivering = [];
    q.independence.reasons = ['noLocalChain'];
    const f = findings(q);
    assert.equal(f.sovereignty.status,'secure');
    assert.equal(f.recovery.status,'atRisk');
    assert.ok(reasons(f.recovery).includes('noDemonstratedRefillPath'));
    assert.equal(f.recovery.details.starterIn,null);
    q.composition.homeServices.starters = 1;
    assert.equal(findings(q).recovery.status,'strained');
});

test('busy, unavailable and inactive Spawns remain distinct',()=>{
    const q = hive();
    q.lifecycle.spawnAvailability[0].free = 12;
    assert.equal(findings(q).recovery.details.starterIn,21);
    assert.equal(findings(q).recovery.status,'strained');
    q.lifecycle.spawnAvailability[0].free = null;
    assert.equal(findings(q).recovery.status,'unknown');
    q.lifecycle.spawnAvailability = [];
    q.lifecycle.summary.activeSpawns = 0;
    assert.equal(findings(q).recovery.status,'atRisk');
    assert.equal(findings(q).sovereignty.details.owned,true);
});

test('a pending Starter uses its remaining time and a failed intent consumes nothing',()=>{
    const q = hive();
    q.realm.home.energyNow = 0;
    q.lifecycle.spawnAvailability[0] = {name:'One',free:4,starter:true};
    assert.equal(findings(q).recovery.details.starterIn,4);
    q.spawnAttempts = [{code:-6,spawn:'One',role:'worker',cost:500}];
    assert.equal(findings(q).recovery.details.spent,0);
});

test('accepted starts use only their own lane and reduce available energy and reserves once',()=>{
    const q = hive();
    q.reserve.eligible = 725;
    q.lifecycle.summary.activeSpawns = 2;
    q.lifecycle.spawnAvailability.push({name:'Two',free:3});
    q.spawnAttempts = [{code:0,role:'worker',name:'Bee',spawn:'One',parts:5,cost:300}];
    const d = findings(q).recovery.details;
    assert.equal(d.ready,200);
    assert.equal(d.reserveGap,275);
    assert.equal(d.starterIn,12);
});

test('a source waiting for regeneration can delay restart beyond an uncovered downgrade',()=>{
    const q = hive();
    q.realm.home.sources = [{energy:0,regeneration:40}];
    q.realm.home.downgrade = 40;
    q.composition.homeServices.controller = 0;
    const f = findings(q);
    assert.equal(f.sovereignty.status,'atRisk');
    assert.equal(f.recovery.details.earliestHarvestIn,40);
    assert.ok(reasons(f.recovery).includes('starterTooLateForDowngrade'));
    q.realm.home.sources = [];
    assert.ok(reasons(findings(q).recovery).includes('noLocalSource'));
});

test('upgrade lock and current home threats survive incomplete coverage',()=>{
    const q = hive();
    q.realm.home.safeMode.upgradeBlocked = 5000;
    assert.equal(findings(q).sovereignty.status,'atRisk');
    q.realm.home.safeMode.upgradeBlocked = 0;
    q.threatSeverity.rooms.R = {status:'critical',findings:[{reason:'controllerAttacked'}]};
    assert.equal(findings(q).sovereignty.status,'secure');
    q.threatSeverity.rooms.A = {status:'serious',gaps:['support'],findings:[
        {type:'spawn',id:'s1',reason:'projectedLoss',inTicks:4}]};
    const f = findings(q);
    assert.equal(f.sovereignty.details.spawnLossIn,4);
    assert.equal(f.recovery.status,'atRisk');
    q.lifecycle.summary.activeSpawns = 2;
    assert.equal(findings(q).sovereignty.status,'strained');
});

test('missing and stale facts cannot establish secure conditions or clear candidate warnings',()=>{
    const q = hive();
    q.threatSeverity.tick--;
    assert.equal(findings(q).sovereignty.status,'unknown');
    assert.equal(findings(q).recovery.status,'unknown');
    q.threatSeverity.tick++;
    q.reserve.tick--;
    assert.equal(findings(q).recovery.status,'unknown');
    q.realm.home.lastSeen--;
    q.priorityCandidates.items.push({id:'supply',objective:'restoreLocalSupply',
        reasons:['cannotSpawnStarter'],urgency:'critical'});
    assert.equal(findings(q).recovery.status,'atRisk');
    assert.equal(findings(q).sovereignty.details,undefined);
});

test('an owned room without a Spawn remains visible without reviving a stale Queen assessment',()=>{
    global.Game = {time:100};
    global.Memory = {census:{tick:100,empireObject:{spawnlessRooms:['A']}}};
    global.bombus = {census:{tick:100,queens:{}}};
    assert.match(commands.protections('A'),/Controller owned · No Spawn/);
    Game.time++;
    assert.match(commands.protections('A'),/No current/);
});

test('all active Spawns under threat leave no safe fallback, even with inactive structures present',()=>{
    const q = hive();
    q.lifecycle.summary = {activeSpawns:2,activeSpawnIds:['s1','s2']};
    q.lifecycle.spawnAvailability.push({name:'Two',free:15});
    const threat = id => ({id,type:'spawn',reason:'projectedLoss',inTicks:6});
    q.threatSeverity.rooms.A = {status:'serious',gaps:[],
        findings:[threat('s1'),threat('s1'),threat('inactive')]};
    assert.equal(findings(q).sovereignty.status,'strained');
    q.threatSeverity.rooms.A.findings.push(threat('s2'));
    const result = findings(q);
    for (const f of [result.sovereignty,result.recovery]) {
        assert.equal(f.status,'atRisk');
        assert.ok(reasons(f).includes('allOperationalSpawnsThreatened'));
    }
    assert.equal(result.sovereignty.details.spawnLossIn,null);
});

test('an already pending Starter is not replaced by a hypothetical second start',()=>{
    const q = hive();
    q.lifecycle.summary = {activeSpawns:2,activeSpawnIds:['s1','s2']};
    q.lifecycle.spawnAvailability.push({name:'Two',free:12,starter:true});
    assert.equal(findings(q).recovery.details.starterIn,12);
    q.lifecycle.spawnAvailability.pop();
    q.realm.home.energyMax = 150;
    q.realm.home.energyNow = 150;
    assert.equal(findings(q).recovery.details.starterIn,null);
});

function siege() {
    const q = hive();
    q.threatSeverity.rooms.A = {status:'critical',gaps:[],findings:[
        {reason:'projectedLoss',id:'s1',type:'spawn',inTicks:6}]};
    q.contribution = {tick:100,committed:25000,allocated:20000,unallocated:5000,
        expired:[],invalid:[],reasons:[],eligible:80000,reserve:700};
    q.investments = {tick:100,funding:{margin:53200}};
    q.imperialCapacity = {tick:100,status:'review',review:true,offer:0,committed:25000,
        realmBills:1100,floor:50000,floorGap:0,backingGap:0};
    return q;
}
function rescue(changes={},impacts={}) {
    return {kind:'emergency',queen:'A',tick:100,
        impacts:{sovereignty:'preserved',recovery:'preserved',imperialFidelity:'exposed',...impacts},
        emergency:{reason:'lastOperationalSpawnThreatened',withoutResponse:'lost',
            saferAlternative:false,effectiveIn:5,pledgedEnergy:6000,...changes}};
}

test('a last Spawn rescue can expose pledges for this tick while leaving every obligation intact',()=>{
    const q = siege();
    const report = assess(q,100);
    const option = rescue();
    const before = JSON.stringify({q,report,option});
    const result = evaluate(report,option,100);
    assert.equal(result.status,'allowed');
    assert.deepEqual(result.affected,['imperialFidelity']);
    assert.equal(result.exception.dueIn,6);
    assert.equal(result.exception.pledgedEnergy,6000);
    assert.equal(result.exception.minimumAllocatedExposure,1000);
    assert.equal(result.exception.reviewPledges,true);
    assert.equal(JSON.stringify({q,report,option}),before);
    assert.equal(evaluate(report,option,101).status,'unknown');
    assert.equal(evaluate(report,{...option,queen:'B'},100).status,'unknown');
    q.protections = report;
    global.Game = {time:100};
    global.Memory = {};
    global.bombus = {census:{tick:100,queens:{A:q}}};
    assert.match(commands.protections('A'),/Emergency review · last operational spawn threatened.*Deadline in 6 ticks/);
    assert.deepEqual(Memory,{});
    q.threatSeverity.rooms.A.findings = [];
    assert.equal(evaluate(assess(q,100),option,100).status,'conditional');
});

test('emergency requires necessity, a timely response, viable survival and quantified exposure',()=>{
    const report = assess(siege(),100);
    const check = (changes,impacts) => evaluate(report,rescue(changes,impacts),100);
    assert.equal(check({effectiveIn:6}).status,'allowed');
    assert.equal(check({effectiveIn:7,lossIn:20}).status,'blocked');
    assert.equal(check({lossIn:4}).status,'blocked');
    assert.equal(check({saferAlternative:true}).reason,'saferResponseAvailable');
    assert.equal(check({saferAlternative:undefined}).status,'unknown');
    assert.equal(check({withoutResponse:'exposed'}).status,'unknown');
    assert.equal(check({reason:'controllerAttacked'}).status,'conditional');
    for (const amount of [0,-1,undefined,3.5,25001]) {
        assert.equal(check({pledgedEnergy:amount}).status,'unknown');
    }
    assert.equal(check({},{imperialFidelity:'preserved',security:'exposed'}).status,'unknown');
    assert.equal(check({},{imperialFidelity:'lost'}).status,'conditional');
    assert.equal(check({},{continuity:'lost'}).status,'conditional');
    assert.equal(check({},{sovereignty:'lost'}).status,'blocked');
    assert.equal(check({},{recovery:'lost'}).status,'blocked');
    assert.equal(check({},{recovery:'exposed'}).status,'unknown');
    const q = siege();
    q.contribution.tick--;
    assert.equal(evaluate(assess(q,100),rescue(),100).status,'unknown');
});

test('urgency, war, remote losses and ordinary downgrades cannot open a survival exception',()=>{
    const q = hive();
    q.season = 'winter';
    q.imperialOrder = {type:'war'};
    q.priorityCandidates.items.push({id:'supply',objective:'restoreLocalSupply',urgency:'critical',reasons:['urgent']});
    q.threatSeverity.rooms.R = siege().threatSeverity.rooms.A;
    q.realm.home.downgrade = 12;
    q.composition.homeServices.controller = 0;
    assert.deepEqual(assess(q,100).emergencies,[]);
    q.realm.home.level = 1;
    const report = assess(q,100);
    const save = rescue({reason:'downgradeUncovered',pledgedEnergy:0},
        {imperialFidelity:'preserved',continuity:'exposed'});
    assert.equal(evaluate(report,save,100).status,'allowed');
    q.realm.home.lastSeen--;
    assert.deepEqual(assess(q,100).emergencies,[]);
});

test('a failed refill path requires an explicit loss forecast before exposing a safeguard',()=>{
    const q = hive();
    q.realm.home.energyNow = 0;
    q.reserve.movable = 0;
    q.independence.supply.delivering = [];
    q.independence.reasons = ['noLocalChain'];
    const report = assess(q,100);
    const save = rescue({reason:'noDemonstratedRefillPath',pledgedEnergy:0},
        {imperialFidelity:'preserved',solvency:'exposed'});
    assert.equal(evaluate(report,save,100).reason,'lossTimingUnproven');
    save.emergency.lossIn = 10;
    assert.equal(evaluate(report,save,100).status,'allowed');
});
