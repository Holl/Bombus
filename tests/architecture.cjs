const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
process.env.NODE_PATH = root;
require('node:module').Module._initPaths();

test('Screeps modules use scoped filenames and shared tools do not import governors', () => {
    for (const file of fs.readdirSync(root).filter(name => name.endsWith('.js'))) {
        assert.match(file, /^(main|empress|queen|(empress|queen|tools|bee)\.[a-zA-Z0-9]+)\.js$/);
        const name = file.slice(0, -3);
        require(name);
        const mod = require.cache[require.resolve(name)];
        assert.equal(mod.filename, path.join(root, file));
        for (const dep of mod.children) {
            const dependency = path.basename(dep.filename);
            if (name.startsWith('tools.')) assert.match(dependency, /^tools\./, file);
            if (name.startsWith('bee.')) assert.match(dependency, /^(bee|tools)\./, file);
        }
    }
});

test('the Empress reviews established captures when the empire can still expand', () => {
    const empress = require('empress');
    global.Game = {gcl:{level:3}};
    global.Memory = {census:{empireObject:{ownedRooms:['A','B']}}};
    const queens = {A:{imperialOrder:{type:'capture',target:'B'}},
        B:{imperialOrder:{type:'none'},energyMax:799}};
    assert.equal(empress.needsReview(queens),false);
    queens.B.energyMax = 800;
    assert.equal(empress.needsReview(queens),true);
    Game.gcl.level = 2;
    assert.equal(empress.needsReview(queens),false);
});

test('the Captain dispatches a swarm Bee once and queues its replacement', () => {
    const captain = require('empress.captain');
    const moves = [];
    const tank = {room:{name:'R'},memory:{targetRoom:'R',role:'tank',swarmName:'red'},
        ticksToLive:50,hits:100,hitsMax:100,pos:{x:0,y:10},
        move(direction) { moves.push(direction); return OK; }};
    const swarm = {swarmName:'red',swarmBees:[]};
    const order = {room:'R',type:'drain',beesOnDeck:[swarm]};
    Object.assign(global,{RIGHT:3,OK:0,Game:{time:5,creeps:{tank}},
        Memory:{census:{empireObject:{liveAttacks:[order],swarmArray:{red:['tank']}}}}});
    captain();
    assert.deepEqual(moves,[RIGHT]);
    assert.deepEqual(swarm.swarmBees,['tank']);
});

test('Security and Workforce use the same body tool without Security commissioning other Counselors',()=>{
    const dependencies = name => require.cache[require.resolve(name)].children.map(m=>path.basename(m.filename));
    require('queen.security');
    require('queen.workforce');
    assert.ok(dependencies('queen.workforce').includes('tools.body.js'));
    assert.ok(dependencies('queen.security').includes('tools.body.js'));
    // queen.tactics is part of Security and must not call other Counselors.
    assert.ok(dependencies('queen.security').every(file=>file.startsWith('tools.') || file === 'queen.tactics.js'));
    assert.ok(dependencies('queen.tactics').every(file=>file.startsWith('tools.')));
});
