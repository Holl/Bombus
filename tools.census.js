const db = require('tools.debug');

function append(groups, key, value) {
    if (!groups[key]) groups[key] = [];
    groups[key].push(value);
}

// No room scans here. Every bee is classified once, including bees in transit.
function imperialCensus() {
    const previous = Memory.census || {};
    const old = previous.empireObject || {};
    const ownedRooms = Object.keys(Game.rooms).filter(name => {
        const controller = Game.rooms[name].controller;
        return controller && controller.my;
    });
    const spawns = {};
    for (const name in Game.spawns) append(spawns, Game.spawns[name].room.name, name);
    const queens = Object.keys(spawns);
    const beesByQueen = {};
    const routes = {};
    for (const name of queens) {
        beesByQueen[name] = [];
        routes[name] = {};
    }

    const empireObject = {
        gcl: Game.gcl, ownedRooms, queens,
        spawnlessRooms: ownedRooms.filter(name => !spawns[name]),
        freeBee: [], orphans: [], swarmArray: Object.create(null),
        failedQueens: [], remoteConflicts: {},
        warTargets: old.warTargets || {},
        liveAttacks: Array.isArray(old.liveAttacks) ? old.liveAttacks : [],
        dangerousRooms: old.dangerousRooms || []
    };
    const claims = {};
    const adoptions = {};
    for (const name in Game.creeps) {
        const bee = Game.creeps[name];
        const memory = bee.memory;
        if (memory.swarmName) {
            append(empireObject.swarmArray, memory.swarmName, name);
        }
        let queen = memory.queen;
        if (!queen) {
            empireObject.freeBee.push(name);
            continue;
        }
        if (!spawns[queen]) {
            const local = bee.room && bee.room.name;
            if (!spawns[local] || memory.swarmName ||
                !['starter','worker','harvester','carpenter','upgrader'].includes(memory.role)) {
                empireObject.orphans.push(name);
                continue;
            }
            // Defer adoption until the receiving Queen has a usable inventory.
            queen = local;
            append(adoptions, queen, name);
        }
        beesByQueen[queen].push(name);
        const remote = memory.remoteRoom;
        if (remote && ['remoteHarvester','remoteWorker','reserver'].includes(memory.role)) {
            if (!routes[queen][remote]) append(claims, remote, queen);
            append(routes[queen], remote, name);
        }
    }
    for (const room in claims) {
        if (claims[room].length > 1 || ownedRooms.includes(room)) {
            empireObject.remoteConflicts[room] = claims[room];
        }
    }
    for (const name in Memory.creeps) {
        if (!Game.creeps[name]) delete Memory.creeps[name];
    }
    for (const name in Memory.flags) {
        if (!Game.flags[name]) delete Memory.flags[name];
    }
    return {
        tick: Game.time, empireObject, spawns, beesByQueen, routes, adoptions,
        rooms: {}, queens: {}, queenObject: {}, previous: Object.assign({}, previous.deferred, previous.queenObject)
    };
}

// Defense runs first and must not depend on a successful inventory.
let threatTick;
let threats = new Map();
function visibleHostiles(room) {
    if (threatTick !== Game.time) {
        threats = new Map();
        threatTick = Game.time;
    }
    if (!threats.has(room)) threats.set(room, room.find(FIND_HOSTILE_CREEPS));
    return threats.get(room);
}

function hostilePower(bee) {
    return bee.getActiveBodyparts(ATTACK) * 80 + bee.getActiveBodyparts(RANGED_ATTACK) * 150
        + bee.getActiveBodyparts(TOUGH) * 10 + bee.getActiveBodyparts(MOVE);
}

// Keep the common energy-only case allocation-free.
function otherGoods(store) {
    let goods;
    for (const key in store) {
        if (key !== RESOURCE_ENERGY && Number.isFinite(store[key]) && store[key] > 0) {
            if (!goods) goods = {};
            goods[key] = store[key];
        }
    }
    return goods;
}

