const test=require('node:test');
const assert=require('node:assert/strict');
process.env.NODE_PATH=require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open}=require('queen.deliberation');
const {analyze}=require('queen.relationships');
const tick=100;
const record={home:'A',status:'active',lastSeen:tick,reign:2,priorities:[]};
const read=(q,messages)=>open(q,tick,record,messages);
function hive() {
    const review={tick,queen:'A',complete:true,items:[{objective:'improveLargerBodies',id:'build',
        category:'development',subject:{room:'A'},resources:[],reasons:['extensionOpportunity']}]};
    review.relationships=analyze(review);
    return {name:'A',priorityCandidates:review,protections:{tick,queen:'A',reign:2,findings:{
        solvency:{status:'secure',details:{localLimit:250000}},
        discretionaryReserve:{details:{remaining:300000,floor:50000}},
        imperialFidelity:{status:'secure',details:{committed:2000}}}},
        logistics:{tick,queen:'A',sinks:{storage:'S',storageFree:500000}},
        imperialCapacity:{tick,offer:3000,alternative:{room:'A',type:'extension',energy:8000,offerAfterCost:0}},
        developmentPotential:{tick,status:'ready',best:{type:'extension',status:'ready',benefit:'largerBodies',
            room:'A',energy:8000,gain:{spawnEnergy:200},workTicks:300}}};
}
const compare=q=>read(q).items[0].preservation;
test('a lone project competes with saving even far above the preferred reserve',()=>{
    const q=hive(), before=JSON.stringify(q), r=read(q);
    assert.deepEqual(r.items[0].preservation,{status:'retain',reason:'preserveFlexibility',
        energyKept:8000,remainingAfter:292000,limitAfter:242000,floorGapAfter:0,offerKept:3000});
    assert.equal(r.items[0].recommendation,null);
    assert.equal(JSON.stringify(q),before);
});
test('funding risks and imperial holds outweigh Storage pressure',()=>{
    const q=hive(), f=q.protections.findings;
    q.logistics.sinks.storageFree=0;
    q.economicHealth={tick,status:'deficit'};
    assert.equal(compare(q).reason,'unfavorableOutlook');
    q.economicHealth.tick--;
    q.threatSeverity={tick,status:'serious'};
    assert.equal(compare(q).reason,'defensiveReadiness');
    q.threatSeverity.tick--;
    q.developmentPotential.holds=['imperialCapture'];
    assert.equal(compare(q).reason,'imperialCampaign');
    f.imperialFidelity.status='strained';
    assert.equal(compare(q).reason,'pledgesUnderReview');
    f.solvency.status='strained';
    assert.equal(compare(q).reason,'fundingUnderPressure');
});
