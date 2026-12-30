const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_PATH = require('node:path').resolve(__dirname,'..');
require('node:module').Module._initPaths();
const {publish} = require('empress.dispatches');
const {capture} = require('queen.decisions');

let records, legacy, q;
test.beforeEach(() => {
    global.Game = {time:1};
    records = {};
    legacy = {};
    global.Memory = {bombusGovernance:{version:1,queens:records},census:{queenObject:legacy}};
    global.bombus = {census:{tick:1,queens:{}}};
    for (const home of ['A','B']) {
        records[home] = {home,status:'active',lastSeen:1,decisions:[],projects:{},priorities:[]};
        legacy[home] = {recovering:false,imperialOrder:{type:'none'}};
        bombus.census.queens[home] = {name:home,realm:{home:{level:5,storedEnergy:60000}},colony:{Bee:{}},
            season:{current:'fall',since:0,objective:'Computational efficiency'}};
    }
    q = bombus.census.queens.A;
});

function run(tick, reports = {}) {
    Game.time = bombus.census.tick = records.A.lastSeen = tick;
    Object.assign(q,reports);
    capture(records.A,q,legacy.A,tick);
    const output = [];
    const log = console.log;
    try {
        console.log = line => output.push(line);
        publish(records);
    } finally { console.log = log; }
    return output;
}

test('quiet Queens have staggered 500-tick dispatches and the Court reports every 2500', () => {
    const lines = [];
    for (let t = 1; t <= 2500; t++) lines.push(...run(t));
    assert.equal(lines.length,11);
    assert.match(lines[0],/Tick 65\nQueen of A · Fall for 65 ticks · Computational efficiency/);
    assert.match(lines[1],/Tick 66\nQueen of B/);
    assert.match(lines[2],/Tick 565\nQueen of A/);
    assert.match(lines[10],/Imperial Court · Tick 2500[\s\S]*Queen of A[\s\S]*Queen of B/);
    assert.equal(JSON.stringify(records).includes('Royal journal'),false);
});

function security(tick,status,complete=true) {
    return {threatSeverity:{tick,status,complete,rooms:{R:{status,findings:[
        {status,reason:'projectedLoss',id:'target'+tick}]}}}};
}

test('urgent changes survive reloads and changing targets without false all-clears', () => {
    assert.match(run(1,security(1,'serious'))[0],/Serious in R/);
    Memory.bombusGovernance.queens = records = JSON.parse(JSON.stringify(records));
    assert.deepEqual(run(2,security(2,'serious')),[]);
    assert.match(run(3,security(3,'critical'))[0],/Critical in R/);
    assert.deepEqual(run(4,security(4,'clear',false)),[]);
    assert.deepEqual(run(5),[]);
    records.A.decisions = [];
    assert.match(run(6,security(6,'clear'))[0],/All clear/);
    assert.deepEqual(run(7,security(7,'clear')),[]);
});

test('orders, seasons, recovery and pledge gaps are combined only on change', () => {
    legacy.A.imperialOrder = {type:'capture',target:'X'};
    assert.deepEqual(run(1),[]);
    legacy.A.imperialOrder.target = 'Y';
    legacy.A.recovering = true;
    const lines = run(2,{season:{tick:2,since:2,current:'winter',previous:'fall',enteredBecause:'criticalThreat'},
        imperialCapacity:{tick:2,status:'review',reasons:['pledgeShortfall'],backingGap:200,offer:0}});
    assert.equal(lines.length,1);
    for (const text of ['Fall to Winter','capture Y','emergency recovery','200 energy']) assert.ok(lines[0].includes(text),lines[0]);
    assert.deepEqual(run(3),[]);
    Memory.bombusDispatches = {events:false};
    legacy.A.recovering = false;
    assert.deepEqual(run(4),[]);
    Memory.bombusDispatches.events = true;
    assert.deepEqual(run(5),[]);
});