// Cache raw observations only for this pass. Never share mutable role queues.
function roomCensus(name, index) {
    if (index.rooms[name]) return index.rooms[name];
    const room = Game.rooms[name];
    if (!room) return index.rooms[name] = {name, visible: false};
    const controller = room.controller;
    const storage = room.storage && (!room.storage.isActive || room.storage.isActive()) ? room.storage : null;
    const structures = room.find(FIND_STRUCTURES);
    const hostiles = visibleHostiles(room);
    const sources = room.find(FIND_SOURCES).map(s => ({
        id: s.id, x: s.pos && s.pos.x, y: s.pos && s.pos.y, energy: s.energy, capacity: s.energyCapacity, regeneration: s.ticksToRegeneration
    }));
    const invaderCores = [];
    const assets = structures.map(s => {
        if (s.structureType === 'invaderCore') invaderCores.push(s.id);
        return {
            id: s.id, x: s.pos && s.pos.x, y: s.pos && s.pos.y, type: s.structureType, my: s.my, hits: s.hits, hitsMax: s.hitsMax,
            active: s.my && s.structureType === STRUCTURE_TOWER && s.isActive ? s.isActive() : undefined,
            effects: s.my && s.structureType === STRUCTURE_TOWER ? s.effects : undefined,
            ticksToDecay: s.ticksToDecay,
            energy: s.store && s.store[RESOURCE_ENERGY], goods: otherGoods(s.store),
            free: (s.structureType === STRUCTURE_CONTAINER || s === room.storage) && s.store && s.store.getFreeCapacity
                ? s.store.getFreeCapacity(RESOURCE_ENERGY) : undefined
        };
    });
    const towerIds = [];
    const demand = [];
    for (const s of room.find(FIND_MY_STRUCTURES)) {
        if (![STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER].includes(s.structureType)) continue;
        if (s.structureType === STRUCTURE_TOWER) towerIds.push(s.id);
        const thirst = s.store.getFreeCapacity(RESOURCE_ENERGY);
        if (thirst > 0) demand.push({id:s.id, name:s.name, thirst, type:s.structureType,
            x:s.pos && s.pos.x, y:s.pos && s.pos.y, energy:s.store[RESOURCE_ENERGY]});
    }
    const sites = room.find(FIND_CONSTRUCTION_SITES).map(s => ({
        id: s.id, x: s.pos && s.pos.x, y: s.pos && s.pos.y, type: s.structureType, my: s.my, progress: s.progress, total: s.progressTotal
    }));
    const drops = room.find(FIND_DROPPED_RESOURCES)
        .map(r => ({id:r.id, x:r.pos && r.pos.x, y:r.pos && r.pos.y, resource:r.resourceType, amount:r.amount,
            energy:r.resourceType === RESOURCE_ENERGY ? r.amount : 0}));
    return index.rooms[name] = {
        name, visible: true, lastSeen: index.tick, sources, assets, demand, sites, drops,
        controllerX: controller && controller.pos && controller.pos.x,
        controllerY: controller && controller.pos && controller.pos.y,
        controllerOwned: !!(controller && controller.my),
        controllerId: controller && controller.id, level: controller && controller.level, downgrade: controller && controller.ticksToDowngrade,
        owner: controller && controller.owner && controller.owner.username,
        energyNow: room.energyAvailable, energyMax: room.energyCapacityAvailable,
        storage: storage ? storage.id : false,
        storedEnergy: storage ? storage.store.energy : 0,
        safeMode: controller && controller.my ? {
            remaining: controller.safeMode || 0, charges: controller.safeModeAvailable,
            cooldown: controller.safeModeCooldown || 0, upgradeBlocked: controller.upgradeBlocked || 0
        } : null,
        invaderCores, towerIds,
        hostiles: hostiles.map(c => c.id),
        hostilePower: hostiles.reduce((sum, c) => sum + hostilePower(c), 0)
    };
}

function colonyCensus(name, index, queen) {
    const colony = {};
    for (const beeName of index.beesByQueen[name]) {
        const bee = Game.creeps[beeName];
        const m = bee.memory;
        const adopting = m.queen !== name;
        const role = m.role;
        const source = adopting ? (['worker','harvester'].includes(role) ? queen.localSources[0] : undefined)
            : m.source && (m.source.id || m.source);
        colony[beeName] = {
            id: bee.id,
            x: bee.pos && bee.pos.x, y: bee.pos && bee.pos.y,
            deliveryTarget: adopting ? undefined : m.deliveryTargetID,
            workTarget: adopting ? undefined : m.repairTarget || m.constructionId,
            ...(role === 'upgrader' && m.accelerated === true ? {accelerated:true} : {}),
            role, source, room: bee.room && bee.room.name, remoteRoom: m.remoteRoom, targetRoom: m.targetRoom,
            energy: bee.store && bee.store.energy, goods: otherGoods(bee.store), spawning: !!bee.spawning, ttl: bee.ticksToLive
        };
        append(queen.bees, role, beeName);
        if (!adopting && m.deliveryTargetID && bee.store.energy) {
            const needs = queen.thirstyStructures;
            const i = needs.findIndex(s => s.id === m.deliveryTargetID);
            if (i >= 0) {
                needs[i].thirst -= bee.store.energy;
                if (needs[i].thirst <= 0) needs.splice(i, 1);
            }
        }
        if (queen.localSources.includes(source)) {
            if (role === 'harvester') queen.harvestedSources.push(source);
            if (role === 'worker' || role === 'collector') append(queen.hauledSourceObject, source, bee.id);
        }
        const remote = queen.remoteRooms[m.remoteRoom];
        if (!remote) continue;
        if (role === 'reserver') remote.reserverBee = true;
        if (!source || !Array.isArray(remote.sources) ||
            !remote.sources.some(s => s && (s.id || s) === source)) continue;
        if (role === 'remoteHarvester') remote.harvestedSources.push(source);
        if (role === 'remoteWorker') append(remote.hauledSourceObject, source, bee.id);
    }
    return colony;
}

