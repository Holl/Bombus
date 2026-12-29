const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const security = require('queen.security');
Object.assign(global,{STRUCTURE_TOWER:"tower",FIND_HOSTILE_CREEPS:1,FIND_HOSTILE_POWER_CREEPS:2,FIND_MY_STRUCTURES:3,
    EVENT_ATTACK:1,EVENT_HEAL:6,EVENT_ATTACK_CONTROLLER:4,EVENT_ATTACK_TYPE_HIT_BACK:5});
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
