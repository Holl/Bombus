const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const {recommendStaffing} = require('queen.workforce');
Object.assign(global,{MOVE:'move',CARRY:'carry',WORK:'work',CARRY_CAPACITY:50,CREEP_SPAWN_TIME:3,
    BODYPART_COST:{move:50,carry:50,work:100}});
const policy={worker:2,remoteWorker:2,collector:1,drone:2};
function fixture(status='keepingUp', requiredCarry=150) {
    const source={room:'A',haulers:['old','young']};
    const member=carry=>({physical:{capabilities:{carry,fatigueRecovery:2}}});
    const sample={requiredCarry,loadFactor:1,trips:3,minedPerTick:8,routeTicks:500,samples:500};
    return {realm:{home:{name:'A',energyMax:550,energyNow:300}},
        lifecycle:{tick:1,horizon:100,replacements:[
            {name:'young',ttl:600,latestStart:570,travelMin:6},
            {name:'old',ttl:50,latestStart:20,travelMin:6}]},
        colony:{young:member(150),old:member(100)},
        logistics:{tick:1,sources:{s:source},sinks:{drones:[]},
            diagnosis:{tick:1,sources:{s:{status,evidence:{noDemand:0,pickupWait:0}}}},
            transport:{tick:1,sources:{s:{100:{...sample},1500:{...sample}}}}}};
}
const advice=(q,accepted)=>recommendStaffing(q,policy,accepted).sources.s;

test('compares real recipes against incremental carry gap without mutating the Queen',()=>{
    const q=fixture('haulLimited',400);
    const original=JSON.stringify(q);
    const r=advice(q);
    assert.equal(r.action,'add');
    assert.equal(r.legacyTarget,2);
    assert.equal(r.target,3);
    assert.equal(r.deltaFromLegacy,1);
    assert.equal(r.horizonGap,250);
    assert.deepEqual(r.options.map(b=>[b.level,b.count,b.energy,b.totalSpawnTicks,b.affordableNow]),
        [[2,1,500,24,false],[1,3,600,27,true]]);
    assert.equal(JSON.stringify(q),original);
});
test('replacement uses the actual loss and expanded partial-load requirement',()=>{
    const q=fixture();
    q.logistics.transport.sources.s[1500].loadFactor=0.75;
    const r=advice(q);
    assert.equal(r.requiredCarry,200);
    assert.equal(r.action,'replace');
    assert.equal(r.team.next.name,'old');
    assert.equal(r.nextDecision,'replace');
    assert.equal(r.options[0].latestStart,35);
    assert.equal(r.options[0].totalCarry,50);
    assert.equal(r.target,2);
    q.lifecycle.replacements[1].ttl=400;
    assert.equal(advice(q).reason,'replacementLater');
});
test('only recommend natural attrition if the remaining carriers cover the horizon',()=>{
    const q=fixture();
    const r=advice(q);
    assert.equal(r.action,'letExpire');
    assert.equal(r.nextDecision,'skip');
    assert.equal(r.target,1);
    q.lifecycle.replacements[0].ttl=51;
    assert.equal(advice(q).reason,'overlappingDepartures');
    q.lifecycle.replacements[0].ttl=500;
    q.logistics.transport.sources.s[100].trips=0;
    assert.equal(advice(q).nextDecision,'defer');
});
test('a spawning Bee or accepted spawn defers additions without assuming immediate capacity',()=>{
    const q=fixture('haulLimited',400);
    assert.equal(advice(q,'worker').reason,'awaitSpawnConfirmation');
    q.colony.young={spawning:true,physical:{design:{parts:{carry:3,move:3}}}};
    const r=advice(q);
    assert.equal(r.team.carry,100);
    assert.equal(r.team.pendingCarry,150);
    assert.equal(r.team.horizonCarry,150);
    assert.equal(r.action,'hold');
});
test('uncovered storage, source and remote lanes use the right service role and legacy target',()=>{
    const q=fixture('unserved');
    q.logistics.sources.s.haulers=[];
    q.logistics.sinks.storage='store';
    q.logistics.diagnosis.distribution={status:'noMobileDrone'};
    const r=recommendStaffing(q,policy);
    assert.deepEqual([r.sources.s.role,r.sources.s.legacyTarget,r.sources.s.target],['collector',1,1]);
    assert.deepEqual([r.distribution.role,r.distribution.legacyTarget,r.distribution.target],['drone',2,1]);
    assert.equal(r.distribution.options[0].cost,100);
    q.logistics.sources.s.room='R';
    assert.equal(advice(q).role,'remoteWorker');
    q.realm.home.energyMax=100;
    assert.equal(advice(q).reason,'noAffordableDesign');
});
test('blocked sinks and ambiguous reports cannot produce hiring or retirement advice',()=>{
    for (const status of ['destinationClosed','movementLimited','unknown','pickupLimited',
        'demandLimited','productionLimited','inconclusive','depleted','noMiner']) {
        const r=advice(fixture(status,500));
        assert.equal(r.target,null);
        assert.equal(r.nextDecision,'defer');
        assert.equal(r.options,undefined);
    }
    const q=fixture('haulLimited',500);
    q.lifecycle.replacements.pop();
    assert.equal(advice(q).reason,'incompleteWorkforce');
    q.lifecycle.tick=0;
    assert.equal(recommendStaffing(q,policy).status,'stale');
});
test('retirement advice waits for the forecast horizon, with separate Drone coverage',()=>{
    const q=fixture();
    q.lifecycle.replacements[1].ttl=400;
    assert.equal(advice(q).nextDecision,'defer');
    q.lifecycle.replacements[1].ttl=40;
    q.logistics.sources.s.haulers=['young'];
    q.logistics.sinks.storage='store';
    q.logistics.sinks.drones=['old'];
    q.logistics.diagnosis.distribution={status:'delivering'};
    const r=recommendStaffing(q,policy);
    assert.equal(r.distribution.reason,'lastDistributorExpiring');
    assert.equal(r.distribution.options[0].totalCarry,100);
    assert.equal(r.sources.s.team.carry,150);
});