// Keep strategic records in the legacy view even when no Bees are on a route.
function realmCensus(name, index, prior) {
    const home = roomCensus(name, index);
    const remotes = {};
    const scoutedRooms = {};
    const remoteRooms = {};
    const known = new Set(Object.keys(prior.remoteRooms || {}).concat(Object.keys(index.routes[name])));
    const lastSeen = {};
    for (const room of known) {
        const record = prior.remoteRooms && prior.remoteRooms[room];
        const observation = roomCensus(room, index);
        const assigned = index.routes[name][room] || [];
        const seen = observation.visible ? index.tick : (prior.remoteLastSeen || {})[room];
        if (seen !== undefined) lastSeen[room] = seen;
        // Scout records alone do not establish administration of a room.
        const destination = assigned.length ? remotes : scoutedRooms;
        destination[room] = {
            observation, lastSeen: seen === undefined ? null : seen, assigned,
            conflict: !!index.empireObject.remoteConflicts[room]
        };
        // A route inferred from a bee alone must not create a new spawn order.
        if (record) remoteRooms[room] = Object.assign({}, record, {
            harvestedSources: [], hauledSourceObject: {}, reserverBee: false
        });
    }

    return {realm: {home, remotes}, scoutedRooms, remoteRooms, lastSeen};
}

function infrastructureRecords(room) {
    return {
        structures: room.assets.filter(s => s.type !== STRUCTURE_CONTROLLER &&
            (s.my || [STRUCTURE_ROAD, STRUCTURE_CONTAINER, STRUCTURE_WALL].includes(s.type))),
        sites: room.sites.filter(s => s.my !== false)
    };
}

function hiveInventory(home, queen) {
    return Object.assign(infrastructureRecords(home), {
        spawns: queen.spawns.slice(),
        idleSpawns: queen.inactiveSpawns.slice(),
        storage: home.storage
    });
}

function queenCensus(name, index) {
    if (index.queens[name]) return index.queens[name];
    const prior = index.previous[name] || {};
    const {realm, scoutedRooms, remoteRooms, lastSeen} = realmCensus(name, index, prior);
    const home = realm.home;

    // Compatibility view for existing Bees, Architect and Empress.
    const queen = {
        spawns: index.spawns[name],
        inactiveSpawns: index.spawns[name].filter(s => !Game.spawns[s].spawning),
        energyNow: home.energyNow, energyMax: home.energyMax,
        storage: home.storage, storedEnergy: home.storedEnergy, hostilePower: home.hostilePower,
        level: home.level, levelUpBool: Number((prior.level || 1) !== home.level),
        levelSince: prior.level === home.level && prior.levelSince || index.tick,
        localSources: home.sources.map(s => s.id), harvestedSources: [], hauledSourceObject: {},
        thirstyStructures: home.demand.map(({id,name,thirst}) => ({id,name,thirst})),
        constructionSites: home.sites.map(s => s.id),
        repairStructures: home.assets.filter(s => s.hits < s.hitsMax &&
            (s.type !== STRUCTURE_ROAD || s.hits <= s.hitsMax * 0.6))
            .sort((a,b) => a.hits - b.hits).map(s => s.id),
        bees: {}, remoteRooms, remoteLastSeen: lastSeen,
        imperialOrder: prior.imperialOrder && prior.imperialOrder.type ? prior.imperialOrder : {type:'none'},
        potentialTerritory: prior.potentialTerritory || [], territoryObject: prior.territoryObject || {}
    };
    const colony = colonyCensus(name, index, queen);
    if (prior.season) queen.season = prior.season;
    index.queenObject[name] = queen;
    return index.queens[name] = {
        name, realm, colony, hive: hiveInventory(home, queen), scoutedRooms
    };
}

// Preserve legacy adoption without mutating creep Memory during a room scan.
function applyAdoptions(name, index) {
    const snapshot = index.queens[name];
    for (const beeName of index.adoptions[name] || []) {
        const memory = Game.creeps[beeName].memory;
        memory.queen = name;
        if (memory.role === 'worker' || memory.role === 'harvester') {
            memory.source = snapshot.colony[beeName].source;
        }
        for (const key of ['pickupID','deliveryTargetID','constructionId','repairTarget','container']) {
            delete memory[key];
        }
    }
}

// Build all observations before the Empress or any role reads the current tick.
function runCensus(observe = queenCensus) {
    global.bombus = global.bombus || {};
    delete global.bombus.census;
    const index = imperialCensus();
    const deferred = {};
    for (const name of index.empireObject.queens) {
        const ready = db.guard(name + '/census', () => {
            observe(name, index);
            applyAdoptions(name, index);
        });
        if (!ready) {
            delete index.queenObject[name];
            delete index.queens[name];
            index.empireObject.failedQueens.push(name);
            index.empireObject.orphans.push(...(index.adoptions[name] || []));
            if (index.previous[name]) deferred[name] = index.previous[name];
        }
    }
    Memory.census = {version: 1, tick: index.tick, empireObject: index.empireObject,
        queenObject: index.queenObject, deferred};
    global.bombus.census = {tick: index.tick, rooms: index.rooms, queens: index.queens};
}

module.exports = Object.assign(runCensus, {
    imperialCensus, queenCensus, roomCensus, visibleHostiles, infrastructureRecords
});
