const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../queen.season');

function snapshot(tick) {
    return {name:'A',threatSeverity:{tick,status:'clear'},
        assessment:{tick,complete:true,judgments:{threatSeverity:'clear',economicHealth:'surplus'},
            localShortfall:0,opportunity:{type:'storage',energy:30000}},
        independence:{tick,status:'independent',complete:true,reasons:[],supply:{economy:'centralized'},
            recovery:{starters:0,blocked:false,shortfall:0},replacements:{firstShortfall:null}},
        realm:{construction:{tick,complete:true,hive:{status:'idle',byType:{}},remotes:{}}}};
}
function review(tick, prior, change=()=>{}, interval=25) {
    const q=snapshot(tick);
    change(q);
    return assess(q,tick,prior,interval);
}
function through(start,end,prior,change) {
    for (let t=start;t<=end;t+=25) prior=review(t,prior,change);
    return prior;
}
const build = q => {
    q.realm.construction.hive={status:'building',byType:{storage:{sites:1,lastWorked:q.assessment.tick-1}}};
};
const collapse = q => {
    q.independence.status='fragile';
    q.independence.reasons=['noLocalChain'];
};
const starter = q => {
    collapse(q);
    q.independence.recovery.starters=1;
};
const siege = q => {
    q.threatSeverity.status='critical';
    q.assessment.complete=false;
};

test('a postponed project and imperial capture leave an independent Queen in Fall',()=>{
    const q=snapshot(40);
    q.developmentPotential={tick:40,status:'deferred',holds:['imperialCapture']};
    q.assessment.judgments.imperialCapacity='noSurplus';
    const before=JSON.stringify(q);
    const s=assess(q,40);
    assert.equal(s.current,'fall');
    assert.equal(s.objective,'Computational efficiency');
    assert.equal(s.enteredBecause,'computationalEfficiency');
    assert.equal(s.since,40);
    assert.equal(JSON.stringify(q),before);
    assert.equal(review(100000,s).since,40);
});

test('Fall requires a sustainable economy and keeps the accepted objective during a hold',()=>{
    const summer=review(0,undefined,build);
    const pending=through(25,250,summer);
    for (const health of ['deficit','strained']) {
        const held=review(275,pending,q=>q.assessment.judgments.economicHealth=health);
        assert.equal(held.reason,'economyUnsettled');
        assert.equal(held.current,'summer');
        assert.equal(held.objective,'Economic expansion');
        assert.equal(review(300,held).proposedSince,300);
    }
    const fall=review(275,pending,q=>q.assessment.judgments.economicHealth='balanced');
    assert.equal(fall.current,'fall');
    assert.equal(review(300,fall,q=>q.assessment.complete=false).objective,'Computational efficiency');
});

test('a reset alone supplies no Spring evidence, while bootstrap can precede history',()=>{
    const incomplete=q=>{q.assessment.complete=false;};
    assert.equal(review(0,undefined,incomplete).current,null);
    const spring=review(10,undefined,q=>{starter(q);incomplete(q);});
    assert.equal(spring.current,'spring');
    const mature=review(35,spring,q=>{q.realm.home={storage:'vault'};});
    assert.equal(mature.current,'summer');
    assert.equal(mature.previous,'spring');
    assert.equal(mature.established,true);
    const reset=review(60,JSON.parse(JSON.stringify(mature)),incomplete);
    assert.equal(reset.current,'summer');
    assert.equal(reset.proposed,null);
    assert.equal(reset.since,35);
});

test('Summer takes 100 ticks to enter and 250 to leave, and starts can be interrupted',()=>{
    const fall=review(0);
    const early=through(25,100,fall,build);
    assert.equal(early.current,'fall');
    assert.equal(early.objective,'Computational efficiency');
    assert.equal(early.proposed,'summer');
    assert.equal(review(125,early).current,'fall');
    const summer=review(125,early,build);
    assert.equal(summer.current,'summer');
    assert.equal(summer.enteredBecause,'storageConstruction');
    assert.equal(summer.objective,'Economic expansion');
    const pending=through(150,375,summer);
    assert.equal(pending.current,'summer');
    assert.equal(review(400,pending).current,'fall');
    assert.equal(review(400,pending,build).current,'summer');
});

test('missing, stale, or widely spaced evidence never completes a pending transition',()=>{
    const pending=through(25,100,review(0),build);
    for (const change of [q=>q.assessment.tick--,q=>q.assessment.complete=false,
        q=>q.realm.construction.tick--,q=>q.realm.construction.complete=false,q=>delete q.independence]) {
        const s=review(125,pending,q=>{build(q);change(q);});
        assert.equal(s.proposed,null);
        assert.equal(review(150,s,build).current,'fall');
    }
    assert.equal(review(500,pending,build).proposedSince,500);
    const slow=review(100,review(0),build,100);
    assert.equal(review(200,slow,build,100).current,'summer');
});

