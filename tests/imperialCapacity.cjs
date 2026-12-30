const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const treasury = require('empress.treasury');
const investments = require('queen.investments');
const {assess} = require('queen.imperialCapacity');
global.OK=0;
const tick=42;
const capacity=q=>assess(q,tick);
function queen(eligible=65000) {
    return {realm:{home:{name:'A',hostiles:[],storage:'vault',storedEnergy:eligible},remotes:{},
        availability:{tick,hive:{capacity:null,sources:{}},remotes:{}},
        construction:{tick,complete:true,hive:{remaining:1000},summary:{remaining:1000}},
        maintenance:{tick,complete:true,hive:{repairEnergy:500},summary:{repairEnergy:500,rampartSurvivalEnergy:0}}},
        composition:{byLocation:{}},logistics:{},lifecycle:{tick,spawnAvailability:[{name:'S',free:0}]},
        reserve:{tick,target:200,eligible,movable:eligible-500,starterGap:0,blocked:false,
            firstDeadlineBelowTargetIn:null,supply:{storage:eligible,producing:['s']}},
        forecast:{tick,complete:true,hiveWork:{construction:1000,repairs:500,towerRefill:500,
            unknownSites:[],downgradeIn:3000},windows:{1500:{cost:3000,atRisk:0}},
            rate:{perTick:8},maintenancePerTick:3},
        flows:{trends:{1500:{samples:400,perTick:{homeDelivered:8}}}},
        economicHealth:{tick,status:'surplus'},independence:{tick,status:'independent'},
        threatSeverity:{tick,status:'clear',complete:true},
        resilience:{tick,status:'buffered',baseline:{minimum:eligible-5000},
            home:{s:{minimum:eligible-6000}},remotes:{},drone:null,
            spawns:{S:{status:'buffered',missed:null}}}};
}
function census(queens,ledger,legacy={}) {
    const names=Object.keys(queens);
    const c={queens,tick};
    c.treasury=treasury.summarize(c,{empireObject:{queens:names},
        queenObject:Object.fromEntries(names.map(name=>[name,{recovering:false,...legacy}]))},ledger);
    for (const q of Object.values(queens)) {
        q.investments=investments.assess(q);
        q.imperialCapacity=capacity(q);
    }
    return c;
}
const read=(q,records,legacy)=>census({A:q},records,legacy).queens.A.imperialCapacity;

test('the 50k floor includes recovery and the best optional project remains an alternative',()=>{
    const q=queen();
    q.developmentPotential={tick,best:{room:'A',type:'extension',energy:3000}};
    const ledger=Object.freeze({colony:Object.freeze({queen:'A',amount:4000,allocated:1500})});
    const r=read(q,ledger);
    assert.equal(r.status,'available');
    assert.equal(r.realmBills,5000);
    assert.equal(r.offer,6000);
    assert.equal(r.confirmedFree,2500);
    assert.equal(r.alternative.offerAfterCost,3000);
    const before=JSON.stringify(q);
    assert.deepEqual(capacity(q),r);
    assert.equal(JSON.stringify(q),before);
    q.developmentPotential.tick--;
    assert.equal(capacity(q).alternative,undefined);
    q.reserve.target=55000;
    assert.equal(read(q,ledger).offer,1000);
});

test('only essential remote repairs and rampart survival outrank imperial funding',()=>{
    const q=queen();
    q.realm.construction.summary.remaining+=1500;
    q.realm.maintenance.summary.repairEnergy+=800;
    q.realm.maintenance.byId={box:{room:'R',essential:true,priority:'urgent',repairEnergy:800}};
    q.realm.maintenance.summary.rampartSurvivalEnergy=200;
    const r=read(q,{aid:{queen:'A',amount:4000}});
    assert.equal(r.limits.treasury,6000);
    assert.equal(r.offer,5000);
    assert.equal(r.realmBills,6000);
    q.forecast.rate.perTick=1000;
    assert.equal(read(q,{aid:{queen:'A',amount:4000}}).offer,5000);
    q.reserve.movable=2750;
    assert.equal(read(q).offer,1750);
});

