const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../queen.threatSeverity');

const tick = 52;
const presence = () => ({status:'present',contacts:[{id:'red'}],tactics:[]});
const exposure = () => ({structures:{},unassessed:[],unlocated:[]});
const forecast = () => ({structures:{},bees:{}});
const loss = (type,overrides={}) => ({type,scenarios:[{status:'projected',owner:'red',attackers:['x'],
    unassisted:{lostIn:5,breachIn:null},supported:{lostIn:9,breachIn:null},
    lossRace:{result:'assetFirst'},...overrides}]});
function queen() {
    return {name:'A',hive:{spawns:['Ada']},colony:{},security:{tick,hive:presence(),remotes:{},
        exposure:{tick,hive:exposure(),remotes:{}},survival:{tick,horizon:25,hive:forecast(),remotes:{}}},
        resilience:{tick,baseline:{firstGapIn:null},home:{},remotes:{}},logistics:{tick,sources:{}}};
}
const read = q => assess(q,tick);

test('only Spawn loss is critical even during economic warm-up, a second Spawn changes the stakes',()=>{
    const q=queen();
    delete q.resilience;
    q.security.survival.hive.structures.s=loss('spawn');
    const before=JSON.stringify(q);
    const r=read(q);
    assert.equal(r.status,'critical');
    assert.equal(r.rooms.A.findings.at(-1).supportedIn,9);
    assert.equal(JSON.stringify(q),before);
    q.hive.spawns.push('B');
    assert.equal(read(q).status,'serious');
});

test('independent alternatives can avert a loss but simultaneous elimination cannot',()=>{
    const q=queen();
    const assets=q.security.survival.hive.structures;
    assets.s=loss('spawn',{lossRace:{result:'attackerFirst'}});
    assets.t=loss('tower',{supported:{lostIn:null}});
    assert.equal(read(q).status,'serious');
    assets.s=loss('spawn',{lossRace:{result:'sameTick'}});
    assert.equal(read(q).status,'critical');
    assets.s=loss('spawn',{supported:{lostIn:null}});
    assert.equal(read(q).status,'serious');
    assets.s=loss('spawn',{supported:null});
    assert.equal(read(q).complete,false);
    assert.equal(read(q).status,'serious');
});

test('a breach is separate from a loss and a deferred scenario cannot hide it',()=>{
    const q=queen();
    q.security.survival.hive.structures.s=loss('spawn',{unassisted:{lostIn:null,breachIn:4},
        supported:{lostIn:null,breachIn:8}});
    q.security.survival.hive.structures.t=loss('tower',{status:'deferred'});
    const r=read(q);
    assert.equal(r.status,'serious');
    assert.equal(r.complete,false);
    assert.ok(r.reasons.includes('projectedBreach'));
    assert.ok(!r.reasons.includes('projectedLoss'));
});

test('stale reports never substitute for current evidence',()=>{
    const q=queen();
    q.security.survival.hive.structures.s=loss('spawn');
    q.security.survival.tick--;
    assert.equal(read(q).status,'watch');
    assert.equal(read(q).complete,false);
    q.security.exposure.hive.structures.s={exposed:true,type:'spawn'};
    assert.equal(read(q).status,'serious');
    q.security.tick--;
    assert.equal(read(q).status,'unknown');
});

test('drain evidence persists between visits, worsens under economic strain and never spends twice',()=>{
    const q=queen();
    q.security.hive={status:'clear',contacts:[],tactics:[{type:'possibleTowerDrain',energy:80,confidence:'moderate'}]};
    q.economicHealth={tick,status:'surplus'};
    assert.equal(read(q).status,'watch');
    q.economicHealth.status='deficit';
    const r=read(q);
    assert.equal(r.status,'serious');
    assert.equal(r.rooms.A.findings[0].energy,80);
    q.economicHealth.tick--;
    assert.equal(read(q).status,'watch');
    assert.equal(read(q).complete,false);
    q.security.hive.tactics=[{type:'diversion',target:'miner'}];
    assert.equal(read(q).status,'serious');
});

test('a controller attack remains visible when the attacker has left',()=>{
    const q=queen();
    q.security.hive={status:'clear',contacts:[],previousTick:{tick:51,status:'observed',attacks:[{type:'controller'}]}};
    assert.equal(read(q).status,'serious');
    q.security.hive.previousTick.tick--;
    assert.equal(read(q).status,'clear');
    q.security.hive=presence();
    q.security.exposure.hive.controller={exposed:true};
    assert.equal(read(q).status,'serious');
});

test('unseen remotes prevent all-clear and preserve stronger findings elsewhere',()=>{
    const q=queen();
    q.security.remotes.R={status:'unknown'};
    assert.equal(read(q).status,'watch');
    q.security.hive={status:'clear',contacts:[]};
    assert.equal(read(q).status,'unknown');
    q.security.hive=presence();
    q.security.survival.hive.structures.s=loss('spawn');
    assert.equal(read(q).status,'critical');
    assert.equal(read(q).complete,false);
});

test('one endangered remote miner cannot establish a room-wide outage',()=>{
    const q=queen();
    q.security.remotes.R=presence();
    q.security.exposure.remotes.R={exposure:exposure()};
    const remote=forecast();
    q.security.survival.remotes.R={forecast:remote};
    q.colony.m={remoteRoom:'R'};
    remote.bees.m=loss('remoteHarvester');
    q.resilience.remotes.R={status:'exposed'};
    const r=read(q);
    assert.equal(r.status,'serious');
    assert.equal(r.rooms.R.findings.at(-1).impact.contextOnly,true);
});

test('a sole local miner escalates only if losing its route brings the shortfall forward',()=>{
    const q=queen();
    q.security.survival.hive.bees.m=loss('harvester');
    q.colony.m={source:'a'};
    q.logistics.sources.a={harvesters:['m']};
    q.resilience.home.a={status:'exposed',firstGapIn:55};
    assert.equal(read(q).status,'critical');
    q.resilience.baseline.firstGapIn=50;
    assert.equal(read(q).status,'serious');
    q.resilience.baseline.firstGapIn=70;
    assert.equal(read(q).status,'critical');
    q.logistics.sources.a.harvesters.push('n');
    assert.equal(read(q).status,'serious');
});

test('distribution failure requires an active Drone and current resilience evidence',()=>{
    const q=queen();
    q.security.survival.hive.bees.d=loss('drone');
    q.colony.d={physical:{capabilities:{carry:50,fatigueRecovery:2}}};
    q.resilience.drone={status:'exposed',remainingDrones:0,firstGapIn:45};
    assert.equal(read(q).status,'critical');
    q.resilience.tick--;
    assert.equal(read(q).status,'serious');
    assert.equal(read(q).complete,false);
    q.resilience.tick++;
    q.colony.d.physical.capabilities.carry=0;
    assert.equal(read(q).status,'serious');
});
