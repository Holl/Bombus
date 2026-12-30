const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../queen.assessment');
const tick = 30;
function queen() {
    return {name:'A',
        independence:{tick,status:'independent',complete:true},
        economicHealth:{tick,status:'surplus'},
        resilience:{tick,status:'buffered'},
        threatSeverity:{tick,status:'clear',complete:true},
        developmentPotential:{tick,status:'ready',underway:[],
            best:{room:'A',type:'tower',energy:5000}},
        imperialCapacity:{tick,status:'available',localShortfall:0}};
}

test('a stable Realm can have a project, spare capacity and no active construction',()=>{
    const q=queen(), before=JSON.stringify(q);
    const r=assess(q,tick);
    assert.equal(r.status,'stable');
    assert.equal(r.complete,true);
    assert.deepEqual(r.judgments,{independence:'independent',economicHealth:'surplus',
        resilience:'buffered',threatSeverity:'clear',developmentPotential:'ready',imperialCapacity:'available'});
    assert.deepEqual(r.concerns,[]);
    assert.deepEqual(r.opportunity,q.developmentPotential.best);
    assert.deepEqual(r.building,[]);
    assert.equal(Object.hasOwn(r,'season'),false);
    assert.equal(JSON.stringify(q),before);
    assert.notEqual(r.opportunity,q.developmentPotential.best);
});

test('only measured progress counts as building, even while other projects wait',()=>{
    const q=queen();
    q.developmentPotential={tick,status:'deferred',holds:['imperialCapture'],
        underway:[{room:'A',status:'stalled'},{room:'B',status:'building'},{room:'C',status:'observing'}]};
    const r=assess(q,tick);
    assert.deepEqual(r.building,['B']);
    assert.equal(r.opportunity,null);
    assert.equal(r.status,'stable');
});

test('a missed or unrecognized judgment prevents a clean bill of health',()=>{
    const q=queen();
    delete q.resilience;
    q.independence.status='unknown';
    q.economicHealth.status='unexpected';
    q.threatSeverity.complete=false;
    q.developmentPotential.tick--;
    q.imperialCapacity={tick:tick-1,status:'review',localShortfall:500};
    const r=assess(q,tick);
    assert.equal(r.status,'unknown');
    assert.equal(r.complete,false);
    assert.deepEqual(r.gaps,{independence:'unknown',economicHealth:'unknown',resilience:'missing',
        threatSeverity:'partial',developmentPotential:'stale',imperialCapacity:'stale'});
    assert.equal(r.localShortfall,null);
    assert.equal(r.opportunity,null);
    assert.equal(r.building,null);
});

test('known concerns survive missing evidence and keep their individual reasons',()=>{
    const q=queen();
    q.independence={tick,status:'fragile',complete:false,reasons:['downgradeSoon']};
    q.threatSeverity={tick,status:'critical',complete:false,reasons:['projectedLoss']};
    delete q.economicHealth;
    const r=assess(q,tick);
    assert.equal(r.status,'critical');
    assert.equal(r.complete,false);
    assert.equal(r.gaps.independence,'partial');
    assert.equal(r.gaps.threatSeverity,'partial');
    assert.equal(r.concerns.length,2);
    assert.deepEqual(r.concerns.find(c=>c.level==='critical').evidence,['projectedLoss']);
    q.threatSeverity.tick--;
    assert.equal(assess(q,tick).status,'atRisk');
});

test('a hypothetical interruption, a deficit and a visitor warrant watching',()=>{
    for(const [key,status] of Object.entries({resilience:'exposed',economicHealth:'deficit',
        threatSeverity:'watch',imperialCapacity:'review'})) {
        const q=queen();
        q[key].status=status;
        assert.equal(assess(q,tick).status,'watch',key);
    }
    for(const [key,status] of Object.entries({independence:'dependent',economicHealth:'strained',
        threatSeverity:'serious'})) {
        const q=queen();
        q[key].status=status;
        assert.equal(assess(q,tick).status,'atRisk',key);
    }
});

test('actual local need is distinct from the contribution floor and survives partial coverage',()=>{
    const q=queen();
    q.imperialCapacity={tick,status:'noSurplus',localShortfall:0,floorGap:49000};
    assert.equal(assess(q,tick).status,'stable');
    q.imperialCapacity={tick,status:'unknown',localShortfall:220};
    const r=assess(q,tick);
    assert.equal(r.status,'atRisk');
    assert.equal(r.complete,false);
    assert.equal(r.localShortfall,220);
    assert.equal(r.concerns[0].reason,'localShortfall');
});
