const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const {assess} = require('queen.economicHealth');
const {forecast} = require('queen.forecast');
const {summarize} = require('empress.treasury');
const reserves = require('queen.reserves');
Object.assign(global,{OK:0, MOVE:'move', WORK:'work', CARRY:'carry',
    BODYPART_COST:{move:50,work:100,carry:50}});

// Use the actual Economist and treasury so that projections, replacement
// bills and allocations share the same accounting as the running Queen.
const tick = 44;
const job = (cost, latestStart) => ({name:'worker'+latestStart,role:'worker',cost,latestStart});
function queen({stored=5000, ready=500, jobs=[job(1200,500), job(300,900)],
    rates={}, recent={}, samples=1500, records}={}) {
    const perTick = {harvested:10,spent:7,spawnSpent:2,decayEstimate:1,unexplained:0,
        bySource:{src:10},homeDelivered:4,imports:0,exports:0,stockChange:2,homeStockChange:1,...rates};
    const bee = role => ({role,room:'A',physical:{capabilities:{carry:50,fatigueRecovery:2,harvest:2}}});
    const q = {
        name:'A', realm:{home:{name:'A',storage:'store',downgrade:5000,hostiles:[],demand:[]},remotes:{}},
        hive:{sites:[],structures:[],idleSpawns:['S']},
        colony:{miner:bee('harvester'),carrier:bee('collector'),d:bee('drone')},
        logistics:{sinks:{drones:['d']},rooms:{A:{sources:['src']}},
            sources:{src:{haulers:['carrier'],harvesters:['miner'],containers:[]}}},
        inventory:{tick,complete:true,spawn:{available:ready,capacity:1200},
            rooms:{A:{energy:{storage:stored,terminal:1000,container:0}}}},
        flows:{tick,status:'observed',trends:{
            100:{samples:Math.min(samples,100),perTick:{...perTick,...recent}},
            1500:{samples,perTick}}},
        lifecycle:{replacements:jobs,unknownLifetime:[],unassessed:[],
            summary:{activeSpawns:1,energyPerTick:jobs.reduce((sum,j)=>sum+j.cost,0)/1500}}
    };
    q.forecast=forecast(q);
    q.reserve=reserves.assess(q);
    summarize({tick,queens:{A:q}},{empireObject:{queens:['A']},queenObject:{A:{recovering:false}}},records);
    return q;
}

test('a young Realm can run a surplus below the imperial floor without issuing an offer',()=>{
    const q=queen(), before=JSON.stringify(q);
    const r=assess(q,tick);
    assert.equal(r.status,'surplus');
    assert.equal(r.income.net,3);
    assert.equal(r.stores.direction,'rising');
    assert.equal(r.funding.margin,5050);
    assert.deepEqual(r.funding.projected,{100:5450,500:5850,1500:9550});
    assert.equal(q.contribution.offer,0);
    assert.equal(JSON.stringify(q),before);
});

test('a growing inventory of ground energy is visible separately from actual home savings',()=>{
    const r=assess(queen({rates:{stockChange:12,homeStockChange:0}}),tick);
    assert.equal(r.status,'surplus');
    assert.equal(r.stores.direction,'steady');
    assert.equal(r.stores.realm,12);
    assert.deepEqual(r.reasons,['homeStockNotGrowing']);
});

test('one-time spawning is replaced with recurring costs and negative unexplained losses count',()=>{
    const r=assess(queen({rates:{spent:15,spawnSpent:10,unexplained:-3,
        stockChange:-9,homeStockChange:-6}}),tick);
    assert.equal(r.status,'balanced');
    assert.equal(r.income.net,0);
    assert.equal(r.stores.direction,'falling');
    assert.equal(r.funding.projected[1500],r.funding.margin);
    assert.equal(assess(queen({rates:{unexplained:50}}),tick).income.net,3);
});

test('transfers move actual stock without concealing a deficit or erasing a surplus',()=>{
    const helped=assess(queen({stored:500000,rates:{spent:11,imports:10,stockChange:8,homeStockChange:8}}),tick);
    assert.equal(helped.status,'deficit');
    assert.equal(helped.income.net,-1);
    assert.equal(helped.stores.direction,'rising');
    const donor=assess(queen({rates:{exports:10,stockChange:-8,homeStockChange:-8}}),tick);
    assert.equal(donor.status,'surplus');
    assert.equal(donor.stores.direction,'falling');
});

