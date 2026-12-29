const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const security = require('queen.security');
Object.assign(global,{TOWER_ENERGY_COST:10,STRUCTURE_TOWER:"tower",FIND_HOSTILE_CREEPS:1,FIND_HOSTILE_POWER_CREEPS:2,FIND_MY_STRUCTURES:3,
    EVENT_ATTACK:1,EVENT_OBJECT_DESTROYED:2,EVENT_REPAIR:7,EVENT_HEAL:6,EVENT_ATTACK_CONTROLLER:4,EVENT_ATTACK_TYPE_HIT_BACK:5});
const unit = (id,username='visitor',hits=500,x=0) =>
    ({id,name:id,owner:{username},hits,hitsMax:1000,pos:{x,y:10}});
const shot = (objectId='tower',targetId='tank',attackType=2) =>
    ({event:EVENT_ATTACK,objectId,data:{targetId,attackType,damage:200}});
let snapshot, live, logReads, fired;
test.beforeEach(()=>{
    logReads=0;
    fired=[];
    live={units:[],power:[],log:[],find(type){
        if(type===1) return this.units;
        if(type===2) return this.power;
        return [{attack:c=>fired.push(c.id)}];
    },getEventLog(){logReads++;return this.log;}};
    global.Game={time:10,rooms:{A:live},getObjectById:id=>unit(id,'Invader')};
    snapshot={name:'A',realm:{home:{name:'A',visible:true,towerIds:['tower'],invaderCores:[]},remotes:{}}};
});
function step(units=[],log=[]) {
    live.units=units;
    live.log=log;
    const result=security.assess(snapshot,Game.time).hive;
    Game.time++;
    return result;
}
test('classifies players, legacy exemptions, NPCs, power creeps and cores without changing tower policy',()=>{
    live.units=[unit('friend','staxwell'),unit('other'),unit('i','Invader'),unit('s','Source Keeper')];
    live.power=[unit('pc')];
    snapshot.realm.home.invaderCores=['core'];
    security.defend('A');
    const r=step(live.units);
    assert.deepEqual(fired,[]);
    assert.deepEqual(r.contacts.map(c=>c.affiliation),['towerExempt','foreign','npc','npc','foreign','npc']);
    assert.equal(r.contacts[4].kind,'powerCreep');
    assert.equal(r.contacts[5].kind,'invaderCore');
    assert.equal(logReads,0);
    live.units=[unit('other')];
    security.defend('A');
    assert.deepEqual(fired,['other']);
});
test('two distinct border returns after verified shots flag possible draining, including fire on departure',()=>{
    const first=step([unit('tank')]);
    const absent=step([],[shot()]);
    assert.equal(absent.status,'clear');
    assert.equal(absent.recent[0].shots,1);
    assert.equal(first.contacts[0].shots,0);
    const back=step([unit('tank','visitor',900)]);
    assert.equal(back.signals.length,0);
    step([unit('tank')],[shot(),shot('otherTower')]);
    step([]);
    const again=step([unit('tank','visitor',1000)]);
    assert.equal(again.contacts[0].shots,2);
    assert.deepEqual(again.tactics,[{type:'possibleTowerDrain',id:'tank',owner:'visitor',last:15,
        confidence:'moderate',returns:2,healthierReturns:2,shots:2,energy:20}]);
    assert.deepEqual(again.signals,[{type:'possibleTowerDrain',id:'tank',tick:15,borderReturns:2,healthierReturns:2}]);
    assert.deepEqual(step([unit('tank')]).signals,[]);
});
test('distinguishes simultaneous attacks from passive retaliation and records visible healing',()=>{
    step([unit('tank'),unit('other')]);
    const r=step([unit('tank'),unit('other')],[shot(),shot('other','bee',5),
        {event:EVENT_HEAL,objectId:'healer',data:{targetId:'tank',amount:12}}]);
    assert.equal(r.previousTick.heals[0].amount,12);
    assert.deepEqual(r.signals,[]);
    const next=step([],[shot(),shot('other','bee')]);
    assert.deepEqual(next.signals,[{type:'otherAttackerDuringFire',id:'tank',tick:11}]);
    assert.equal(next.previousTick.attacks[0].actor,'other');
});
test('no log, different IDs and ordinary transit do not establish repeated fire',()=>{
    step([unit('tank')]);
    assert.equal(step([],null).previousTick.status,'unobserved');
    step([unit('tank')]);
    step([]);
    const t=step([unit('tank')]);
    assert.equal(t.contacts[0].borderReturns,0);
    step([],[shot()]);
    assert.equal(step([unit('new')]).contacts[0].returns,0);
});
test('lost remote vision stays unknown and breaks return evidence',()=>{
    const remote=snapshot.realm.remotes.R={observation:{...snapshot.realm.home,name:'R'},lastSeen:10};
    Game.rooms.R={...live,units:[unit('tank')]};
    const check=()=>{
        const report=security.assess(snapshot,Game.time).remotes.R;
        Game.time++;
        return report;
    };
    assert.equal(check().status,'present');
    remote.observation.visible=false;
    const missing=check();
    assert.equal(missing.status,'unknown');
    assert.equal(missing.recent[0].lastSeen,10);
    remote.observation.visible=true;
    assert.equal(check().contacts[0].returns,0);
    assert.equal(logReads,0);
});
test('recent sightings are bounded and expire even in peace',()=>{
    step(Array.from({length:60},(_,i)=>unit(String(i))));
    assert.equal(step().recent.length,50);
    for(let i=0;i<150;i++) step();
    assert.deepEqual(step().recent,[]);
    assert.equal(logReads,1);
});

