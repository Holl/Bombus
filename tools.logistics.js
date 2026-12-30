// One Realm, one tick. All inputs are Census observations, never live room scans.
const positioned = item => Number.isFinite(item.x) && Number.isFinite(item.y);
const sameTile = (a, b) => positioned(a) && a.x === b.x && a.y === b.y;
const adjacent = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;

// Keep one frame of container IDs and consecutive stock observations per Realm.
let previous = new Map(), current = new Map(), lastTick;
function begin(tick) {
    if (tick === lastTick) return;
    previous = lastTick === tick - 1 ? current : new Map();
    current = new Map();
    lastTick = tick;
}

function indexRoom(map, room) {
    const routes = [];
    map.rooms[room.name] = {status:'visible', sources:routes};
    for (const source of room.sources) {
        routes.push(source.id);
        map.sources[source.id] = {
            room:room.name, x:source.x, y:source.y, energy:source.energy, harvesters:[], haulers:[],
            pickupEnergy:null, stockedTicks:0,
            containers:[], sites:[], drops:[], groundEnergy:0, decayEstimate:0,
            shared:[], overflowTiles:[], positions:{}, removedContainers:[]
        };
    }

    // A pickup can border two sources. Index it once and retain both links.
    function link(item, kind) {
        const sources = routes.filter(id => adjacent(item, map.sources[id]));
        const pickup = {kind, room:room.name, x:item.x, y:item.y, sources};
        if (kind === 'sites') {
            pickup.progress = item.progress;
            pickup.total = item.total;
        } else pickup.energy = item.energy;
        if (kind === 'containers') pickup.free = Number.isFinite(item.free) ? item.free : null;
        if (kind === 'drops') pickup.decayEstimate = Math.ceil(item.energy / ENERGY_DECAY);
        map.pickups[item.id] = pickup;
        for (const id of sources) {
            const route = map.sources[id];
            route[kind].push(item.id);
            if (sources.length > 1) route.shared.push(item.id);
            else if (kind === 'drops') {
                route.groundEnergy += item.energy;
                route.decayEstimate += pickup.decayEstimate;
            }
        }
    }
    for (const asset of room.assets) if (asset.type === STRUCTURE_CONTAINER) link(asset,'containers');
    for (const site of room.sites) {
        if (site.type === STRUCTURE_CONTAINER && site.my !== false) link(site,'sites');
    }
    for (const drop of room.drops) if (drop.energy > 0) link(drop,'drops');

    for (const id of routes) {
        const route = map.sources[id];
        const boxes = route.containers.map(key => map.pickups[key]);
        if (!positioned(route)) {
            route.state = 'unknown';
            continue;
        }
        const key = map.queen + '/' + room.name + '/' + id;
        const last = previous.get(key);
        route.removedContainers = last ? last.containers.filter(old => !route.containers.includes(old)) : [];
        // Shared pickup stock cannot be attributed to a particular source.
        if (!route.shared.some(id => map.pickups[id].kind !== 'sites') &&
            boxes.every(box => Number.isFinite(box.energy))) {
            route.pickupEnergy = boxes.reduce((sum, box) => sum + box.energy, route.groundEnergy);
            if (route.pickupEnergy > 0) route.stockedTicks = (last ? last.stockedTicks : 0) + 1;
        }
        current.set(key, {containers:route.containers.slice(), stockedTicks:route.stockedTicks});
        route.state = !boxes.length ? (route.sites.length ? 'building' : 'ground') :
            boxes.every(box => box.free === 0) ? 'full' : 'container';
        for (const box of route.containers) {
            const pickup = map.pickups[box];
            if (pickup.free === 0 && route.drops.some(d => sameTile(pickup, map.pickups[d]))) {
                route.overflowTiles.push(box);
            }
        }
    }
}

function mapSupply(snapshot, tick) {
    begin(tick);
    const {home, remotes} = snapshot.realm;
    const sinks = {storage:home.storage || null, controller:home.controllerId || null,
        refill:[], construction:[], drones:[], starters:[], upgraders:[], carpenters:[]};
    const map = {tick, queen:home.name, rooms:{}, sources:{}, pickups:{}, sinks, carriers:{}, unresolved:{}};
    indexRoom(map, home);
    for (const name in remotes) {
        const {observation, conflict, lastSeen} = remotes[name];
        const status = conflict ? 'conflict' : !observation.visible ? 'unseen' : observation.owner ? 'owned' : null;
        if (status) map.rooms[name] = {status, lastSeen, sources:null};
        else indexRoom(map, observation);
    }
    for (const asset of home.assets) {
        if (asset.id === sinks.storage) sinks.storageFree = asset.free;
        if (asset.my && [STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER].includes(asset.type)) {
            sinks.refill.push(asset.id);
        }
    }
    for (const site of home.sites) if (site.my !== false) sinks.construction.push(site.id);

    for (const name in snapshot.colony) {
        const bee = snapshot.colony[name];
        const role = bee.role;
        if (['starter','upgrader','carpenter','drone'].includes(role)) sinks[role+'s'].push(name);
        const miner = role === 'harvester' || role === 'remoteHarvester';
        const remote = role === 'remoteHarvester' || role === 'remoteWorker';
        if (!miner && !['worker','remoteWorker','collector','drone'].includes(role)) continue;
        const room = remote ? bee.remoteRoom : home.name;
        if (!miner) {
            const inbound = role === 'collector' || (role === 'worker' && !bee.deliveryTarget);
            const toStorage = inbound && sinks.storageFree !== 0 && sinks.storage;
            map.carriers[name] = {role, room:bee.room, energy:bee.energy, spawning:bee.spawning,
                from:role === 'drone' ? sinks.storage : bee.source,
                destination:toStorage || 'refill', deliveryTarget:bee.deliveryTarget || null};
        }
        if (role === 'drone') continue;
        const route = map.sources[bee.source];
        if (!route || route.room !== room) {
            const info = map.rooms[room];
            map.unresolved[name] = {room, source:bee.source, reason:!info ? 'unknownRoom' :
                info.status !== 'visible' ? info.status : 'unknownSource'};
            continue;
        }
        if (!miner) {
            route.haulers.push(name);
            continue;
        }
        route.harvesters.push(name);
        route.positions[name] = bee.spawning ? 'spawning' : bee.room !== room ? 'away' :
            !positioned(bee) || !positioned(route) ? 'unknown' :
            !adjacent(bee, route) ? 'outOfRange' :
            route.containers.some(box => sameTile(bee,map.pickups[box])) ? 'onContainer' :
            route.sites.some(site => sameTile(bee,map.pickups[site])) ? 'onSite' :
            route.containers.length ? 'offContainer' : 'ground';
    }
    return map;
}

module.exports = {mapSupply};
