const test=require('node:test');
const assert=require('node:assert/strict');
process.env.NODE_PATH=require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const workforce=require('queen.workforce');
const logistics=require('tools.logistics');
const protections=require('queen.protections');
const {open}=require('queen.deliberation');
const {analyze}=require('queen.relationships');
const {capture,explain}=require('queen.decisions');
const {commands}=require('empress.dispatches');
Object.assign(global,{STRUCTURE_CONTAINER:'container',STRUCTURE_SPAWN:'spawn',STRUCTURE_ROAD:'road',WORK:'work',MOVE:'move',CARRY:'carry',CLAIM:'claim',CREEP_LIFE_TIME:1500,
    CREEP_SPAWN_TIME:3,HARVEST_POWER:2,BUILD_POWER:5,REPAIR_POWER:100,UPGRADE_CONTROLLER_POWER:1,
    DISMANTLE_POWER:50,CARRY_CAPACITY:50,BODYPART_COST:{move:50,work:100,carry:50},OK:0});
const tick=101;
const record=()=>({status:'active',home:'A',lastSeen:tick,reign:3,policies:{},priorities:[],orders:[],projects:{},decisions:[]});
function hive(ttl=31,tick=101) {
    global.Memory={};
    global.Game={time:tick,creeps:{},spawns:{One:{id:'one',pos:{x:10,y:10},spawnCreep(){assert.fail('live spawn');}}}};
    const home={name:'A',visible:true,lastSeen:tick,controllerOwned:true,level:6,downgrade:5000,
        energyNow:800,energyMax:800,safeMode:{upgradeBlocked:0},assets:[],sites:[],drops:[],
        sources:[{id:'north',x:22,y:10,energy:1000}]};
    const q={name:'A',realm:{home,remotes:{}},hive:{spawns:['One']},colony:{},
        priorityCandidates:{tick,queen:'A',complete:true,items:[]},
        threatSeverity:{tick,status:'clear',complete:true,rooms:{A:{status:'clear',gaps:[],findings:[]}}},
        independence:{tick,complete:true,supply:{delivering:['north']}},
        reserve:{tick,eligible:10000,target:1000},
        contribution:{tick,eligible:10000,reserve:1000,reasons:[],committed:0,allocated:0,unallocated:0,expired:[],invalid:[]},
        imperialCapacity:{tick,offer:0,status:'noSurplus',floor:50000,floorGap:49000,realmBills:9000,committed:0,backingGap:0,reasons:[],limits:{}},
        investments:{tick,funding:{margin:0}},resilience:{tick,baseline:{minimum:1000,firstGapIn:null}},
        economicHealth:{tick,income:{net:1},funding:{firstDeadlineGapIn:null,projected:{100:0,500:0,1500:0}}}};
    for (const [name,role,life,parts] of [['Violet','harvester',ttl,[MOVE,WORK,WORK]],
        ['Rose','upgrader',900,[MOVE,WORK,CARRY]]]) {
        Game.creeps[name]={id:name,hits:300,hitsMax:300,body:parts.map(type=>({type,hits:100}))};
        q.colony[name]={id:name,role,room:'A',x:21,y:10,ttl:life,source:role==='harvester'?'north':null};
    }
    q.composition=workforce.assessColony(q.colony,q.realm);
    q.logistics=logistics.mapSupply(q,tick);
    q.lifecycle=workforce.forecastLifecycle(q);
    q.forecast={tick,complete:true,deadlines:q.lifecycle.replacements};
    q.priorityCandidates.relationships=analyze(q.priorityCandidates);
    q.protections=protections.assess(q,tick,{...record(),lastSeen:tick});
    return q;
}
const choose=q=>open(q,tick,record()).harvester;
test('a quiet Queen uses like-for-like body cost, travel and the next review without charging twice',()=>{
    const q=hive();
    const before=JSON.stringify(q);
    const r=open(q,tick,record());
    assert.equal(JSON.stringify(q),before);
    assert.deepEqual(Memory,{});
    assert.equal(r.items.length,0);
    assert.equal(r.harvester.decision,'replace');
    assert.equal(r.harvester.source,'north');
    assert.equal(r.harvester.bee,'Violet');
    assert.equal(r.harvester.cost,250);
    assert.equal(r.harvester.spawnTicks,9);
    assert.equal(r.harvester.travel,20);
    assert.equal(r.harvester.startIn,2);
    assert.equal(choose(hive(32)).reason,'reviewBeforeHandoff');
    assert.equal(choose(hive(250)),null);
    assert.equal(choose(hive(15)).reason,'handoffAlreadyLate');
});
test('current same-source coverage, a pending start and an unverified backup are distinct',()=>{
    const q=hive();
    q.colony.Lily={...q.colony.Violet,ttl:900};
    q.logistics=logistics.mapSupply(q,tick);
    assert.equal(choose(q).decision,'decline');
    assert.equal(choose(q).reason,'sourceCovered');
    q.logistics.sources.north.positions.Lily='away';
    assert.equal(choose(q).reason,'verifyOtherHarvester');
    q.colony.Lily.spawning=true;
    assert.equal(choose(q).reason,'replacementUnderway');
    delete q.colony.Lily;
    q.spawnAttempts=[{name:'Lily',code:OK,role:'harvester',source:'north'}];
    assert.equal(choose(q).reason,'replacementUnderway');
});
test('stale observations, remote work and missing travel or funding never invent an authorization',()=>{
    const q=hive();
    q.lifecycle.tick--;
    assert.equal(choose(q),null);
    q.lifecycle.tick++;
    const j=q.lifecycle.replacements[0];
    j.room='B';
    assert.equal(choose(q),null);
    j.room='A';
    j.opening.travelMin=null;
    assert.equal(choose(q).reason,'missingHandoffEstimate');
    j.opening.travelMin=10;
    q.forecast.tick--;
    assert.equal(choose(q).reason,'verifyReplacementFunding');
    q.forecast.tick++;
    q.logistics.queen='B';
    assert.equal(choose(q).reason,'sourceCoverageUnknown');
});
test('emergency recovery, Starter funds, accepted starts and imperial duties take precedence',()=>{
    for (const [change,reason] of [
        [q=>q.protections.emergencies.push({reason:'controllerAttacked'}),'survivalFirst'],
        [q=>q.protections.findings.recovery.details.ready=400,'preserveStarterEnergy'],
        [q=>q.protections.findings.recovery.details.ready=100,'insufficientEnergy'],
        [q=>q.protections.findings.recovery.details.spent=200,'spawnAlreadyUsed'],
        [q=>q.protections.findings.sovereignty.status='atRisk','verifyHiveRecovery'],
        [q=>q.protections.findings.imperialFidelity.status='strained','verifyImperialBacking'],
        [q=>q.protections.findings.solvency.details.operatingMargin=249,'verifyReplacementFunding']
    ]) {
        const q=hive();
        change(q);
        assert.equal(choose(q).decision,'wait');
        assert.equal(choose(q).reason,reason);
    }
    const q=hive();
    const review=q.priorityCandidates;
    review.items=[{id:'aid',category:'imperial',objective:'sendHelp',resources:['spawn'],subject:{room:'A'},reasons:[]}];
    review.relationships=analyze(review);
    const order={type:'directive',id:'help',issuer:'empress',status:'active',issuedAt:50,expiresAt:120,
        home:'A',reign:3,objectiveId:'aid'};
    assert.equal(open(q,tick,record(),[order]).harvester.reason,'imperialDutyFirst');
    order.type='request';
    assert.equal(open(q,tick,record(),[order]).harvester.decision,'replace');
});
test('the existing review, journal and console agree and no order is created',()=>{
    const q=hive(), g=record(), review=q.priorityCandidates;
    review.items=[{id:'mine',category:'continuity',objective:'preserveEssentialService',resources:['energy','spawn'],
        subject:{room:'A',bee:'Violet'},reasons:['replacementRisk']}];
    review.relationships=analyze(review);
    q.deliberation=open(q,tick,g);
    assert.equal(q.deliberation.items[0].recommendation.judgment,'pursue');
    capture(g,q,{},tick);
    capture(g,q,{},tick);
    assert.equal(g.decisions.filter(d=>d.category==='harvester').length,1);
    assert.deepEqual(g.orders,[]);
    global.bombus={census:{tick,queens:{A:q}}};
    Memory.bombusGovernance={version:1,queens:{A:g}};
    assert.match(explain('A','harvester'),/Decision[\s\S]*Replace Violet at source north.*250 energy/);
    assert.match(commands.deliberation('A'),/Harvester decision · Replace Violet/);
});

