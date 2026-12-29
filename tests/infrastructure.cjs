const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname, '..');
require('node:module').Module._initPaths();
const architect = require('queen.architect');
const {mapSupply} = require('tools.logistics');
Object.assign(global, {STRUCTURE_CONTAINER:'container',STRUCTURE_ROAD:'road',
    STRUCTURE_SPAWN:'spawn', STRUCTURE_EXTENSION:'extension',STRUCTURE_TOWER:'tower',
    STRUCTURE_WALL:'constructedWall',STRUCTURE_CONTROLLER:'controller'});

function fixture() {
    const home={name:'A',sources:[{id:'a',x:9,y:10},{id:'b',x:11,y:10}],
        assets:[{id:'shared',type:'container',x:10,y:10,energy:80,hits:70,hitsMax:100},
            {id:'road',type:'road',x:10,y:10},{id:'wall',type:'constructedWall',x:20,y:10},
            {id:'tower',type:'tower',my:true,x:25,y:25}],
        sites:[{id:'ramp',type:'rampart',my:true,x:25,y:25,progress:1,total:10},
            {id:'box',type:'container',my:true,x:8,y:10}],drops:[]};
    const remote={name:'R',visible:true,sources:[{id:'r',x:0,y:0}],
        assets:[{id:'remoteBox',type:'container',x:1,y:1}],sites:[],drops:[]};
    const q={realm:{home,remotes:{R:{observation:remote}}},colony:{},
        hive:{structures:home.assets,sites:home.sites}};
    q.logistics=mapSupply(q,1);
    return q;
}

test('stacked structures and sites keep distinct IDs, purposes and Census records',()=>{
    const q=fixture();
    const original=JSON.stringify(q);
    const r=architect.inventory(q);
    assert.equal(JSON.stringify(q),original);
    assert.deepEqual(r.totals,{built:4,sites:2});
    assert.deepEqual(r.byTile['10,10'],['shared','road']);
    assert.deepEqual(r.byTile['25,25'],['tower','ramp']);
    assert.deepEqual(r.byFunction.defense,{built:2,sites:1,structureIds:['wall','tower'],siteIds:['ramp']});
    assert.equal(r.byId.ramp.record,q.hive.sites[0]);
    assert.equal(r.byId.shared.record.hits,70);
    assert.equal(r.byId.road.kind,'built');
    assert.equal(r.byId.ramp.kind,'sites');
});

test('a container shared by two sources is counted once and remotes stay outside the Hive',()=>{
    const r=architect.inventory(fixture());
    assert.deepEqual(r.sources.a.containers,['shared']);
    assert.deepEqual(r.sources.b.containers,['shared']);
    assert.deepEqual(r.sources.a.containerSites,['box']);
    assert.deepEqual(r.sources.b.containerSites,[]);
    assert.deepEqual(r.byType.container,{built:1,sites:1,structureIds:['shared'],siteIds:['box']});
    assert.equal(r.sources.r,undefined);
    assert.equal(r.byId.remoteBox,undefined);
});

test('rebuilding the inventory drops vanished objects and keeps incomplete observations explicit',()=>{
    const q=fixture();
    const old=architect.inventory(q);
    q.realm.home.assets=q.hive.structures=[{id:'new',type:'novel',x:0,y:0},{id:'partial'}];
    q.realm.home.sites=q.hive.sites=[{type:'road',x:4,y:4}];
    q.logistics=mapSupply(q,2);
    const r=architect.inventory(q);
    assert.equal(r.tick,2);
    assert.equal(r.byId.shared,undefined);
    assert.equal(old.byId.shared.record.energy,80);
    assert.deepEqual(r.byTile['0,0'],['new']);
    assert.equal(r.byFunction.other.built,2);
    assert.deepEqual(r.missing,{id:1,type:1,position:1});
    assert.equal(r.byTile['undefined,undefined'],undefined);
});
