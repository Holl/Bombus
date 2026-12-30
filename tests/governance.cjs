const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {reconcile} = require('queen.governance');

function census(memory,tick,active,spawnless=[],failed=[]) {
    memory.census = {tick,queenObject:Object.fromEntries(active.map(name=>[name,{}])),
        empireObject:{ownedRooms:[...active,...spawnless,...failed], failedQueens:failed}};
}
const reload = memory => JSON.parse(JSON.stringify(memory));

test('one independent record per Queen, with no embedded Census or imperial ledger',()=>{
    const m={bombusCommitments:{aid:{queen:'A',amount:300}}};
    census(m,100,['A','B'],['C']);
    const old=m.census.queenObject.A;
    old.season={tick:95,current:'fall',since:10,established:true};
    old.imperialOrder={type:'capture'};
    old.bees={worker:['x']};
    old.remoteRooms={R:{}};
    old.spawns=['alpha','beta'];
    const active=reconcile(m);
    assert.equal(m.bombusGovernance.version,1);
    assert.deepEqual(Object.keys(m.bombusGovernance.queens),['A','B']);
    assert.deepEqual(active.A,{home:'A',reign:1,createdAt:100,status:'active',statusSince:100,
        lastSeen:100,season:old.season,priorities:[],policies:{},orders:[],projects:{},decisions:[]});
    active.A.priorities.push('maintenance');
    active.A.projects.diamond={status:'active'};
    assert.deepEqual(active.B.priorities,[]);
    assert.deepEqual(active.B.projects,{});
    assert.equal(active.B.season,null);
    assert.equal(m.bombusCommitments.aid.amount,300);
    assert.equal(reconcile(m).A,active.A);
});

test('serialized records survive replacement of the entire Census and preserve pending transitions',()=>{
    let m={};
    census(m,1,['A']);
    const a=reconcile(m).A;
    a.season={current:'fall',tick:1,since:1,proposed:'summer',proposedSince:1};
    a.policies.construction='normal';
    a.priorities.push('protectSupply');
    a.decisions.push({tick:1,subject:'road'});
    a.orders.push('build');
    a.projects.road={status:'active'};
    const expected=reload(a);
    for (let tick=2;tick<=100;tick++) {
        m=reload(m);
        census(m,tick,['A']);
        const current=reconcile(m).A;
        assert.deepEqual(current,{...expected,lastSeen:tick});
        assert.deepEqual(m.census.queenObject.A.season,a.season);
    }
});

test('failed observations and owned rooms without a Spawn retain the same reign',()=>{
    let m={};
    census(m,1,['A','B']);
    const a=reconcile(m).A;
    a.projects.storage={status:'active'};
    a.season={current:'spring',tick:1,since:1,proposed:'fall',proposedSince:1};
    census(m,2,['B'],[],['A']);
    assert.equal(reconcile(m).A,undefined);
    assert.equal(a.status,'deferred');
    assert.equal(a.lastSeen,1);
    census(m,3,['B'],['A']);
    reconcile(m);
    assert.equal(a.status,'spawnless');
    m=reload(m);
    census(m,4,['B'],['A']);
    reconcile(m);
    assert.equal(m.bombusGovernance.queens.A.statusSince,3);
    census(m,5,['A','B']);
    const active=reconcile(m);
    assert.equal(active.A.createdAt,1);
    assert.equal(active.A.reign,1);
    assert.equal(active.A.statusSince,5);
    assert.equal(active.A.projects.storage.status,'active');
    assert.equal(active.A.season.current,'spring');
    assert.equal(active.A.season.proposedSince,null);
    assert.equal(active.A.season.reason,'observationGap');
    assert.equal(active.B.statusSince,1);
});

test('reclaiming a lost room starts a fresh reign and archives only its immediate predecessor',()=>{
    const m={};
    for (let reign=1;reign<=3;reign++) {
        census(m,reign*3,['A']);
        const q=reconcile(m).A;
        assert.equal(q.reign,reign);
        assert.deepEqual(q.orders,[]);
        assert.equal(q.season,null);
        if (reign>1) {
            assert.deepEqual(q.previousReign.orders,[reign-1]);
            assert.equal(q.previousReign.previousReign,undefined);
        }
        q.orders.push(reign);
        q.season={current:'summer'};
        census(m,reign*3+1,[]);
        assert.deepEqual(Object.keys(reconcile(m)),[]);
        assert.equal(q.status,'absent');
        census(m,reign*3+2,[],['A']);
        reconcile(m);
        assert.equal(q.status,'absent');
    }
});

test('missing collections are repaired, and unknown registry versions are preserved',()=>{
    const m={};
    census(m,1,['A']);
    const a=reconcile(m).A;
    delete a.decisions;
    a.projects.storage={status:'active'};
    census(m,2,['A']);
    reconcile(m);
    assert.deepEqual(a.decisions,[]);
    assert.equal(a.projects.storage.status,'active');
    m.bombusGovernance.version=2;
    const before=reload(m);
    assert.throws(()=>reconcile(m),/Unsupported/);
    assert.deepEqual(m,before);
});