test('the scheduled review allows time to hand off the decision before a slower Census',()=>{
    const scheduler=require('tools.scheduler');
    const q=hive(35);
    Game.cpu={bucket:8000,getUsed:()=>0};
    scheduler.begin();
    try {
        assert.equal(scheduler.lifecycleInterval(),5);
        const queen=require('queen');
        queen.openDeliberation(q,tick,record());
        assert.equal(q.deliberation.harvester.decision,'replace');
        assert.equal(q.deliberation.harvester.startIn,6);
    } finally { scheduler.finish(); }
});

test('a body missing from the queue remains an explicit wait, and a stale reign cannot record it',()=>{
    const q=hive();
    q.lifecycle.replacements.shift();
    q.lifecycle.unassessed.push('Violet');
    const h=choose(q);
    assert.equal(h.reason,'missingHandoffEstimate');
    const g=record();
    g.reign++;
    capture(g,{name:'A',deliberation:{harvester:h}},{},tick);
    assert.deepEqual(g.decisions,[]);
});

const orders=require('queen.orders');
function reviewOrder(g,t,change=()=>{}) {
    const q=hive(132-t,t);
    g.lastSeen=t;
    change(q);
    require('queen').openDeliberation(q,t,g);
    return q;
}
test('one order survives serialization, a busy Spawn, missed evidence and a fresh funding check',()=>{
    let g=record();
    const first=reviewOrder(g,101);
    orders.reconcile(g,first,101);
    assert.equal(g.orders.length,1);
    assert.deepEqual(g.orders[0],{kind:'replaceHarvester',queen:'A',reign:3,source:'north',
        bee:'Violet',beeId:'Violet',issuedAt:101,expiresAt:132,checkedAt:101,validatedAt:101,
        reason:'preserveLocalHarvest',spawn:'One',level:1,cost:250,spawnTicks:9,startBy:103});
    g=JSON.parse(JSON.stringify(g));
    const q=reviewOrder(g,102,q=>q.lifecycle.replacements[0].opening.free=8);
    assert.equal(g.orders[0].reason,'spawnUnavailable');
    assert.equal(g.orders[0].validatedAt,101);
    global.bombus={census:{tick:102,queens:{A:q}}};
    Memory.bombusGovernance={version:1,queens:{A:g}};
    assert.match(commands.queen('A'),/Pending order · Replace Violet .*spawn unavailable/);
    reviewOrder(g,103,q=>delete q.protections);
    assert.equal(g.orders[0].reason,'awaitingReview');
    reviewOrder(g,104,q=>q.protections.findings.recovery.details.ready=100);
    assert.equal(g.orders[0].reason,'insufficientEnergy');
    reviewOrder(g,105,q=>q.protections.emergencies.push({reason:'attack'}));
    assert.equal(g.orders[0].reason,'survivalFirst');
    reviewOrder(g,106);
    assert.equal(g.orders.length,1);
    assert.equal(g.orders[0].issuedAt,101);
    assert.equal(g.orders[0].validatedAt,106);
    assert.equal(g.orders[0].startBy,103);
    assert.equal(g.orders[0].reason,'handoffAlreadyLate');
});
test('wait, stale reports and mismatched reigns cannot originate an order',()=>{
    const g=record();
    reviewOrder(g,101,q=>q.lifecycle.replacements[0].opening.free=8);
    assert.deepEqual(g.orders,[]);
    const q=hive();
    q.deliberation=open(q,tick,g);
    q.deliberation.harvester.tick--;
    orders.reconcile(g,q,tick);
    assert.deepEqual(g.orders,[]);
    q.deliberation.harvester.tick++;
    g.reign++;
    orders.reconcile(g,q,tick);
    assert.deepEqual(g.orders,[]);
});
test('current evidence retires stale handoffs even with discretionary reviews skipped',()=>{
    for (const [change,reason] of [
        [q=>q.spawnAttempts=[{code:OK,name:'Iris',role:'harvester',source:'north'}],'replacementUnderway'],
        [q=>q.colony.Iris={role:'harvester',source:'north',spawning:true},'replacementUnderway'],
        [q=>delete q.colony.Violet,'assignmentEnded'],
        [q=>q.colony.Violet.id='differentBee','assignmentEnded'],
        [q=>q.colony.Violet.source='south','assignmentEnded'],
        [q=>q.colony.Violet.ttl+=100,'lifetimeChanged'],
        [q=>q.realm.home.sources=[],'sourceLost'],
        [q=>q.realm.home.controllerOwned=false,'roomLost'],
        [(q,g)=>g.reign++,'reignChanged']
    ]) {
        const g=record();
        reviewOrder(g,101);
        reviewOrder(g,102,q=>{delete q.protections;change(q,g);});
        assert.deepEqual(g.orders,[]);
        assert.equal(g.lastRetiredOrder.reason,reason);
    }
});
test('only the right source retires an order, including newly demonstrated active cover',()=>{
    const g=record();
    reviewOrder(g,101);
    reviewOrder(g,102,q=>q.spawnAttempts=[{code:OK,name:'Iris',role:'harvester',source:'south'},
        {code:-6,role:'harvester',source:'north'}]);
    assert.equal(g.orders[0].issuedAt,101);
    reviewOrder(g,103,q=>{
        q.colony.Lily={...q.colony.Violet,ttl:900};
        q.logistics=logistics.mapSupply(q,103);
    });
    assert.deepEqual(g.orders,[]);
    assert.equal(g.lastRetiredOrder.reason,'sourceCovered');
});
test('loss of ownership clears the order before the previous reign is archived',()=>{
    const g=record();
    reviewOrder(g,101);
    const m={bombusGovernance:{version:1,queens:{A:g}},census:{tick:102,queenObject:{},
        empireObject:{ownedRooms:[],failedQueens:[]}}};
    const governance=require('queen.governance');
    governance.reconcile(m);
    assert.deepEqual(g.orders,[]);
    assert.equal(g.lastRetiredOrder.reason,'roomLost');
    m.census.tick++;
    m.census.queenObject.A={};
    m.census.empireObject.ownedRooms=['A'];
    const successor=governance.reconcile(m).A;
    assert.equal(successor.reign,4);
    assert.deepEqual(successor.orders,[]);
    assert.deepEqual(successor.previousReign.orders,[]);
});
test('a more urgent second source replaces the pending order without queuing two starts',()=>{
    const g=record();
    reviewOrder(g,101);
    const q=reviewOrder(g,102,q=>{
        q.realm.home.sources.push({id:'south',x:10,y:22,energy:1000});
        q.colony.Iris={...q.colony.Violet,id:'Iris',source:'south',x:10,y:21,ttl:20};
        Game.creeps.Iris={...Game.creeps.Violet,id:'Iris'};
        q.composition=workforce.assessColony(q.colony,q.realm);
        q.logistics=logistics.mapSupply(q,102);
        q.lifecycle=workforce.forecastLifecycle(q);
        q.forecast.deadlines=q.lifecycle.replacements;
    });
    assert.equal(q.deliberation.harvester.bee,'Iris');
    assert.equal(g.orders.length,1);
    assert.equal(g.orders[0].source,'south');
    assert.equal(g.orders[0].issuedAt,102);
    assert.equal(g.lastRetiredOrder.reason,'superseded');
    assert.equal(g.lastRetiredOrder.source,'north');
});

