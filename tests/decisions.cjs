const test = require('node:test');
const assert = require('node:assert/strict');
const {capture,explain} = require('../queen.decisions');
Object.assign(global,{OK:0,ERR_NOT_ENOUGH_ENERGY:-6});
function queen(home='A') {
    return {home,reign:1,status:'active',lastSeen:0,decisions:[]};
}
function run(record,tick,reports) {
    record.lastSeen=tick;
    capture(record,{name:record.home,...reports},{phase:'spring'},tick);
}
function install(record) {
    global.Memory={bombusGovernance:{version:1,queens:{[record.home]:record}}};
}
const offer=(tick,amount=1000)=>({tick,status:'available',reasons:[],offer:amount,
    floor:50000,committed:1200,limits:{interruption:2000}});
const project=(tick,margin=3000)=>({tick,status:'deferred',margin,holds:['imperialCapture'],
    projects:[{type:'storage',room:'A',energy:30000,marginAfter:margin-30000,
        status:'deferred',reasons:['funds'],benefit:'energyBuffer'}]});

test('repeated advice keeps the first evidence, survives Memory reloads and can be explained by category',()=>{
    let a=queen();
    const choice=project(1);
    const reports={developmentPotential:choice,imperialCapacity:offer(1)};
    const before=JSON.stringify(reports);
    run(a,1,reports);
    assert.equal(JSON.stringify(reports),before);
    choice.projects[0].energy=5;
    choice.holds.length=0;
    reports.imperialCapacity.limits.interruption=10;
    for (let tick=2;tick<=100;tick++) {
        a=JSON.parse(JSON.stringify(a));
        run(a,tick,{developmentPotential:project(tick,5000),imperialCapacity:offer(tick,1400)});
    }
    assert.equal(a.decisions.length,2);
    const [d,c]=a.decisions;
    assert.equal(d.kind,'advisory');
    assert.equal(d.tick,1);
    assert.equal(d.count,100);
    assert.equal(d.lastTick,100);
    assert.equal(d.evidence.energy,30000);
    assert.equal(d.evidence.margin,3000);
    assert.equal(c.evidence.offer,1000);
    assert.equal(c.evidence.interruptionLimit,2000);
    install(a);
    assert.match(explain('A','development'),/new settlement/);
    assert.match(explain('A','development'),/3000 available/);
    assert.match(explain('A'),/1000 energy/);
    assert.match(explain('A'),/100 times through tick 100/);
    assert.match(explain('B'),/No matching/);
});

test('failed attempts and accepted Spawn intents keep their outcomes without claiming births',()=>{
    const a=queen();
    const failed={level:1,role:'worker',source:'src',cost:300,energy:200,code:-6};
    run(a,1,{spawnAttempts:[failed]});
    run(a,2,{spawnAttempts:[{...failed,energy:250},{role:'harvester',level:1,cost:200,energy:250,
        source:'other',code:0,name:'harvester_A_2'}]});
    run(a,3,{spawnAttempts:[{role:'harvester',level:1,cost:200,energy:250,source:'other',code:0,name:'harvester_A_3'}]});
    assert.deepEqual(a.decisions.map(d=>d.decision),['deferred','accepted','accepted']);
    assert.equal(a.decisions[0].count,2);
    assert.equal(a.decisions[0].evidence.energy,200);
    assert.equal(a.decisions[1].kind,'operation');
    install(a);
    assert.match(explain('A'),/accepted harvester_A_3/);
    assert.match(explain('A','workforce',2),/energy.*300/);
});

test('incomplete coverage never becomes an all-clear, and projected losses retain the room and deadline',()=>{
    const a=queen();
    const clear=tick=>({tick,status:'clear',complete:true});
    run(a,1,{threatSeverity:clear(1)});
    assert.equal(a.decisions.length,0);
    const threat={tick:2,status:'critical',complete:false,rooms:{R:{status:'unknown'},
        A:{status:'critical',findings:[{status:'watch',reason:'presence'},
            {status:'critical',reason:'projectedLoss',id:'Hive',type:'spawn',inTicks:6}]}}};
    run(a,2,{threatSeverity:threat});
    run(a,3,{threatSeverity:{...clear(3),complete:false}});
    run(a,4,{threatSeverity:clear(4)});
    assert.deepEqual(a.decisions.map(d=>d.decision),['critical','clear']);
    assert.equal(a.decisions[0].subject,'A');
    assert.equal(a.decisions[0].evidence.inTicks,6);
    assert.equal(a.decisions[0].evidence.asset,'Hive');
    install(a);
    assert.match(explain('A','security',1),/6 ticks/);
});

test('same-tick retries, skipped reports and inactive Queens cannot duplicate or contaminate history',()=>{
    const a=queen();
    run(a,20,{imperialCapacity:offer(20)});
    run(a,20,{imperialCapacity:offer(20)});
    run(a,21,{imperialCapacity:offer(20),developmentPotential:project(20)});
    run(a,22,{imperialCapacity:{tick:22,status:'unknown'}});
    capture(a,{name:'B',imperialCapacity:offer(22)}, {},22);
    a.status='spawnless';
    capture(a,{name:'A',imperialCapacity:offer(22)}, {},22);
    assert.equal(a.decisions.length,1);
    assert.equal(a.decisions[0].count,1);
    assert.equal(a.decisions[0].lastTick,20);
});

test('each reign retains the newest 25 decisions independently',()=>{
    const a=queen(),b=queen('B');
    for (let tick=1;tick<=50;tick++) {
        run(a,tick,{spawnAttempts:[{role:'worker',level:1,name:'worker_A_'+tick,code:0}]});
    }
    run(b,51,{imperialCapacity:offer(51)});
    assert.equal(a.decisions.length,25);
    assert.equal(a.decisions[0].tick,26);
    assert.equal(a.decisions.at(-1).tick,50);
    assert.equal(b.decisions.length,1);
    assert.equal(b.decisions[0].category,'capacity');
});