Object.assign(global,{
    ATTACK:'attack', RANGED_ATTACK:'ranged_attack', MOVE:'move', TOUGH:'tough',
    WORK:'work', HEAL:'heal', CARRY:'carry', CLAIM:'claim', CREEP_SPAWN_TIME:3,
    ATTACK_POWER:30, RANGED_ATTACK_POWER:10, HEAL_POWER:12, RANGED_HEAL_POWER:4,
    HARVEST_POWER:2, BUILD_POWER:5, REPAIR_POWER:100, UPGRADE_CONTROLLER_POWER:1,
    DISMANTLE_POWER:50, CARRY_CAPACITY:50,
    BODYPART_COST:{move:50,tough:10,attack:80,ranged_attack:150,work:100,heal:250,claim:600,carry:50},
    BOOSTS:{tough:{GHO2:{damage:0.5}},attack:{UH:{attack:2}},move:{ZO:{fatigue:2}},
        ranged_attack:{KO:{rangedAttack:2}},heal:{LO:{heal:2,rangedHeal:2}},work:{ZH:{dismantle:2}}}
});
function creep(id,owner,...parts) {
    const body=parts.map(([type,boost,hits=100])=>({type,boost,hits}));
    return {...unit(id,owner,body.reduce((n,p)=>n+p.hits,0)),hitsMax:100*body.length,body,fatigue:3};
}
test('partial TOUGH, disabled weapons and boosts apply only to surviving parts',()=>{
    const c=creep('armed','red',[TOUGH,'GHO2',40],[TOUGH],[ATTACK,'UH',0],
        [RANGED_ATTACK,'KO'],[HEAL,'LO'],[MOVE,'ZO'],[WORK,'ZH'],[CLAIM]);
    const power=step([c]).contacts[0].capabilities;
    assert.equal(power.effectiveHits,c.hits+40);
    assert.equal(power.activeParts.tough,2);
    assert.equal(power.attack,0);
    assert.equal(power.disabled,1);
    assert.equal(power.rangedAttack,20);
    assert.equal(power.heal,24);
    assert.equal(power.rangedHeal,8);
    assert.equal(power.dismantle,100);
    assert.equal(power.claim,1);
    assert.equal(power.fatigueRecovery,4);
    assert.equal(power.fatigue,3);
    c.body[2].hits=1;
    c.hits++;
    assert.equal(step([c]).contacts[0].capabilities.attack,60);
    assert.equal(power.attack,0);
});
test('same-hit boost changes and fatigue refresh while stable body measurements are reused',()=>{
    const c=creep('changing','red',[MOVE],[ATTACK]);
    const first=step([c]).contacts[0].capabilities;
    c.fatigue=0;
    const next=step([c]).contacts[0].capabilities;
    assert.equal(next.activeParts,first.activeParts);
    assert.equal(next.fatigue,0);
    c.body[1].boost='UH';
    assert.equal(step([c]).contacts[0].capabilities.attack,60);
    c.spawning=true;
    assert.equal(step([c]).byOwner.red.attack,0);
});
test('owner totals separate forces, exclude stale contacts and mark missing bodies',()=>{
    const a=creep('a','red',[ATTACK]), b=creep('b','red',[HEAL]), c=creep('c','blue',[ATTACK],[ATTACK]);
    const r=step([a,b,c,unit('unknown','red')]);
    assert.equal(r.byOwner.red.attack,30);
    assert.equal(r.byOwner.red.heal,12);
    assert.equal(r.byOwner.red.unassessed,1);
    assert.equal(r.byOwner.blue.attack,60);
    assert.equal(r.contacts[3].capabilities,null);
    const later=step([b]);
    assert.equal(later.byOwner.red.attack,0);
    assert.equal(later.byOwner.blue,undefined);
    assert.equal(later.recent.find(x=>x.id==='a').capabilities.attack,30);
});
test('Power Creeps and deploying cores retain their own fields outside body totals',()=>{
    live.power=[{...unit('p','red'),level:5,powers:{3:{level:2,cooldown:8}}}];
    snapshot.realm.home.invaderCores=['core'];
    Game.getObjectById=id=>({...unit(id,'Invader'),level:2,ticksToDeploy:123});
    const r=step();
    assert.equal(r.byOwner.red.powerCreeps,1);
    assert.equal(r.byOwner.red.creeps,0);
    assert.equal(r.byOwner.Invader.cores,1);
    assert.equal(r.contacts[1].capabilities.ticksToDeploy,123);
    live.power[0].powers[3].cooldown=7;
    assert.equal(r.contacts[0].capabilities.powers[3].cooldown,8);
});
test('remote totals use local vision and become unknown on loss of sight',()=>{
    snapshot.realm.remotes.R={observation:{...snapshot.realm.home,name:'R'},lastSeen:10};
    Game.rooms.R={...live,units:[creep('npc','Invader',[ATTACK])]};
    const seen=security.assess(snapshot,Game.time);
    assert.equal(seen.remotes.R.byOwner.Invader.attack,30);
    assert.equal(seen.hive.byOwner.Invader,undefined);
    snapshot.realm.remotes.R.observation.visible=false;
    Game.time++;
    assert.equal(security.assess(snapshot,Game.time).remotes.R.byOwner,null);
});