const queen=require('queen');
const handoff=require('queen.handoff');
Object.assign(global,{ERR_INVALID_ARGS:-10,ERR_NOT_ENOUGH_ENERGY:-6,EVENT_HARVEST:5,FIND_MY_CREEPS:1});
function opportunity(g,t=102,change=()=>{},result=OK) {
    const q=hive(132-t,t), calls=[];
    g.lastSeen=t;
    const legacy={level:6,energyNow:800,energyMax:800,imperialOrder:{type:'none'},bees:{},
        localSources:['north'],harvestedSources:['north'],hauledSourceObject:{north:['worker']},
        inactiveSpawns:['One']};
    Memory.census={tick:t,queenObject:{A:legacy},empireObject:{liveAttacks:[]}};
    Memory.bombusGovernance={version:1,queens:{A:g}};
    global.bombus={census:{tick:t,queens:{A:q}}};
    Game.rooms={A:{name:'A',energyAvailable:800,find:()=>[]}};
    Object.assign(Game.spawns.One,{my:true,room:Game.rooms.A,spawnCreep(body,name,{memory}){
        calls.push({body,name,memory});
        return result;
    }});
    q.colony.worker={id:'worker',role:'worker',source:'north',room:'A',energy:50};
    change(q,legacy,g);
    queen('A',g);
    queen.openDeliberation(q,t,g);
    queen.finishSpawns(g,q,legacy,t);
    queen.finishSpawns(g,q,legacy,t);
    capture(g,q,legacy,t);
    return {q,legacy,calls};
}
test('a prior order uses the existing spawner once after revalidation and confirms actual harvesting',()=>{
    let g=record();
    reviewOrder(g,101);
    g=JSON.parse(JSON.stringify(g));
    const {q,calls}=opportunity(g,102,q=>{
        // A hypothetical Worker occupies the simulated lane while the real Spawn is idle.
        q.lifecycle.replacements[0].startIn=36;
    });
    const name='harvester_A_102';
    assert.deepEqual(calls,[{name,body:[MOVE,WORK,WORK],memory:{role:'harvester',queen:'A',source:'north'}}]);
    assert.deepEqual(g.orders,[]);
    assert.equal(g.lastRetiredOrder.reason,'spawnAccepted');
    assert.equal(g.handoffs.north.cost,250);
    assert.match(explain('A','handoff'),/accepted by One for 250 energy/);
    assert.match(explain('A','workforce'),/successor/);
    assert.match(commands.queen('A'),/Violet → harvester_A_102/);
    const event=(objectId,targetId,amount=2)=>({event:EVENT_HARVEST,objectId,data:{targetId,amount}});
    function next(t,spawning,x,entries) {
        Game.time=t;
        Game.rooms.A.getEventLog=()=>entries;
        g=JSON.parse(JSON.stringify(g));
        Memory.bombusGovernance.queens.A=g;
        g.lastSeen=t;
        const snapshot={name:'A',realm:q.realm,colony:{[name]:{id:'new',room:'A',x,y:10,spawning,role:'harvester',source:'north'}}};
        handoff.observe(g,snapshot,t);
        handoff.observe(g,snapshot,t);
        capture(g,snapshot,{},t);
    }
    next(103,true,10,[event('Violet','north')]);
    assert.equal(g.handoffs.north.status,'spawning');
    next(111,false,12,[]);
    assert.equal(g.handoffs.north.status,'born');
    next(120,false,21,[event('new','south'),event('new','north',0)]);
    assert.equal(g.handoffs.north.status,'arrived');
    next(121,false,21,[event('new','north')]);
    assert.equal(g.handoffs,undefined);
    assert.equal(g.lastHandoff.harvestedAt,120);
    assert.equal(g.lastHandoff.idleTicks,2);
    assert.equal(g.lastHandoff.observedTicks,4);
    assert.match(explain('A','handoff'),/harvested on tick 120/);
});
test('rejected starts retry only on a new opportunity and missing successors release the source',()=>{
    const g=record();
    reviewOrder(g,101);
    const failed=opportunity(g,102,()=>{},-4);
    assert.equal(failed.calls.length,1);
    assert.equal(g.orders[0].issuedAt,101);
    assert.equal(g.handoffs,undefined);
    assert.match(explain('A','handoff'),/rejected.*code -4/);
    const next=opportunity(g,103);
    assert.equal(next.calls.length,1);
    assert.equal(g.handoffs.north.name,'harvester_A_103');
    g.lastSeen=104;
    Game.time=104;
    handoff.observe(g,next.q,104);
    assert.equal(g.lastHandoff.status,'missing');
    assert.equal(g.handoffs,undefined);
});
test('recovery goes first, including when the last local Harvester disappears',()=>{
    const g=record();
    reviewOrder(g,101);
    const {calls}=opportunity(g,102,(q,legacy)=>{
        legacy.harvestedSources=[];
        delete q.colony.Violet;
    });
    assert.deepEqual(calls.map(c=>c.memory.role),['starter']);
    assert.deepEqual(g.orders,[]);
});
test('a busy Spawn, stale review, disabled policy or changed conditions cannot start a successor',()=>{
    for (const change of [
        (q,l)=>l.inactiveSpawns=[],
        q=>delete q.protections,
        q=>q.protections.emergencies.push({reason:'siege'}),
        q=>q.protections.findings.imperialFidelity.status='strained',
        q=>Game.spawns.One.room.energyAvailable=300,
        q=>Game.spawns.One.isActive=()=>false,
        q=>q.colony.Lily={...q.colony.Violet,id:'Lily',spawning:true},
        q=>q.colony.Violet.source='south',
        q=>q.colony.Violet.id='another',
        q=>q.realm.home.controllerOwned=false,
        (q,l,g)=>g.policies.harvesterOrders=false
    ]) {
        const g=record();
        reviewOrder(g,101);
        const {calls}=opportunity(g,102,(q,l)=>change(q,l,g));
        assert.ok(calls.length<=1);
        assert.deepEqual(calls,[]);
        assert.equal(g.handoffs,undefined);
    }
});
test('missing room logs leave coverage unknown, and room loss closes the active handoff',()=>{
    const g=record();
    reviewOrder(g,101);
    const {q}=opportunity(g);
    const h=g.handoffs.north;
    Game.time=103;
    g.lastSeen=103;
    Game.spawns.One.spawning={name:h.name};
    Game.rooms.A.getEventLog=()=>{throw Error('unavailable');};
    handoff.observe(g,q,103);
    assert.equal(h.status,'spawning');
    assert.equal(h.idleTicks,0);
    assert.equal(h.observedTicks,0);
    Memory.census={tick:104,queenObject:{},empireObject:{ownedRooms:[],failedQueens:[]}};
    require('queen.governance').reconcile(Memory);
    assert.equal(g.handoffs,undefined);
    assert.equal(g.lastHandoff.status,'cancelled');
});
test('a CPU skip holds the opportunity without a fallback Worker',()=>{
    const g=record();
    reviewOrder(g,101);
    const {calls}=opportunity(g,102,q=>delete q.protections);
    assert.deepEqual(calls,[]);
    assert.equal(g.orders[0].validatedAt,101);
    assert.equal(g.orders[0].reason,'awaitingReview');
});


