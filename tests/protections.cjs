const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {assess,evaluate} = require('../queen.protections');

const record = {home:'A',status:'active',lastSeen:100,reign:2};
const snapshot = () => ({name:'A',priorityCandidates:{queen:'A',tick:100,items:[]}});
const option = (kind,impacts) => ({queen:'A',tick:100,kind,impacts});
const viable = {sovereignty:'preserved',recovery:'preserved'};
const order = {issuer:'empress',type:'sacrificeHive',home:'A',reign:2,status:'active',issuedAt:99,expiresAt:101};
const sacrifice = option('sacrificeHive');

test('six safeguards and three preferences start unverified on a quiet tick',()=>{
    const r = assess(snapshot(),100,record);
    assert.equal(r.reign,2);
    assert.deepEqual(Object.values(r.findings).map(f=>f.strength),[
        'inviolable','inviolable','protected','protected','protected','protected','preferred','preferred','preferred']);
    for (const finding of Object.values(r.findings)) {
        assert.equal(finding.status,'unknown');
        assert.deepEqual(finding.evidence,[]);
    }
});

test('current evidence is independent, scoped and preserves the strongest warning',()=>{
    const q = snapshot();
    q.priorityCandidates.items.push({objective:'protectRealm',id:'protectRealm/R',urgency:'critical',
        reasons:['projectedBreach'],deadline:105,consequence:{basis:'criticalThreat'}});
    q.contention = {queen:'A',tick:100,answers:[
        {resource:'infrastructure',counselor:'security',status:'atRisk',reason:'towerSupportDelaysLoss',objectives:['protectRealm/R']},
        {resource:'energy',counselor:'economist',status:'shortfall',reason:'pledgeBackingGap',objectives:['funding']},
        {resource:'workforce',status:'unknown'}]};
    const original = JSON.stringify(q);
    const r = assess(q,100,record);
    assert.equal(JSON.stringify(q),original);
    assert.equal(r.findings.security.status,'atRisk');
    assert.equal(r.findings.security.evidence.length,2);
    assert.equal(r.findings.imperialFidelity.status,'atRisk');
    assert.equal(r.findings.continuity.status,'unknown');
    q.priorityCandidates.items[0].reasons.length = 0;
    assert.deepEqual(r.findings.security.evidence[0].reasons,['projectedBreach']);
    q.contention.tick--;
    assert.equal(assess(q,100,record).findings.imperialFidelity.status,'unknown');
    q.contention.tick++;
    q.contention.queen = 'B';
    assert.equal(assess(q,100,record).findings.imperialFidelity.status,'unknown');
    assert.equal(assess(q,101,record),null);
    q.priorityCandidates.queen = 'B';
    assert.equal(assess(q,100,record),null);
});

test('limited exposure is discretionary only with a viable recovery path and continued sovereignty',()=>{
    const r = assess(snapshot(),100,record);
    function risk(impacts) { return evaluate(r,option('limitedRisk',impacts),100); }
    assert.equal(risk({...viable,security:'exposed'}).status,'allowed');
    assert.equal(risk({sovereignty:'preserved',security:'exposed'}).status,'unknown');
    assert.equal(risk({...viable,recovery:'lost'}).status,'blocked');
    assert.equal(risk({...viable,sovereignty:'lost'}).status,'blocked');
    assert.equal(risk({...viable,imperialFidelity:'exposed'}).status,'conditional');
    assert.equal(risk({...viable,security:'lost'}).status,'conditional');
    assert.equal(risk({...viable,continuity:'unknown'}).status,'unknown');
    assert.equal(evaluate(r,option('ordinary',{...viable,discretionaryReserve:'exposed'}),100).status,'allowed');
    assert.equal(evaluate(r,option('ordinary',{...viable,security:'exposed'}),100).status,'conditional');
});

test('only an explicit current Empress order for this Hive and reign meets the sacrifice requirement',()=>{
    const r = assess(snapshot(),100,record);
    const self = {...sacrifice,order,category:'imperial',emergency:true};
    assert.equal(evaluate(r,self,100).status,'blocked');
    for (const change of [{issuer:'queen'},{type:'war'},{type:'capture'},{type:'sack'},
        {home:'B'},{reign:1},{status:'revoked'},{issuedAt:101},{expiresAt:100},{expiresAt:undefined}]) {
        assert.equal(evaluate(r,sacrifice,100,{...order,...change}).status,'blocked');
    }
    assert.equal(evaluate(r,sacrifice,100,order).status,'allowed');
    assert.equal(evaluate(r,sacrifice,101,order).status,'unknown');
    assert.equal(evaluate(r,{...sacrifice,queen:'B'},100,order).status,'unknown');
    assert.equal(evaluate(r,option('ordinary',{...viable,sovereignty:'lost'}),100,order).status,'blocked');
    for (const change of [{lastSeen:99},{status:'deferred'},{home:'B'}]) {
        const inactive = assess(snapshot(),100,{...record,...change});
        assert.equal(evaluate(inactive,sacrifice,100,order).status,'blocked');
    }
});

test('a scoped directive can cost local services, defense, reserves and Bees while preserving survival',()=>{
    const r = assess(snapshot(),100,record);
    const directive = {...order,type:'directive',id:'reinforce'};
    const response = {...option('directive',{...viable,continuity:'lost',security:'lost',
        solvency:'exposed',discretionaryReserve:'lost'}),directiveId:'reinforce',beeLosses:40};
    const before = JSON.stringify([r,response,directive]);
    assert.equal(evaluate(r,response,100,directive).reason,'imperialPrecedence');
    for (const patch of [{type:'request'},{type:'sacrificeHive'},{home:'B'},{reign:1},{id:'another'},
        {issuer:'queen'},{status:'withdrawn'},{issuedAt:101},{expiresAt:100}]) {
        assert.equal(evaluate(r,response,100,{...directive,...patch}).status,'blocked');
    }
    assert.equal(evaluate(r,{...response,order:directive},100).status,'blocked');
    assert.equal(evaluate(r,{...response,kind:'ordinary',category:'imperial'},100,directive).status,'conditional');
    for (const key of ['sovereignty','recovery']) {
        const impacts = {...response.impacts,[key]:'lost'};
        assert.equal(evaluate(r,{...response,impacts},100,directive).status,'blocked');
        impacts[key]='exposed';
        assert.equal(evaluate(r,{...response,impacts},100,directive).status,'unknown');
    }
    assert.equal(evaluate(r,sacrifice,100,directive).status,'blocked');
    assert.equal(evaluate(r,{...response,impacts:{...viable,imperialFidelity:'exposed'}},100,directive).reason,
        'conflictingImperialObligations');
    assert.equal(JSON.stringify([r,response,directive]),before);
});

test('Bee losses have no independent veto, while a destroyed restart path remains inviolable',()=>{
    const r = assess(snapshot(),100,record);
    const losses = {...option('ordinary',viable),beeLosses:100};
    assert.equal(evaluate(r,losses,100).status,'allowed');
    assert.equal(evaluate(r,{...losses,beeLosses:-1},100).status,'unknown');
    assert.equal(evaluate(r,{...losses,impacts:{...viable,recovery:'lost'}},100).status,'blocked');
});