test('a diversion needs a separate same-owner attacker against a verified local target',()=>{
    const group=[unit('tank'),unit('striker'),unit('third','blue')];
    snapshot.realm.home.assets=[{id:'spawn',type:'spawn',my:true}];
    step(group);
    const attacks=[shot(),shot('striker','spawn')];
    const first=step(group,attacks);
    assert.equal(first.tactics[0].partner,'striker');
    assert.equal(first.tactics[0].confidence,'low');
    const repeat=step(group,attacks);
    assert.equal(repeat.tactics[0].confidence,'moderate');
    assert.equal(first.tactics[0].ticks,1);
    const other=step(group,[shot(),shot('third','spawn'),shot('striker','stranger')]);
    assert.equal(other.tactics[0].ticks,2);
    assert.equal(other.tactics[0].last,11);
    assert.equal(step(group,null).tactics.length,0);
    assert.deepEqual(step(group,[...attacks,shot('tower','striker')]).tactics,[]);
});
test('mass attacks count once and a lost Bee remains attributable on its final tick',()=>{
    const group=[unit('a')];
    snapshot.colony={a:{id:'worker',role:'worker',room:'A'},b:{id:'miner',role:'harvester',room:'A'}};
    step(group);
    assert.deepEqual(step(group,[shot('a','worker'),shot('a','miner')]).tactics,[]);
    snapshot.colony={};
    const r=step([],[shot('a','miner')]);
    assert.equal(r.tactics[0].type,'harassment');
    assert.equal(r.tactics[0].targetType,'harvester');
    assert.equal(r.tactics[0].ticks,2);
    for(let i=0;i<50;i++) step();
    assert.deepEqual(step().tactics,[]);
});
test('support requires observed positive healing by a distinct same-owner unit',()=>{
    const group=[unit('a'),unit('h'),unit('third','blue')];
    snapshot.realm.home.assets=[{id:'tower',my:true,type:'tower'}];
    const heal=(objectId,amount=12)=>({event:EVENT_HEAL,objectId,data:{targetId:'a',amount}});
    step(group);
    const attack=shot('a','tower');
    assert.deepEqual(step(group,[attack,heal('a'),heal('third'),heal('h',0)]).tactics,[]);
    const r=step(group,[attack,heal('h')]);
    assert.equal(r.tactics[0].type,'supportedAttack');
    assert.equal(r.tactics[0].partner,'h');
});
test('unseen remote breaks tactical continuity and keeps Hive evidence separate',()=>{
    const remote=snapshot.realm.remotes.R={observation:{...snapshot.realm.home,name:'R',
        assets:[{id:'tower',type:'tower',my:true}]},lastSeen:10};
    Game.rooms.R={...live,units:[unit('tank'),unit('a')]};
    const check=()=>{
        const r=security.assess(snapshot,Game.time);
        Game.time++;
        assert.deepEqual(r.hive.tactics,[]);
        return r.remotes.R.tactics;
    };
    check();
    Game.rooms.R.log=[shot(),shot('a','tower')];
    assert.equal(check().length,1);
    remote.observation.visible=false;
    assert.equal(check(),null);
    remote.observation.visible=true;
    assert.deepEqual(check(),[]);
});