test('Spring funds its scheduled Harvester before construction while protecting actual cash flow',()=>{
    const g=record();
    function spring(q) {
        q.realm.home.storage=false;
        // E24S3's level-three Harvester costs 550, with 200 held for recovery.
        const design={parts:{move:1,work:5},cost:550,spawnTicks:18};
        q.colony.Violet.physical={...q.colony.Violet.physical,design};
        Object.assign(q.lifecycle.replacements.find(j=>j.name==='Violet'),{cost:550,spawnTicks:18});
        q.reserve.eligible=q.contribution.eligible=2400;
        q.reserve.target=q.contribution.reserve=200;
        q.imperialCapacity.realmBills=46411;
        q.imperialCapacity.floorGap=94011;
        q.resilience.baseline.minimum=200;
        q.economicHealth.income.net=1.51;
        q.economicHealth.funding.projected={100:200,500:500,1500:4460};
        q.priorityCandidates.items=[{id:'buffer',objective:'restoreProtectedReserves',category:'stability',
            urgency:'high',resources:['energy'],subject:{room:'A'},reasons:['localShortfall']}];
        q.priorityCandidates.relationships=analyze(q.priorityCandidates);
        q.protections=protections.assess(q,Game.time,g);
    }
    const q=reviewOrder(g,101,spring);
    const f=q.protections.findings.solvency;
    assert.equal(f.status,'atRisk');
    assert.equal(f.details.margin,-44211);
    assert.equal(f.details.localLimit,0);
    assert.equal(f.details.operatingMargin,2200);
    assert.equal(q.deliberation.harvester.decision,'replace');
    assert.equal(g.orders[0].cost,550);
    const waiting=opportunity(g,102,(q,l)=>{
        spring(q);
        q.protections.findings.recovery.details.ready=500;
        l.energyNow=Game.rooms.A.energyAvailable=500;
        l.hauledSourceObject.north.push('second');
        l.bees.upgrader=['Rose'];
        Game.creeps.Rose.spawning=true;
    });
    assert.equal(waiting.q.deliberation.harvester.reason,'insufficientEnergy');
    assert.deepEqual(waiting.calls,[]);
    assert.equal(opportunity(g,103,spring).calls[0].memory.role,'harvester');
    q.resilience.baseline.minimum=199;
    q.protections=protections.assess(q,tick,record());
    assert.equal(choose(q).reason,'verifyReplacementFunding');
});

