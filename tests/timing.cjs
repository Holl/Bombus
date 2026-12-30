const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open} = require('queen.deliberation');
const {analyze} = require('queen.relationships');
const {assess} = require('queen.contention');
global.OK=0;
global.CREEP_SPAWN_TIME=3;
const record={home:'A',reign:1,lastSeen:100,status:'active',priorities:[]};
const job=(name,startIn,spawnTicks,latestStart,spawn='One')=>({
    name,spawn,startIn,spawnTicks,latestStart,slack:latestStart-startIn,cost:500,spawnOnly:false
});
function hive(replacements) {
    const items=replacements.filter(j=>j.name!=='Other').map(j=>({
        id:'replace/'+j.name,objective:'preserveEssentialService',subject:{room:'A',bee:j.name},
        category:j.name==='Defender'?'survival':'continuity',urgency:'critical',
        reasons:['replacementRisk'],deadline:100+Math.max(0,j.latestStart),resources:['spawn']
    }));
    const review={tick:100,queen:'A',complete:true,items};
    review.relationships=analyze(review);
    const q={name:'A',priorityCandidates:review,lifecycle:{tick:100,replacements,
        spawnAvailability:[{name:'One',free:0},{name:'Two',free:0}],unknownLifetime:[],unassessed:[]},
        protections:{tick:100,queen:'A',reign:1,findings:{recovery:{details:{ready:900,spent:0}}}}};
    q.contention=assess(q,100);
    return q;
}
const review=q=>open(q,100,record);
const timing=q=>review(q).competition[0].timing;

test('a lower priority job can go first without changing the leading responsibility',()=>{
    const q=hive([job('Defender',0,30,25),job('Harvester',30,15,5)]);
    const before=JSON.stringify(q);
    const r=review(q);
    const group=r.competition[0];
    assert.deepEqual(group.precedence.leading,['replace/Defender']);
    assert.equal(group.timing.reason,'reorderToMeetDeadlines');
    assert.equal(group.consequence.status,'avoidable');
    assert.deepEqual(group.consequence.leading,[]);
    assert.deepEqual(group.timing.starts.map(j=>[j.bee,j.startIn,j.slack]),[['Harvester',0,5],['Defender',15,10]]);
    assert.equal(r.items[1].timing.slack,-25);
    assert.equal(r.items[1].feasibility.status,'blocked');
    assert.ok(r.items.every(i=>i.recommendation===null));
    assert.equal(JSON.stringify(q),before);
});

test('two free Spawns still share a single start, including a start accepted this tick',()=>{
    const q=hive([job('a',0,3,0),job('b',1,6,0,'Two')]);
    assert.equal(timing(q).status,'conflict');
    assert.ok(timing(q).plans.every(p=>p.starts[1].startIn===1));
    q.spawnAttempts=[{name:'new',spawn:'One',parts:4,code:0}];
    assert.deepEqual(timing(q).plans[1].starts.map(s=>s.startIn),[1,12]);
    q.spawnAttempts[0].code=-6;
    assert.equal(timing(q).plans[1].starts[0].startIn,0);
});

test('larger groups test at most two orders and leave the original schedule untouched',()=>{
    const q=hive([job('A',0,30,5),job('B',30,3,6),job('C',33,3,7)]);
    const before=JSON.stringify(q.lifecycle);
    const result=timing(q);
    assert.equal(result.plans.length,2);
    assert.deepEqual(result.plans[1].starts.map(s=>s.bee),['B','C','A']);
    assert.equal(result.status,'conflict');
    assert.equal(JSON.stringify(q.lifecycle),before);
});
