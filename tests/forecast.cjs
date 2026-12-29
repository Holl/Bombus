const test = require('node:test');
const assert = require('node:assert/strict');
const {forecast} = require('../counselor.forecast.js');
Object.assign(global, {STRUCTURE_TOWER:'tower', STRUCTURE_WALL:'constructedWall',
    STRUCTURE_RAMPART:'rampart', REPAIR_COST:0.01});

function job(name, latestStart, cost, risk) {
    return {name, role:'worker', latestStart, cost, risk, spawnOnly:false};
}

function snapshot(...replacements) {
    return {
        name:'A', colony:{}, hive:{sites:[],structures:[]}, realm:{home:{demand:[]}},
        inventory:{tick:400, complete:true, spawn:{available:100},
            rooms:{A:{energy:{storage:100,terminal:50,container:50,tower:900,dropped:500}},
                R:{energy:{container:4000}}}},
        flows:{trends:{1500:{samples:100,perTick:{
            harvested:8, spent:6, spawnSpent:3, decayEstimate:1, unexplained:0,
            imports:500, exports:60
        }}}},
        lifecycle:{replacements,unknownLifetime:[],unassessed:[],summary:{energyPerTick:2}}
    };
}

test('deadline costs use each body once and preserve a shortfall before recovery',()=>{
    const q = snapshot(job('later',100,150),job('soon',10,400),job('last',501,200));
    const f = forecast(q);
    assert.equal(q.lifecycle.replacements[0].name,'later');
    assert.deepEqual(f.deadlines.map(x=>x.name),['soon','later','last']);
    assert.equal(f.rate.perTick,4);
    assert.equal(f.rate.runningCosts,3);
    assert.equal(f.firstUnfundedDeadlineIn,10);
    assert.equal(f.windows[100].peakDeadlineShortfall,60);
    assert.equal(f.windows[100].projectedBalance,150);
    assert.equal(f.windows[100].shortfallWithoutIncome,250);
    assert.equal(f.windows[500].cost,550);
    assert.equal(f.windows[1500].cost,750);
    assert.equal(f.maintenancePerTick,2);
});
test('due and overdue bodies compete for one spendable pool and keep capacity risks',()=>{
    const q=snapshot(job('late',-7,200,'late'),job('now',0,250,'bodyExceedsCapacity'));
    q.flows.trends=null;
    const f=forecast(q);
    assert.deepEqual(f.funding,{ready:100,stored:200,opening:300,readyShortfallNow:350});
    assert.equal(f.windows[0].cost,450);
    assert.equal(f.windows[0].atRisk,2);
    assert.equal(f.deadlines[0].overdueBy,7);
    assert.equal(f.firstUnfundedDeadlineIn,0);
    assert.equal(f.windows[0].projectedBalance,-150);
    assert.equal(f.windows[100].projectedBalance,null);
});
test('partial information preserves known demand and withholds projections',()=>{
    const q=snapshot(job('later',40,100));
    q.flows.trends[1500].samples=99;
    assert.equal(forecast(q).windows[100].projectedBalance,null);
    q.flows.trends[1500].samples=100;
    q.inventory.complete=false;
    assert.equal(forecast(q).deadlines[0].projectedBalance,null);
    q.inventory.complete=true;
    q.lifecycle.unknownLifetime=['missing'];
    assert.equal(forecast(q).complete,false);
    q.lifecycle.unknownLifetime=[];
    q.colony={unknown:{spawning:false},new:{spawning:true}};
    q.lifecycle.unassessed=['unknown','new'];
    const f=forecast(q);
    assert.deepEqual(f.unassessed,['unknown']);
    assert.equal(f.windows[100].cost,100);
    assert.equal(f.windows[100].projectedBalance,null);
});
test('hive work, refill needs and controller timer are separate from recurring spend',()=>{
    const q=snapshot();
    q.hive.sites=[{progress:10,total:500},{id:'unknown'}];
    q.hive.structures=[{type:'road',hits:99,hitsMax:200},{type:'tower',id:'t'},
        {type:'rampart',hits:1,hitsMax:1000000},{type:'constructedWall',hits:10,hitsMax:10000}];
    q.realm.home={downgrade:45,demand:[{id:'t',thirst:200},{id:'spawn',thirst:300}]};
    const f=forecast(q);
    assert.deepEqual(f.hiveWork,{construction:490,repairs:2,towerRefill:200,
        downgradeIn:45,fortifications:2,unknownSites:['unknown']});
    assert.equal(f.windows[100].projectedBalance,700);
});
test('unexplained gains cannot finance replacements, recurring losses reduce funding',()=>{
    const q=snapshot();
    q.flows.trends[1500].perTick.unexplained=100;
    assert.equal(forecast(q).rate.perTick,4);
    q.flows.trends[1500].perTick.unexplained=-10;
    assert.equal(forecast(q).windows[100].projectedBalance,-300);
});