test('a single interruption limits the offer without combining independent losses',()=>{
    const q=queen();
    q.resilience.home.s.minimum=2200;
    q.resilience.remotes.R={minimum:1400};
    q.resilience.drone={minimum:950.7};
    const r=read(q,{aid:{queen:'A',amount:500}});
    assert.equal(r.offer,750);
    assert.equal(r.confirmedFree,500);
    q.resilience.drone.minimum=199;
    assert.equal(capacity(q).status,'review');
    assert.equal(capacity(q).confirmedFree,0);
    assert.equal(capacity(q).offer,0);
});

test('available Spawn time is independent of the floor and never reserves a start',()=>{
    const q=queen(54999);
    const low=read(q);
    assert.equal(low.status,'noSurplus');
    assert.equal(low.localShortfall,0);
    assert.equal(low.floorGap,1);
    assert.equal(low.spareSpawn,true);
    assert.equal(read(queen(55000)).offer,0);
    assert.equal(read(queen(55001)).offer,1);
    q.lifecycle.spawnAvailability[0].free=1;
    assert.equal(capacity(q).spareSpawn,false);
    q.lifecycle.spawnAvailability[0].free=0;
    q.resilience.spawns.S={status:'exposed',missed:'miner'};
    assert.equal(capacity(q).spareSpawn,false);
    q.resilience.spawns.S={status:'buffered',missed:null};
    assert.equal(read(q,undefined,{spawnResult:{code:0}}).spareSpawn,false);
});

test('local need covers bills and recovery before pledges and is distinct from the offer floor',()=>{
    const q=queen(6000);
    q.realm.maintenance.summary.repairEnergy+=1300;
    q.realm.maintenance.byId={box:{room:'R',reason:'imminentDecay',repairEnergy:1300}};
    const c=census({A:q},{mission:{queen:'A',amount:800}});
    const r=treasury.summarizeCapacity(c);
    assert.equal(r.byQueen.A.localShortfall,500);
    assert.equal(q.imperialCapacity.backingGap,800);
    assert.equal(r.totals.offer,0);
    assert.equal(r.totals.confirmedFree,0);
    assert.deepEqual(r.spareSpawns,[]);
});

test('current threats, operational weakness and economic trouble override a positive treasury',()=>{
    for(const change of [q=>q.threatSeverity.status='serious',q=>q.independence.status='fragile',
        q=>q.resilience.status='exposed',q=>q.economicHealth.status='strained']) {
        const q=queen();
        change(q);
        const r=read(q);
        assert.equal(q.contribution.offer,10000);
        assert.equal(r.status,'withheld');
        assert.equal(r.offer,0);
        assert.equal(r.spareSpawn,false);
    }
});

test('a newly uncovered pledge remains on the ledger and goes to review',()=>{
    const q=queen();
    q.reserve.supply.storage-=3000;
    const c=census({A:q},{aid:{queen:'A',amount:8000,allocated:2000}});
    const r=q.imperialCapacity;
    assert.equal(r.status,'review');
    assert.equal(r.backingGap,1000);
    assert.equal(r.confirmedFree,0);
    assert.equal(r.committed,8000);
    const summary=treasury.summarizeCapacity(c);
    assert.deepEqual(summary.review,['A']);
    assert.equal(summary.totals.allocated,2000);
    assert.equal(summary.totals.unallocated,6000);
    assert.equal(summary.totals.confirmedFree,0);
});

test('the Empress can distinguish new offers, free pledges, spent energy and lost donors',()=>{
    const c=census({A:queen(),B:queen(60000)},{
        aid:{queen:'A',amount:5000,spent:500,released:500,allocated:1500},
        war:{queen:'A',amount:1000,allocated:500},capture:{queen:'B',amount:2000},
        lost:{queen:'C',amount:1500,allocated:1000}});
    const r=treasury.summarizeCapacity(c);
    assert.deepEqual(r.totals,{offer:8000,confirmedFree:5000,committed:8500,allocated:3000,unallocated:5500});
    assert.deepEqual(r.missing,['C']);
    assert.deepEqual(r.review,['C']);
    assert.deepEqual(r.spareSpawns,['A','B']);
    c.queens.A.imperialCapacity.tick--;
    const next=treasury.summarizeCapacity(c);
    assert.deepEqual(next.review,['A','C']);
    assert.equal(next.totals.offer,3000);
    assert.equal(next.totals.confirmedFree,2000);
    assert.deepEqual(next.spareSpawns,['B']);
});