test('the Queen retires only an empty surplus Worker on a proven local Collector route',()=>{
    const {review}=require('queen.retirement');
    const {capture,explain}=require('queen.decisions');
    const tick=401;
    Object.assign(global,{ENERGY_REGEN_TIME:300,OK:0});
    function run(change=()=>{}) {
        const record={home:'A',status:'active',lastSeen:tick,reign:1,decisions:[],policies:{}};
        global.Memory={bombusGovernance:{version:1,queens:{A:record}}};
        const calls=[];
        const live={id:'w',my:true,memory:{queen:'A',source:'s',role:'worker'},
            store:{getUsedCapacity:()=>0},suicide(){calls.push('w');return OK;}};
        global.Game={time:tick,creeps:{w:live}};
        const bee=role=>({role,room:'A',ttl:500,physical:{hits:300,hitsMax:300,
            capabilities:{carry:300,fatigueRecovery:12,upgrade:1}}});
        const room={storage:'vault',recovering:false,bees:{worker:['w']}};
        const q={name:'A',season:{current:'summer'},realm:{home:{controllerOwned:true,lastSeen:tick,
            storage:'vault',storedEnergy:500,downgrade:10000,hostiles:[],sources:[{id:'s',capacity:3000}]}},
            colony:{w:{...bee('worker'),id:'w',source:'s',energy:0,activity:{type:'travelling'}},
                c:{...bee('collector'),source:'s'},d:bee('drone'),h:bee('harvester'),u:bee('upgrader')},
            logistics:{tick,sinks:{storage:'vault',storageFree:1000,drones:['d'],upgraders:['u']},
                sources:{s:{room:'A',state:'container',drops:[],shared:[],removedContainers:[],
                    pickupEnergy:100,harvesters:['h'],positions:{h:'onContainer'},haulers:['w','c']}},
                performance:{tick,collectors:{c:{tick:395,ticks:24,previous:26,previousTick:371}}},
                transport:{tick,sources:{s:{100:{samples:100,routeTicks:100,minedPerTick:10}}}}},
            activity:{tick},lifecycle:{tick},protections:{tick,emergencies:[]},
            staffing:{tick,sources:{s:{team:{pending:0,missing:[]},diagnosis:'keepingUp',action:'hold'}}}};
        change(q,live,record,room);
        review(record,q,room,tick);
        review(record,q,room,tick);
        capture(record,q,room,tick);
        return calls;
    }
    assert.deepEqual(run(),['w']);
    assert.match(explain('A','retirement'),/retired w.*11.5.*10.0/);
    for (const change of [
        q=>q.colony.c.physical.capabilities.carry=200,
        q=>q.colony.c.ttl=80, q=>q.colony.c.spawning=true, q=>q.colony.c.source='other',
        q=>q.colony.c.role='worker', q=>q.colony.d.physical.hits=100, q=>q.colony.u.accelerated=true,
        q=>q.colony.w.role='drone', q=>q.colony.w.energy=1, q=>q.colony.w.deliveryTarget='spawn',
        q=>q.colony.w.activity.type='collecting', (q,live)=>live.store.getUsedCapacity=()=>10,
        q=>q.logistics.performance.tick--, q=>q.logistics.sources.s.drops.push('pile'),
        q=>q.logistics.performance.collectors.c.previous=40,
        q=>q.logistics.performance.collectors.c.previousTick=0,
        q=>q.realm.home.hostiles.push('enemy'), q=>q.realm.home.storage=false,
        (q,l,r)=>r.lastRetirement=tick-1, (q,l,r,room)=>room.recovering=true
    ]) assert.deepEqual(run(change),[],String(change));
});