test('the Queen leaves a staffed Spring route alone until Workforce measures a shortage',()=>{
    const g=record();
    const review=(q,room)=>{
        q.colony.Violet.ttl=900;
        q.lifecycle=workforce.forecastLifecycle(q);
        room.constructionSites=[];
        room.repairStructures=[];
        q.protections.findings.solvency.details.projectedOperatingMargin=600;
    };
    assert.deepEqual(opportunity(g,102,review).calls,[]);
    const gap=opportunity(g,103,(q,l)=>{
        review(q,l);
        q.staffing={tick:103,sources:{north:{action:'add'}}};
    });
    assert.deepEqual(gap.calls.map(c=>c.memory),[{role:'worker',queen:'A',source:'north'}]);
    const storage=opportunity(g,104,(q,l)=>{
        review(q,l);
        q.realm.home.storage=l.storage='vault';
    });
    assert.deepEqual(storage.calls.map(c=>c.memory.role),['drone']);
    const upkeep=opportunity(g,105,(q,l)=>{
        review(q,l);
        delete q.colony.Rose;
        q.realm.home.storage=l.storage='vault';
        q.colony.drone={role:'drone',room:'A'};
        q.colony.worker.role='collector';
        Game.creeps.drone={spawning:true};
        l.bees.drone=['drone'];
        q.realm.home.sites.push({id:'new',type:'extension',progress:0,total:30000});
        q.realm.construction={hive:{remaining:30000}};
        l.storedEnergy=1000;
    });
    assert.equal(upkeep.calls[0].memory.role,'upgrader');
    assert.deepEqual(upkeep.calls[0].body,[CARRY,MOVE,WORK]);
});