test('missing observations, stale evidence and invalid records cannot support an offer',()=>{
    for(const change of [q=>q.investments.tick--,q=>q.reserve.tick--,q=>q.resilience.tick--,
        q=>q.economicHealth.status='unknown',q=>q.threatSeverity.complete=false,
        q=>q.investments.funding.margin=null,q=>q.resilience.home.s.minimum=null,q=>delete q.independence]) {
        const q=queen();
        read(q);
        change(q);
        assert.equal(capacity(q).status,'unknown',String(change));
        assert.equal(capacity(q).offer,0);
    }
    const q=queen();
    assert.equal(read(q,{bad:{queen:'A',amount:-1}}).status,'unknown');
    assert.equal(read(q,{old:{queen:'A',amount:100,expiresAt:tick}}).status,'review');
});

const protections = require('queen.protections');
const {commands} = require('empress.dispatches');
function review(q,ledger,legacy) {
    q.name = 'A';
    q.priorityCandidates = {tick,queen:'A',items:[]};
    q.economicHealth.income = {net:5};
    q.economicHealth.funding = {projected:{100:80000,500:85000,1500:90000},firstDeadlineGapIn:null};
    q.resilience.baseline.firstGapIn = null;
    read(q,ledger,legacy);
    return protections.assess(q,tick).findings;
}

test('Queen counts each bill and pledge once and separates a local ceiling from an imperial offer',()=>{
    const q=queen();
    q.realm.construction.summary.remaining+=1500;
    q.realm.maintenance.summary.repairEnergy+=800;
    q.realm.maintenance.summary.rampartSurvivalEnergy=200;
    const ledger=Object.freeze({colony:Object.freeze({queen:'A',amount:6000,allocated:1500,spent:1200,released:800})});
    const f=review(q,ledger);
    assert.equal(f.solvency.status,'secure');
    assert.equal(f.solvency.details.realmBills,5200);
    assert.equal(f.solvency.details.margin,55600);
    assert.equal(f.solvency.details.localLimit,5800);
    assert.equal(f.imperialFidelity.status,'secure');
    assert.deepEqual(f.imperialFidelity.details,{committed:4000,allocated:1500,unallocated:2500,
        backingGap:0,offer:5800,expired:[]});
    assert.equal(f.discretionaryReserve.details.remaining,55800);
    global.Game={time:tick};
    global.Memory={};
    global.bombus={census:{tick,queens:{A:q}}};
    const before=JSON.stringify(q);
    const report=protections.assess(q,tick);
    assert.equal(JSON.stringify(q),before);
    q.protections=report;
    assert.match(commands.protections('A'),/Local spending ceiling 5800[\s\S]*Outstanding 4000[\s\S]*Contribution floor 50000/);
    assert.deepEqual(Memory,{});
});

test('a young Queen can afford local work below the floor even when an optional project is too expensive',()=>{
    const q=queen(30000);
    q.contention={tick,queen:'A',answers:[{resource:'energy',status:'shortfall',extra:30000,
        reason:'protectedStockShortfall',objectives:['develop']}]};
    const f=review(q);
    assert.equal(f.solvency.status,'secure');
    assert.equal(f.solvency.details.localLimit,24800);
    assert.equal(f.discretionaryReserve.status,'strained');
    assert.equal(f.discretionaryReserve.details.gap,25000);
    assert.equal(f.imperialFidelity.details.offer,0);
    assert.equal(f.imperialFidelity.status,'secure');
    q.reserve.target=55000;
    assert.equal(review(q).discretionaryReserve.details.floor,55000);
});

