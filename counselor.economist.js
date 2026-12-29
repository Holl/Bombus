// One tick of observed stock. Location and custody do not imply availability.
function balance() {
    return {
        spawn:0, storage:0, terminal:0, container:0, tower:0, link:0, other:0,
        dropped:0, tombstone:0, ruin:0, cargo:0, total:0
    };
}

function add(stock, resource, category, amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const row = stock[resource] || (stock[resource] = balance());
    row[category] += amount;
    row.total += amount;
}

function inventory(snapshot, tick) {
    const {home, remotes} = snapshot.realm;
    const resources = {energy:balance()};
    const rooms = {};
    const cargoByRoom = {};
    const excludedRooms = {};
    const missingCargo = [];
    const salvageIds = [];

    function observe(room, local) {
        const stock = {energy:balance()};
        rooms[room.name] = stock;
        function record(resource, category, amount) {
            add(stock, resource, category, amount);
            add(resources, resource, category, amount);
        }
        // The room pool already includes active spawns and extensions.
        if (local) record('energy', 'spawn', room.energyNow);
        for (const asset of room.assets) {
            const type = asset.type;
            if (type === STRUCTURE_SPAWN || type === STRUCTURE_EXTENSION) continue;
            if (!asset.my && type !== STRUCTURE_CONTAINER) continue;
            const category = type === STRUCTURE_CONTAINER ? 'container' :
                type === STRUCTURE_TOWER ? 'tower' :
                ['storage','terminal','link'].includes(type) ? type : 'other';
            record('energy', category, asset.energy);
            for (const key in asset.goods) record(key, category, asset.goods[key]);
        }
        for (const drop of room.drops) record(drop.resource, 'dropped', drop.amount);
        // Salvage scans are only paid for on scheduled ticks in included rooms.
        const live = Game.rooms[room.name];
        for (const [kind, category] of [[FIND_TOMBSTONES,'tombstone'], [FIND_RUINS,'ruin']]) {
            for (const object of live.find(kind)) {
                salvageIds.push(object.id);
                for (const key in object.store) record(key, category, object.store[key]);
            }
        }
    }

    observe(home, true);
    for (const name in remotes) {
        const route = remotes[name];
        if (route.conflict) excludedRooms[name] = 'conflict';
        else if (!route.observation.visible) excludedRooms[name] = 'unseen';
        else if (route.observation.owner) excludedRooms[name] = 'owned';
        else observe(route.observation, false);
    }

    // Cargo follows Colony membership even when a Bee crosses another Realm.
    for (const name in snapshot.colony) {
        const bee = snapshot.colony[name];
        if (!Number.isFinite(bee.energy)) missingCargo.push(name);
        const location = bee.room || 'unknown';
        const cargo = cargoByRoom[location] || (cargoByRoom[location] = {energy:0});
        function carry(key, amount) {
            if (!Number.isFinite(amount) || amount <= 0) return;
            cargo[key] = (cargo[key] || 0) + amount;
            add(resources, key, 'cargo', amount);
        }
        carry('energy', bee.energy);
        for (const key in bee.goods) carry(key, bee.goods[key]);
    }
    const spawn = {available:home.energyNow, capacity:home.energyMax,
        deficit:Math.max(0, home.energyMax - home.energyNow)};
    return {tick, spawn, salvageIds, resources, rooms, cargoByRoom, excludedRooms, missingCargo,
        complete:!missingCargo.length && !Object.keys(excludedRooms).length};
}

module.exports = {inventory};
