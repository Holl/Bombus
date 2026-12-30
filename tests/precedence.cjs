const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {open} = require('queen.deliberation');
const {analyze} = require('queen.relationships');
const record = {home:'A',status:'active',lastSeen:100,reign:2,priorities:[]};
const scope = {queen:'A',tick:100};
const objective = (name,category,room='A') => ({
    id:name+'/'+room,objective:name,category,urgency:'moderate',deadline:null,subject:{room},resources:[],reasons:[]
});
const message = (target,type='directive') => ({issuer:'empress',type,id:'order-'+target.id,
    objectiveId:target.id,status:'active',home:'A',reign:2,issuedAt:99,expiresAt:101});
function hive(items) {
    const candidates = {...scope,complete:true,items};
    candidates.relationships = analyze(candidates);
    // Isolate precedence from the earlier interference test.
    candidates.relationships.incompatible.push({reason:'opposingIntentions',objectives:items.map(i=>i.id)});
    return {name:'A',priorityCandidates:candidates,protections:{...scope,reign:2,findings:{},emergencies:[]}};
}
const inspect = (q,orders) => open(q,100,record,orders).competition[0].precedence;

test('a shared Starter makes the Queen weigh survival against routine continuity without issuing orders',()=>{
    const supply=objective('restoreLocalSupply','continuity');
    const controller=objective('protectController','survival');
    supply.resources=controller.resources=['workforce'];
    supply.reasons=['noLocalChain'];
    const q=hive([supply,controller]);
    const links=q.priorityCandidates.relationships;
    links.incompatible=[];
    q.contention={...scope,answers:[{...links.questions[0],status:'shortfall',reason:'sameStarterNeededTwice'}]};
    const before=JSON.stringify(q);
    const r=open(q,100,record);
    assert.deepEqual(r.competition[0].precedence,{status:'preferred',reason:'preserveHive',leading:[controller.id]});
    assert.ok(r.items.every(i=>i.recommendation===null));
    assert.equal(JSON.stringify(q),before);
    q.protections.emergencies=[{reason:'localSupplyInterrupted',capability:'recovery'}];
    assert.equal(inspect(q).status,'tied');
    assert.equal(r.items[0].authority.category,'continuity');
    q.contention.tick--;
    assert.equal(inspect(q),undefined);
    q.contention.tick++;
    for (const status of ['covered','shared','atRisk','unknown']) {
        q.contention.answers[0].status=status;
        assert.equal(inspect(q),undefined);
    }
});

test('directives and requests carry different weight, with survival above both',()=>{
    const worker=objective('staffHive','continuity');
    const aid=objective('assistQueen','development');
    const mission=objective('supplyFront','prosperity');
    const q=hive([worker,aid,mission]);
    const request=message(aid,'request');
    const directive=message(mission);
    assert.deepEqual(inspect(q,[request]),{status:'preferred',reason:'negotiableRequest',leading:[aid.id]});
    assert.deepEqual(inspect(q,[request,directive]),{status:'preferred',reason:'imperialObligation',leading:[mission.id]});
    assert.equal(inspect(q,[message(aid),directive]).status,'refer');
    worker.category='survival';
    assert.deepEqual(inspect(q,[message(aid),directive]).leading,[worker.id]);
});

test('expired, embedded, unrelated and extraordinary orders do not grant ordinary imperial authority',()=>{
    const local=objective('maintenance','continuity');
    const aid=objective('sendHelp','development');
    const q=hive([local,aid]);
    const order=message(aid);
    aid.order=order;
    q.imperialOrder=order;
    for (const patch of [{type:'sacrificeHive'},{type:'war'},{issuer:'queen'},{id:''},{issuedAt:101},
        {expiresAt:100},{reign:1},{home:'B'},{status:'revoked'},{objectiveId:'other'}]) {
        assert.deepEqual(inspect(q,[{...order,...patch}]).leading,[local.id]);
    }
    aid.category='imperial';
    assert.equal(inspect(q).status,'unknown');
});

test('the Queen refers incompatible binding duties and leaves their authority intact',()=>{
    const first=objective('supportFront','imperial'), second=objective('sendRelief','imperial');
    const q=hive([first,second]);
    const orders=[message(first),message(second)];
    const judge=()=>open(q,100,record,orders).competition[0].judgment;
    assert.equal(judge().status,'refer');
    assert.deepEqual(judge().leading,[first.id,second.id]);
    orders[1].expiresAt=100;
    assert.equal(judge().status,'unresolved');
    assert.deepEqual(judge().leading,[]);
    second.category='survival';
    assert.deepEqual(judge().leading,[second.id]);
    assert.equal(judge().reason,'preserveHive');
    second.category='continuity';
    assert.deepEqual(judge().leading,[first.id]);
    assert.equal(judge().reason,'imperialObligation');
});