test('expired sums remain protected and a backing gap is distinct from unpaid bills',()=>{
    const ledger={aid:{queen:'A',amount:4000,expiresAt:tick}};
    const f=review(queen(),ledger);
    assert.equal(f.imperialFidelity.status,'strained');
    assert.deepEqual(f.imperialFidelity.details.expired,['aid']);
    assert.equal(f.imperialFidelity.details.offer,0);
    assert.equal(f.solvency.details.localLimit,6000);
    const low=review(queen(58000),ledger);
    assert.equal(low.imperialFidelity.status,'atRisk');
    assert.equal(low.imperialFidelity.details.backingGap,1000);
    assert.equal(low.solvency.status,'secure');
    assert.equal(low.solvency.details.localLimit,0);
    assert.equal(review(queen(9100),ledger).solvency.status,'atRisk');
    assert.equal(review(queen(4900)).solvency.details.margin,-300);
});

test('timed risks constrain spending even with substantial current stock',()=>{
    const q=queen();
    review(q);
    const findings=()=>protections.assess(q,tick).findings.solvency;
    q.economicHealth.funding.projected[500]=301.8;
    assert.equal(findings().details.localLimit,301);
    q.economicHealth.funding.firstDeadlineGapIn=37;
    assert.equal(findings().status,'strained');
    assert.equal(findings().details.localLimit,0);
    q.resilience.baseline.firstGapIn=0;
    assert.equal(findings().status,'atRisk');
    assert.equal(findings().details.firstGapIn,0);
    q.resilience.tick--;
    q.economicHealth.tick--;
    assert.equal(findings().status,'unknown');
    assert.equal(findings().details.localLimit,null);
});

test('invalid, stale and pending financial evidence cannot establish discretionary funds',()=>{
    const q=queen();
    const ledger={aid:{queen:'A',amount:4000}};
    const invalid=review(q,{...ledger,bad:{queen:'A',amount:-1}});
    assert.equal(invalid.imperialFidelity.status,'unknown');
    assert.equal(invalid.imperialFidelity.details.committed,4000);
    assert.equal(invalid.solvency.status,'unknown');
    const pending=review(q,ledger,{spawnResult:{code:OK}});
    assert.equal(pending.imperialFidelity.details.offer,null);
    assert.equal(pending.solvency.status,'unknown');
    review(q,ledger);
    q.imperialCapacity.tick--;
    assert.equal(protections.assess(q,tick).findings.imperialFidelity.status,'unknown');
    q.contribution.tick--;
    assert.deepEqual(protections.assess(q,tick).findings.imperialFidelity.evidence,[]);
});

test('first right uses accessible Storage, ignores optional work and reserves each donor only once',()=>{
    const {commands,prepare}=require('empress.projects');
    global.Game={time:tick};
    global.Memory={bombusGovernance:{queens:{A:{status:'active'},B:{status:'active'}}}};
    const A=queen(150000), B=queen(60000);
    A.reserve.supply.storage=120000;
    A.forecast.hiveWork.construction=70000;
    A.workOrders={tick,essentialConstruction:0,essentialRepairs:500};
    const c=census({A,B});
    global.bombus={census:c};
    assert.equal(A.imperialCapacity.offer,66000);
    assert.match(commands.commit('North','A',40000),/Committed/);
    assert.match(commands.commit('North','A',40000),/already/);
    assert.match(commands.commit('South','A',26001),/Unavailable/);
    assert.match(commands.commit('North','B',4000),/Committed/);
    assert.match(commands.treasury(),/Available 27000 · committed 44000/);
    for (let n=0;n<2;n++) commands.recordSpent('North','A',5000);
    assert.match(commands.release('North','A',35001),/Invalid/);
    commands.release('North','A',10000);
    assert.match(commands.treasury(),/Available 27000 · committed 29000 · spent 5000 · released 10000/);
    A.realm.home.storedEnergy=A.reserve.supply.storage=65000;
    const next=census({A,B},Memory.bombusCommitments);
    global.bombus.census=next;
    prepare(next);
    assert.equal(A.fiscal.hold,true);
    assert.equal(A.imperialCapacity.backingGap,14000);
    assert.match(commands.treasury(),/shortfall 14000/);
    assert.equal(B.fiscal.hold,false);
    commands.campaign(true);
    prepare(next);
    assert.equal(B.fiscal.hold,true);
    Game.time++;
    assert.match(commands.commit('South','B',1),/No current/);
});