test('two towers share one observed HP delta, with other attacks and logged healing explicit',()=>{
    snapshot.realm.home.towerIds=['tower','second'];
    step([unit('tank','red',1000)]);
    const r=step([unit('tank','red',850)],[shot(),shot('second'),shot('outsider'),
        {event:EVENT_HEAL,objectId:'h',data:{targetId:'tank',amount:50}}]);
    const e=r.contacts[0].effectiveness;
    assert.equal(e.nominalDamage,400);
    assert.equal(e.observedHealing,50);
    assert.equal(e.otherAttacks,1);
    assert.equal(e.energy,20);
    assert.equal(e.volleyTicks,1);
    assert.equal(e.lastVolleyLoss,150);
    assert.equal(e.lossPerEnergy,7.5);
    const healed=step([unit('tank','red',1000)]);
    assert.equal(healed.contacts[0].effectiveness.netLoss,0);
    assert.equal(e.netLoss,150);
    assert.equal(r.engagement.totals.energy,20);
});
test('repeat visits separate attack cost from persistent damage, including shots at withdrawal',()=>{
    const tank=hits=>unit('tank','red',hits);
    step([tank(1000)]);
    step([tank(800)],[shot()]);
    const gone=step([],[shot()]);
    const absent=gone.recent[0].effectiveness;
    assert.equal(absent.status,'absent');
    assert.equal(absent.netLoss,null);
    assert.equal(absent.lastVolleyLoss,null);
    assert.equal(absent.lossPerEnergy,null);
    step([]);
    assert.equal(logReads,2);
    const returned=step([tank(1000)]);
    const e=returned.contacts[0].effectiveness;
    assert.equal(e.lastReturn.retainedLoss,0);
    assert.equal(e.lastReturn.changeSinceLastSeen,200);
    assert.equal(e.lastReturn.visitEnergy,20);
    assert.equal(e.lossPerEnergy,0);
    const second=step([],[shot()]);
    assert.equal(second.engagement.perContactTick,10);
    assert.equal(second.engagement.perElapsedTick,6);
    const again=step([tank(950)]).contacts[0].effectiveness;
    assert.equal(again.returns,2);
    assert.equal(again.energy,30);
    assert.equal(again.lastReturn.visitEnergy,10);
    assert.equal(again.lastReturn.retainedLoss,50);
    assert.equal(again.netLoss,50);
    assert.equal(e.returns,1);
});
test('spending splits attack, healing and repair, including targets outside contact records',()=>{
    snapshot.realm.home.towerIds=['tower','second','third'];
    step([unit('tank')]);
    const r=step([unit('tank')],[shot('tower','wall'),
        {event:EVENT_HEAL,objectId:'second',data:{targetId:'bee',amount:100}},
        {event:EVENT_REPAIR,objectId:'third',data:{targetId:'wall',energySpent:10}},
        shot('stranger','bee')]);
    const totals=r.engagement.totals;
    assert.equal(totals.energy,30);
    assert.equal(totals.unassignedShots,1);
    assert.equal(totals.attackEnergy,10);
    assert.equal(totals.healEnergy,10);
    assert.equal(totals.repairEnergy,10);
    assert.equal(r.contacts[0].effectiveness,undefined);
});
test('destruction requires an event and never credits the full kill to tower fire',()=>{
    step([unit('tank')]);
    const r=step([],[shot(),{event:EVENT_OBJECT_DESTROYED,objectId:'tank',data:{type:'creep'}}]);
    assert.equal(r.recent[0].effectiveness.status,'destroyed');
    assert.equal(r.recent[0].effectiveness.destroyedAt,10);
    assert.equal(r.recent[0].effectiveness.lossPerEnergy,null);
    assert.equal(r.engagement.totals.energy,10);
    for(let n=0;n<150;n++) step();
    assert.equal(step().engagement,null);
});
test('unreadable logs reset cost and damage baselines without assuming zero expenditure',()=>{
    step([unit('tank')]);
    step([unit('tank')],[shot()]);
    const unknown=step([unit('tank','visitor',900)],null);
    assert.equal(unknown.engagement,null);
    assert.equal(unknown.contacts[0].effectiveness,undefined);
    const fresh=step([unit('tank','visitor',700)],[shot()]);
    assert.equal(fresh.engagement.totals.energy,10);
    assert.equal(fresh.contacts[0].effectiveness.initialHits,900);
});
test('remote expenditure uses the previous tower roster and stays separate from home',()=>{
    const remote=snapshot.realm.remotes.R={observation:{...snapshot.realm.home,name:'R',
        towerIds:['remoteTower']},lastSeen:10};
    Game.rooms.R={...live,units:[unit('tank')]};
    const check=()=>{
        const r=security.assess(snapshot,Game.time);
        Game.time++;
        return r;
    };
    check();
    remote.observation.towerIds=[];
    Game.rooms.R.log=[shot('remoteTower')];
    const r=check();
    assert.equal(r.remotes.R.engagement.totals.energy,10);
    assert.equal(r.hive.engagement,null);
    remote.observation.visible=false;
    const missing=check().remotes.R;
    assert.equal(missing.engagement,null);
    assert.equal(missing.recent[0].effectiveness,undefined);
});
