const test = require('node:test');
const assert = require('node:assert/strict');
const {mapSupply} = require('../tools.logistics.js');
Object.assign(global,{STRUCTURE_CONTAINER:'container',STRUCTURE_TOWER:'tower',STRUCTURE_SPAWN:'spawn',
    STRUCTURE_EXTENSION:'extension',ENERGY_DECAY:1000});
function room(name, id) {
    return {name,visible:true,sources:[{id,x:10,y:10}],assets:[],sites:[],drops:[],controllerId:'controller'};
}
function queen() {
    return {realm:{home:room('A','s'),remotes:{}},colony:{
        miner:{role:'harvester',source:'s',room:'A',x:11,y:11},
        carrier:{role:'worker',source:'s',room:'A',energy:35,deliveryTarget:'spawn'}
    }};
}
const box = (free=0) => ({id:'c',type:'container',x:11,y:11,energy:2000-free,free});

test('ordinary ground harvesting and a site are separate from a completed container',()=>{
    const q=queen(), home=q.realm.home;
    home.drops=[{id:'p',energy:1097,x:11,y:11},{id:'other',energy:50,x:20,y:20},
        {id:'mineral',energy:0,x:10,y:11}];
    const first=mapSupply(q,10);
    const source=first.sources.s;
    assert.equal(source.state,'ground');
    assert.equal(source.groundEnergy,1097);
    assert.equal(source.decayEstimate,2);
    assert.equal(source.positions.miner,'ground');
    assert.deepEqual(first.pickups.other.sources,[]);
    assert.equal(first.pickups.mineral,undefined);
    home.sites=[{id:'site',type:'container',my:true,x:11,y:11,progress:30,total:5000}];
    const second=mapSupply(q,11);
    assert.equal(second.sources.s.state,'building');
    assert.equal(second.pickups.site.progress,30);
    assert.equal(second.sources.s.positions.miner,'onSite');
    assert.deepEqual(second.sources.s.overflowTiles,[]);
    home.assets=[box(50)];
    home.sites=[];
    const third=mapSupply(q,12).sources.s;
    assert.equal(third.state,'container');
    assert.equal(third.positions.miner,'onContainer');
    assert.deepEqual(third.overflowTiles,[]);
    assert.equal(source.state,'ground');
});

test('full containers, co-located piles and Harvester positions are independent evidence',()=>{
    const q=queen(), home=q.realm.home;
    home.assets=[box()];
    q.colony.miner.y=10;
    home.drops=[{id:'drop',x:11,y:10,energy:50}];
    const a=mapSupply(q,20).sources.s;
    assert.equal(a.state,'full');
    assert.equal(a.positions.miner,'offContainer');
    assert.deepEqual(a.overflowTiles,[]);
    home.drops[0].y=11;
    assert.deepEqual(mapSupply(q,21).sources.s.overflowTiles,['c']);
    home.assets=[];
    assert.deepEqual(mapSupply(q,22).sources.s.removedContainers,['c']);
    assert.deepEqual(mapSupply(q,23).sources.s.removedContainers,[]);
    home.assets=[box()];
    mapSupply(q,24);
    home.assets=[];
    assert.deepEqual(mapSupply(q,26).sources.s.removedContainers,[]);
});

test('shared pickups link to both sources without attributing stock or decay twice',()=>{
    const q=queen(), home=q.realm.home;
    home.sources.push({id:'second',x:12,y:11});
    home.assets=[box()];
    home.drops=[{id:'pile',x:11,y:11,energy:1200}];
    const map=mapSupply(q,30);
    assert.deepEqual(map.pickups.c.sources,['s','second']);
    assert.equal(map.pickups.pile.decayEstimate,2);
    for (const route of Object.values(map.sources)) {
        assert.deepEqual(route.shared,['c','pile']);
        assert.equal(route.decayEstimate,0);
        assert.equal(route.groundEnergy,0);
    }
    assert.deepEqual(map.sources.second.harvesters,[]);
});

test('remote routes follow assignments in transit and skip conflicting, owned and unseen rooms',()=>{
    const q=queen();
    const remote=q.realm.remotes.R={observation:room('R','r'),lastSeen:40};
    remote.observation.assets=[box()];
    q.scoutedRooms={X:{observation:room('X','x')}};
    q.colony.h={role:'remoteWorker',room:'W',remoteRoom:'R',source:'r',energy:50};
    q.colony.wrong={role:'worker',room:'A',source:'r'};
    const first=mapSupply(q,40);
    assert.deepEqual(first.sources.r.haulers,['h']);
    assert.equal(first.carriers.h.room,'W');
    assert.equal(first.rooms.X,undefined);
    assert.equal(first.unresolved.wrong.reason,'unknownSource');
    remote.observation={name:'R',visible:false};
    const unseen=mapSupply(q,41);
    assert.equal(unseen.rooms.R.sources,null);
    assert.equal(unseen.rooms.R.lastSeen,40);
    assert.equal(unseen.unresolved.h.reason,'unseen');
    assert.equal(unseen.sources.r,undefined);
    remote.observation=room('R','r');
    assert.deepEqual(mapSupply(q,42).sources.r.removedContainers,[]);
    remote.conflict=true;
    assert.equal(mapSupply(q,43).unresolved.h.reason,'conflict');
    remote.conflict=false;
    remote.observation.owner='other';
    assert.equal(mapSupply(q,44).unresolved.h.reason,'owned');
});

test('maps direct refill, storage, distribution and consumers without issuing orders',()=>{
    const q=queen(),home=q.realm.home;
    home.storage='store';
    home.assets=[{id:'store',type:'storage',my:true,free:100},
        {id:'spawn',type:'spawn',my:true},{id:'enemy',type:'tower',my:false}];
    q.colony.c={role:'collector',source:'s'};
    q.colony.d={role:'drone'};
    q.colony.u={role:'upgrader'};
    q.colony.start={role:'starter'};
    q.colony.build={role:'carpenter'};
    const original=JSON.stringify(q);
    const map=mapSupply(q,50);
    assert.equal(JSON.stringify(q),original);
    assert.equal(map.carriers.c.destination,'store');
    assert.equal(map.carriers.d.from,'store');
    assert.equal(map.carriers.d.destination,'refill');
    assert.equal(map.carriers.carrier.deliveryTarget,'spawn');
    assert.deepEqual(map.sinks.refill,['spawn']);
    assert.deepEqual(map.sinks.upgraders,['u']);
    assert.deepEqual(map.sinks.starters,['start']);
    assert.deepEqual(map.sinks.carpenters,['build']);
    home.assets[0].free=0;
    assert.equal(mapSupply(q,51).carriers.c.destination,'refill');
});

test('exclusive stock streaks break on empty, skipped or ambiguous observations',()=>{
    const q=queen(),home=q.realm.home;
    home.assets=[box(100)];
    home.drops=[{id:'d',x:11,y:11,energy:10}];
    const stock=t=>mapSupply(q,t).sources.s;
    assert.equal(stock(60).pickupEnergy,1910);
    assert.equal(stock(61).stockedTicks,2);
    assert.equal(stock(61).stockedTicks,2);
    assert.equal(stock(63).stockedTicks,1);
    home.drops=[];
    home.assets=[box(2000)];
    assert.equal(stock(64).stockedTicks,0);
    home.assets=[box()];
    home.sources.push({id:'other',x:12,y:12});
    assert.equal(stock(65).pickupEnergy,null);
    home.sources.pop();
    assert.equal(stock(66).stockedTicks,1);
    delete home.assets[0].energy;
    assert.equal(stock(67).pickupEnergy,null);
});