test('expand with an active crew before delivery and protect an existing handoff',()=>{
    const g=record();
    function two(q,l) {
        l.localSources.push('south');
        q.realm.home.sources.push({id:'south',x:10,y:22});
    }
    function setup(q,l) {
        two(q,l);
        q.colony.Violet.ttl=900;
        q.lifecycle=workforce.forecastLifecycle(q);
        l.energyNow=Game.rooms.A.energyAvailable=650;
        q.colony.worker.energy=0;
    }
    const run=change=>opportunity(g,102,(q,l)=>{setup(q,l);change(q,l);}).calls.map(c=>c.memory);
    assert.deepEqual(run(q=>delete q.colony.worker),[{role:'worker',queen:'A',source:'north'}]);
    assert.deepEqual(run(q=>q.colony.worker.spawning=true),[]);
    assert.deepEqual(run(q=>q.colony.Violet.x=10),[]);
    const next=[{role:'harvester',queen:'A',source:'south'}];
    assert.deepEqual(run(()=>{}),next);
    assert.deepEqual(run((q,l)=>{
        q.realm.home.storage=l.storage='vault';
        q.colony.worker.role='collector';
        q.colony.drone={role:'drone',room:'A',energy:0};
        Game.creeps.drone={spawning:true};
        l.bees.drone=['drone'];
    }),next);
    assert.deepEqual(run((q,l)=>{
        l.harvestedSources.push('south');
        q.colony.newMiner={role:'harvester',source:'south',spawning:true};
    }),[{role:'worker',queen:'A',source:'south'}]);
    const due=record();
    reviewOrder(due,101);
    assert.equal(opportunity(due,102,two).calls[0].memory.source,'north');
});