test('active major work is distinct from routine roads, idle sites and unrelated activity',()=>{
    for (const [type,sites,age,status,expected] of [
        ['road',1,1,'building','fall'],['road',5,1,'building','summer'],
        ['extension',2,1,'building','summer'],['tower',1,1,'stalled','fall'],
        ['storage',1,101,'building','fall'],['container',1,1,'building','fall']]) {
        const r=review(120,undefined,q=>{
            q.realm.construction.hive={status,byType:{[type]:{sites,lastWorked:120-age}}};
        });
        assert.equal(r.current,expected,type);
    }
    const remote=review(120,undefined,q=>{
        q.realm.construction.remotes.R={work:{status:'building',byType:{container:{sites:1,lastWorked:119}}}};
    });
    assert.equal(remote.current,'summer');
    assert.equal(remote.enteredRoom,'R');
});

test('a critical threat overrides missing data and an existing proposal, recovery takes 250 ticks',()=>{
    const pending=review(25,review(0),collapse);
    assert.equal(pending.current,'fall');
    assert.equal(pending.proposed,'winter');
    const winter=review(26,pending,q=>{siege(q);delete q.independence;delete q.assessment;});
    assert.equal(winter.current,'winter');
    assert.equal(winter.since,26);
    const early=through(51,276,winter);
    assert.equal(early.current,'winter');
    assert.equal(review(301,early).current,'fall');
    assert.equal(review(301,early,siege).current,'winter');
    assert.equal(through(51,301,winter,starter).current,'spring');
    assert.equal(through(51,301,winter,build).current,'summer');
});

test('established supply failure requires 50 ticks but uncovered downgrade and blocked recovery are immediate',()=>{
    const fall=review(0);
    const pending=through(25,50,fall,collapse);
    assert.equal(pending.current,'fall');
    assert.equal(review(75,pending,collapse).current,'winter');
    assert.equal(review(75,pending).current,'fall');
    assert.equal(review(1,fall,q=>q.independence.recovery.blocked=true).current,'winter');
    assert.equal(review(1,fall,q=>q.independence.reasons=['downgradeSoon','controllerUncovered']).current,'winter');
    const unfunded=q=>{
        q.independence.replacements.firstShortfall={dueIn:50};
        q.assessment.judgments.economicHealth='strained';
    };
    assert.equal(through(25,75,fall,unfunded).current,'winter');
});

test('a funded temporary deficit can support Summer, but never masks a second operational risk',()=>{
    const growth=q=>{
        build(q);
        q.independence.status='fragile';
        q.independence.reasons=['unsustainableReplacements'];
        q.assessment.judgments.economicHealth='deficit';
    };
    assert.equal(through(25,125,review(0),growth).current,'summer');
    assert.equal(through(25,125,review(0),q=>{
        growth(q);
        q.independence.reasons.push('replacementShortfall');
    }).current,'fall');
});

test('opening empty Storage starts Summer before route evidence, unless survival intervenes',()=>{
    const direct=q=>{q.independence.supply.economy='direct';build(q);};
    const spring=through(0,600,undefined,direct);
    assert.equal(spring.current,'spring');
    const opening=q=>{
        q.realm.home={storage:'vault',storedEnergy:0};
        delete q.independence;
        delete q.assessment;
    };
    const summer=review(601,spring,opening);
    assert.equal(summer.enteredBecause,'storageOnline');
    assert.equal(summer.current,'summer');
    assert.equal(review(601,spring,q=>{siege(q);opening(q);}).current,'winter');
    const transition=through(625,1200,summer,q=>{q.independence.supply.economy='transitioning';});
    assert.equal(transition.current,'summer');
    assert.equal(through(1225,1475,transition).current,'fall');
});

test('quiet Storage does not erase maturity',()=>{
    const quiet=q=>{q.independence.supply.economy='transitioning';};
    const fall=review(0);
    const held=through(25,600,fall,quiet);
    assert.equal(held.current,'fall');
    assert.equal(held.proposed,null);
    assert.equal(held.reason,'storageFlowUnverified');
    const lost=through(625,725,held,q=>{q.independence.supply.economy='direct';});
    assert.equal(lost.current,'spring');
    assert.equal(review(726,lost,siege).current,'winter');
});
