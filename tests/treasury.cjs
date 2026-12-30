const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const {summarize} = require('empress.treasury');
global.OK=0;
function queen() {
    return {
        realm:{home:{hostiles:[]},remotes:{}},
        reserve:{tick:42,target:200,eligible:52800,movable:52300,blocked:false,starterGap:0,
            firstDeadlineBelowTargetIn:null,supply:{storage:52800,producing:['src']}},
        forecast:{tick:42,complete:true,hiveWork:{construction:200,repairs:50,towerRefill:50,
            downgradeIn:3000,unknownSites:[]},maintenancePerTick:1,rate:{perTick:3},
            windows:{100:{cost:200},1500:{cost:1000,atRisk:0}}},
        flows:{trends:{1500:{samples:110,perTick:{homeDelivered:2}}}}
    };
}
function report(queens, records, legacy={}) {
    const names=Object.keys(queens);
    for (const q of Object.values(queens)) {
        q.realm.home.storage='vault';
        q.realm.home.storedEnergy=q.reserve?.supply.storage;
    }
    return summarize({tick:42,queens},{empireObject:{queens:names},
        queenObject:Object.fromEntries(names.map(name=>[name,{recovering:false,...legacy}]))},records);
}
test('local needs and the reserve are charged once, without projecting future harvest',()=>{
    const A=queen();
    const t=report({A});
    assert.equal(A.contribution,t.byQueen.A);
    assert.equal(A.contribution.local,1300);
    assert.equal(A.contribution.available,51300);
    assert.equal(A.contribution.contributionFloor,50000);
    assert.equal(t.totals.offer,1500);
    assert.equal(t.totals.confirmedFree,0);
    A.forecast.rate.perTick=100;
    A.reserve.movable=1200;
    assert.equal(report({A}).totals.offer,1200);
    A.reserve.eligible=1100;
    assert.equal(report({A}).totals.offer,0);
    assert.equal(A.contribution.localShortfall,400);
});
test('the imperial floor protects 50k after bills without blocking local investment',()=>{
    const A=queen();
    for (const balance of [49999,50000,50001]) {
        A.reserve.supply.storage=A.reserve.eligible=balance+1300;
        A.reserve.movable=A.reserve.eligible-500;
        const t=report({A});
        assert.equal(t.totals.offer,Math.max(0,balance-50000));
        assert.equal(A.contribution.available,balance-200);
        assert.equal(A.contribution.localShortfall,0);
    }
    A.reserve.target=50001;
    assert.equal(report({A}).totals.offer,0);
    assert.equal(A.contribution.contributionFloor,50001);
});
test('multiple projects, partial spending and releases preserve donor balances',()=>{
    const A=queen(),B=queen();
    const records=Object.freeze({
        aid:Object.freeze({queen:'A',amount:1000,allocated:300,spent:100,released:200}),
        defense:{queen:'A',amount:200,allocated:100}, expansion:{queen:'B',amount:500}
    });
    const t=report({A,B},records);
    assert.deepEqual(t.totals,{committed:1400,allocated:400,unallocated:1000,
        confirmedFree:1000,spent:100,released:200,offer:1600});
    assert.equal(A.contribution.offer,600);
    assert.equal(B.contribution.offer,1000);
    assert.equal(A.contribution.confirmedFree,500);
    assert.deepEqual(report({A,B},records).totals,t.totals);
    records.defense.allocated=200;
    assert.equal(report({A,B},records).totals.offer,1600);
    assert.equal(A.contribution.confirmedFree,400);
});
test('threats and local funding gaps quarantine commitments without releasing them',()=>{
    const A=queen(), B=queen();
    const records={aid:{queen:'A',amount:700},aid2:{queen:'B',amount:300}};
    A.realm.remotes.R={observation:{visible:true,hostiles:['enemy']}};
    const t=report({A,B},records);
    assert.equal(t.totals.offer,1200);
    assert.equal(t.totals.confirmedFree,300);
    assert.equal(t.totals.committed,1000);
    assert.deepEqual(t.review,['A']);
    A.realm.remotes={};
    A.reserve.supply.storage=A.reserve.eligible=51700;
    A.reserve.movable=51200;
    assert.deepEqual(report({A,B},records).review,['A']);
    assert.equal(A.contribution.offer,0);
    assert.equal(A.contribution.available,49500);
    assert.equal(A.contribution.commitmentGap,300);
    assert.equal(A.contribution.confirmedFree,0);
});
test('a suppressed or stale Queen cannot contribute, and lost donors remain visible',()=>{
    const A=queen(),B=queen();
    A.reserve.tick=41;
    delete B.reserve;
    const t=report({A,B},{mission:{queen:'C',amount:100,allocated:75}});
    assert.equal(t.totals.offer,0);
    assert.deepEqual(t.missing,['A','B','C']);
    assert.deepEqual(t.review,['C']);
    assert.equal(t.totals.confirmedFree,0);
    assert.equal(t.totals.allocated,75);
});
test('insufficient evidence, unsafe local conditions and pending expenses suppress offers',()=>{
    for(const change of [
        a=>a.forecast.complete=false, a=>a.forecast.hiveWork.unknownSites.push('site'),
        a=>a.forecast.hiveWork.downgradeIn=80, a=>a.reserve.starterGap=10,
        a=>a.reserve.blocked=true, a=>a.realm.home.hostiles.push('enemy'),
        a=>a.reserve.firstDeadlineBelowTargetIn=200, a=>a.forecast.windows[1500].atRisk=1,
        a=>a.flows.trends=null, a=>a.flows.trends[1500].samples=99,
        a=>a.forecast.rate.perTick=1, a=>a.reserve.supply.producing=[],
        a=>a.flows.trends[1500].perTick.homeDelivered=0
    ]){
        const A=queen();
        change(A);
        assert.equal(report({A}).totals.offer,0,String(change));
        assert.ok(A.contribution.reasons.length);
    }
    assert.equal(report({A:queen()},undefined,{recovering:true}).totals.offer,0);
    assert.equal(report({A:queen()},undefined,{spawnResult:{code:0}}).totals.offer,0);
});
test('expired and invalid pledges fail closed and keep unresolved amounts visible',()=>{
    const A=queen();
    const t=report({A},{aid:{queen:'A',amount:500,allocated:200,expiresAt:42}});
    assert.deepEqual(A.contribution.expired,['aid']);
    assert.equal(t.totals.committed,500);
    assert.equal(t.totals.confirmedFree,0);
    assert.equal(t.totals.offer,0);
    for (const record of [{amount:-1},{amount:1,allocated:2},{amount:100,spent:60,released:60}]){
        const result=report({A},{bad:{queen:'A',...record}});
        assert.equal(result.totals.offer,0);
        assert.deepEqual(result.review,['A']);
    }
    assert.equal(report({A},{bad:{amount:200}}).totals.offer,0);
    assert.equal(report({A},{done:{queen:'A',amount:500,spent:300,released:200,expiresAt:1}}).totals.offer,1500);
});

test('the 100k imperial band includes outstanding pledges and honors larger legacy obligations',()=>{
    const A=queen();
    A.reserve.supply.storage=A.reserve.eligible=A.reserve.movable=400000;
    assert.equal(report({A}).totals.offer,100000);
    assert.equal(report({A},{aid:{queen:'A',amount:80000,allocated:40000}}).totals.offer,20000);
    const totals=report({A},{aid:{queen:'A',amount:110000}}).totals;
    assert.equal(totals.offer,0);
    assert.equal(totals.committed,110000);
});