test('Carpenters need accessible energy and work beyond the remaining crew lifetime',()=>{
    const run=(remaining,crew,energy=500)=>opportunity(record(),102,q=>{
        q.colony.Violet.ttl=900;
        q.lifecycle=workforce.forecastLifecycle(q);
        q.protections.findings.solvency.details.projectedOperatingMargin=600;
        q.realm.home.assets.push({type:STRUCTURE_CONTAINER,energy});
        q.realm.home.sites.push({id:'new',type:'extension',progress:0,total:remaining});
        q.realm.construction={hive:{remaining}};
        q.economicHealth.income.net=5;
        if (crew) q.colony.Birch={role:'carpenter',ttl:1000,physical:{design:{parts:{work:1}}}};
    }).calls.map(c=>c.memory.role);
    assert.deepEqual(run(0,false),[]);
    assert.deepEqual(run(1000,false,0),[]);
    assert.deepEqual(run(1000,false),['carpenter']);
    assert.deepEqual(run(1000,true),[]);
    assert.deepEqual(run(10000,true),['carpenter']);
});

test('the Queen hires surplus Upgraders separately and never substitutes one for controller upkeep',()=>{
    const run=(stored,maintenance=true,suspended=false)=>opportunity(record(),102,(q,l,g)=>{
        q.colony.Violet.ttl=900;
        l.storage=q.realm.home.storage='vault';
        l.storedEnergy=stored;
        q.colony.worker.role='collector';
        q.colony.drone={role:'drone',room:'A'};
        Game.creeps.drone={spawning:true};
        l.bees.drone=['drone'];
        if (!maintenance) {
            delete q.colony.Rose;
            q.colony.extra={role:'upgrader',room:'A',accelerated:true};
        }
        g.policies.acceleratedUpgrading=!suspended;
        q.lifecycle=workforce.forecastLifecycle(q);
        q.realm.home.hostiles=[];
        q.reserve.supply={drones:1};
        q.contribution.eligible=stored+800;
        q.imperialCapacity.realmBills=5000;
        q.imperialCapacity.status='available';
        q.economicHealth.income={net:4,recentNet:4};
        q.flows={tick:102,trends:{100:{perTick:{acceleratedSpent:4}},1500:{perTick:{acceleratedSpent:4}}}};
        Object.assign(q.protections.findings.solvency.details,{localLimit:stored,projectedOperatingMargin:stored});
    });
    assert.equal(run(149999).calls.length,0);
    assert.equal(run(150000).q.allocation.share,0.25);
    const middle=run(200000);
    assert.equal(middle.q.allocation.rate,5);
    assert.deepEqual(middle.calls[0].memory,{queen:'A',role:'upgrader',accelerated:true});
    const {open:allow}=require('queen.allocation');
    const gov=Memory.bombusGovernance.queens.A;
    const ledger=allow(gov,middle.q,{...middle.legacy,spawnResult:null},103);
    assert.equal(ledger.credit,5);
    Memory.bombusGovernance.suspendUpgrading=true;
    assert.equal(allow(gov,middle.q,{...middle.legacy,spawnResult:null},103),undefined);
    assert.equal(run(250000).q.allocation.rate,8);
    assert.equal(run(251500).q.allocation.rate,9);
    assert.equal(run(300000,true,true).calls.length,0);
    assert.deepEqual(run(300000,false).calls[0].memory,{queen:'A',role:'upgrader'});
});