test('a recent reversal is reported without replacing the longer assessment',()=>{
    const r=assess(queen({recent:{harvested:4,homeStockChange:-4}}),tick);
    assert.equal(r.status,'surplus');
    assert.equal(r.income.recentStatus,'deficit');
    assert.equal(r.income.recentNet,-3);
    assert.equal(r.stores.recentHome,-4);
    assert.deepEqual(r.reasons,['recentBalanceChanged']);
});

test('a current recovery gap and a projected gap are distinct from recurring income',()=>{
    const rebuilding=assess(queen({stored:0,ready:300}),tick);
    assert.equal(rebuilding.status,'strained');
    assert.equal(rebuilding.income.status,'surplus');
    assert.deepEqual(rebuilding.reasons,['reserveShortfall']);
    const draining=assess(queen({stored:2000,rates:{spent:12}}),tick);
    assert.equal(draining.status,'strained');
    assert.equal(draining.income.status,'deficit');
    assert.ok(draining.reasons.includes('projectedShortfall'));
    assert.equal(draining.funding.projected[1500],-950);
});

test('an early replacement can breach reserves even when every window ends funded',()=>{
    const q=queen({stored:200,jobs:[job(400,10)]});
    const r=assess(q,tick);
    assert.equal(r.status,'strained');
    assert.equal(r.funding.firstDeadlineGapIn,10);
    assert.ok(Object.values(r.funding.projected).every(margin=>margin>0));
    assert.deepEqual(r.reasons,['replacementGap']);
});

test('only outstanding pledges reduce funding and trigger a fresh check between windows',()=>{
    const opts={stored:500,jobs:[job(400,10)]};
    const records={aid:{queen:'A',amount:500,spent:100,released:100,allocated:200}};
    const normal=assess(queen(opts),tick);
    const pledged=assess(queen({...opts,records}),tick);
    assert.equal(normal.status,'surplus');
    assert.equal(pledged.status,'strained');
    assert.equal(pledged.funding.committed,300);
    assert.equal(pledged.funding.margin,normal.funding.margin-300);
    assert.equal(pledged.funding.firstDeadlineGapIn,10);
    assert.equal(pledged.funding.projected[100],normal.funding.projected[100]-300);
    assert.equal(pledged.income.net,normal.income.net);
});

test('the imperial floor alone cannot make a funded pledge an operating emergency',()=>{
    const q=queen({records:{aid:{queen:'A',amount:200}}});
    assert.equal(q.contribution.review,true);
    assert.equal(assess(q,tick).status,'surplus');
});

test('two Queens can have different economic and operational judgments on the same tick',()=>{
    const A=queen({stored:50000,rates:{spent:11}});
    const B=queen({stored:50000});
    A.independence={tick,status:'independent'};
    B.independence={tick,status:'fragile',reasons:['replacementRisk']};
    summarize({tick,queens:{A,B}},{empireObject:{queens:['A','B']},
        queenObject:{A:{recovering:false},B:{recovering:false}}},
        {project:{queen:'B',amount:250}});
    const a=assess(A,tick), b=assess(B,tick);
    assert.equal(a.status,'deficit');
    assert.equal(b.status,'surplus');
    assert.equal(a.funding.committed,0);
    assert.equal(b.funding.committed,250);
    assert.equal(A.independence.status,'independent');
    assert.equal(B.independence.status,'fragile');
});

test('cold, stale, incomplete and invalid observations cannot establish a healthy balance',()=>{
    assert.equal(assess(queen({samples:100}),tick).status,'surplus');
    assert.equal(assess(queen({samples:99}),tick).status,'unknown');
    assert.equal(assess(queen({records:{bad:{queen:'A',amount:-1}}}),tick).status,'unknown');
    for (const change of [
        q=>q.flows.status='scopeChanged', q=>q.flows.trends=null, q=>q.forecast.complete=false,
        q=>q.forecast.windows[100].projectedBalance=null, q=>q.forecast.recentRate.perTick=NaN,
        q=>q.contribution.tick--, q=>q.reserve.tick--, q=>q.forecast.tick--,
        q=>q.flows.tick--, q=>delete q.contribution
    ]) {
        const q=queen();
        change(q);
        const r=assess(q,tick);
        assert.equal(r.status,'unknown',String(change));
        assert.ok(r.reasons.length);
    }
});