test('an imperial Scout charges its matching project only after a successful start',()=>{
    global.TOUGH='tough';
    BODYPART_COST.tough=10;
    for (const result of [-6,OK]) {
        const run=opportunity(record(),102,(q,room)=>{
            q.colony.Violet.ttl=900;
            q.lifecycle=workforce.forecastLifecycle(q);
            q.protections.findings.solvency.details.projectedOperatingMargin=600;
            room.imperialOrder={type:'expand'};
            Memory.bombusCommitments={'project/A/explore':{queen:'A',project:'explore',
                amount:50,allocated:50,spent:0,released:0}};
        },result);
        assert.equal(run.calls[0].memory.role,'scout');
        const entry=Memory.bombusCommitments['project/A/explore'];
        assert.equal(entry.spent,result === OK ? 50 : 0);
        assert.equal(entry.allocated,50-entry.spent);
    }
});

test('a due 550-energy handoff can spend current funds during warm-up, then rechecks at the Spawn',()=>{
    const g=record();
    function warming(q,room) {
        const tick=Game.time;
        Object.assign(q.realm.home,{storage:'vault',energyNow:850,energyMax:850,demand:[]});
        if (room) {
            room.energyNow=Game.rooms.A.energyAvailable=850;
            room.energyMax=850;
        }
        const design={parts:{move:1,work:5},cost:550,spawnTicks:18};
        q.colony.Violet.physical={...q.colony.Violet.physical,design};
        const job=q.lifecycle.replacements.find(j=>j.name==='Violet');
        Object.assign(job,{cost:550,spawnTicks:18,latestStart:job.ttl-28});
        job.opening.travelMin=8;
        Object.assign(q.hive,{sites:[],structures:[]});
        q.inventory={tick,complete:true,spawn:{available:850},rooms:{A:{energy:{storage:100,container:2070,terminal:0}}}};
        q.flows={tick,status:'observed',trends:{100:{samples:36},1500:{samples:36}}};
        q.forecast=require('queen.forecast').forecast(q);
        Object.assign(q.reserve,{eligible:3020,target:650,shortfall:0,firstDeadlineBelowTargetIn:null,
            costs:{starter:200},supply:{capable:['north'],samples:36}});
        Object.assign(q.contribution,{eligible:3020,reserve:650,local:4800,reasons:['warmingUp','localShortfall']});
        q.imperialCapacity.realmBills=4800;
        q.realm.maintenance={tick,complete:true,priorities:{urgent:[],soon:[]}};
        q.logistics.performance={tick};
        q.independence=require('queen.independence').assess(q,tick);
        q.economicHealth=require('queen.economicHealth').assess(q,tick);
        q.resilience={tick,status:'unknown',reasons:['incompleteAssessment']};
        q.protections=protections.assess(q,tick,g);
    }
    const q=reviewOrder(g,101,warming);
    const f=q.protections.findings;
    assert.equal(f.recovery.status,'unknown');
    assert.equal(f.solvency.details.projectedOperatingMargin,null);
    assert.equal(f.solvency.details.operatingMargin,2370);
    assert.equal(q.deliberation.harvester.reason,'fundedDuringWarmup');
    assert.equal(g.orders[0].cost,550);
    for (const change of [
        q=>q.forecast.complete=false, q=>q.flows.status='missingLogs',
        q=>q.forecast.rate.samples=100, q=>q.reserve.supply.capable=[],
        q=>q.forecast.windows[0].cost=2000, q=>q.reserve.firstDeadlineBelowTargetIn=0,
        q=>q.protections.findings.solvency.details.projectedOperatingMargin=-1,
        q=>q.protections.findings.recovery.status='strained',
        q=>q.protections.findings.imperialFidelity.status='strained'
    ]) {
        const held=hive();
        warming(held);
        change(held);
        assert.equal(choose(held).decision,'wait',String(change));
    }
    const due=hive(15);
    warming(due);
    assert.equal(due.forecast.windows[0].cost,550);
    due.protections.findings.solvency.details.operatingMargin=550;
    assert.equal(choose(due).decision,'replace');
    const short=opportunity(g,102,(q,room)=>{
        warming(q,room);
        room.energyNow=Game.rooms.A.energyAvailable=749;
    });
    assert.equal(short.calls.length,0);
    const accepted=opportunity(g,103,warming);
    assert.equal(accepted.calls.length,1);
    assert.equal(g.handoffs.north.cost,550);
    assert.match(explain('A','harvester'),/36\/100.*850 ready.*300 left.*200 required/);
});
