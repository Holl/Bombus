// Geometric exposure to observed actions. No target selection or path search.
const positioned = a => Number.isInteger(a.x) && Number.isInteger(a.y);
const range = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));

function roomExposure(inventory, room, presence, colony, defense) {
    const safeTicks = room.safeMode ? room.safeMode.remaining : 0;
    const result = {safeTicks, bees:Object.create(null), structures:{}, controller:null,
        unassessed:[], unlocated:[], missing:inventory.missing};
    const {byTile,byId} = inventory;

    function record(c, asset, kind, key, type, hits) {
        if (!positioned(asset)) {
            if (!result.unlocated.includes(key)) result.unlocated.push(key);
            return;
        }
        const p = c.capabilities;
        const distance = range(c,asset);
        const controller = kind === 'controller';
        const structure = kind === 'structures';
        const close = controller ? p.claim : Math.max(p.attack,structure ? p.dismantle : 0);
        const ranged = !controller && p.rangedAttack;
        const reach = ranged ? 3 : close ? 1 : 0;
        if (!reach || distance > reach+1) return;
        const move = distance > reach;
        if (move && (!p.fatigueRecovery || p.fatigue > 0)) return;
        const d = distance - Number(move);
        const actions = {};
        if (controller) actions.claim = p.claim;
        else {
            if (d <= 1 && p.attack) actions.attack = p.attack;
            if (d <= 1 && structure && p.dismantle) actions.dismantle = p.dismantle;
            if (ranged) actions.rangedAttack = ranged;
        }
        let item = controller ? result.controller : result[kind][key];
        if (!item) {
            const ids = byTile[asset.x+','+asset.y] || [];
            const shield = type !== 'rampart' && ids.find(id =>
                byId[id].kind === 'built' && byId[id].record.type === 'rampart' &&
                byId[id].record.my && byId[id].record.hits > 0);
            item = {type, hits, rampart:shield || null, exposed:false, threats:[]};
            if (controller) result.controller = item;
            else result[kind][key] = item;
        }
        const blocked = safeTicks > 0 ? 'safeMode' : item.rampart ? 'rampart' : null;
        if (!blocked && !move) item.exposed = true;
        item.threats.push({id:c.id, distance, actions, blocked, requiresMove:move,
            exposed:!blocked && !move,
            response:defense ? defense.contacts[c.id] : null});
    }

    for (const c of presence.contacts) {
        const p = c.capabilities;
        if (c.kind !== 'creep' || !p || !positioned(c)) {
            result.unassessed.push(c.id);
            continue;
        }
        if (p.claim && room.controllerId) {
            record(c,inventory.controller,'controller',room.controllerId,'controller');
        }
        if (p.attack || p.rangedAttack) {
            for (const name in colony) {
                const bee = colony[name];
                if (bee.spawning || bee.room !== inventory.room) continue;
                record(c,bee,'bees',name,bee.role,bee.physical && bee.physical.hits);
            }
        }
        if (!p.attack && !p.rangedAttack && !p.dismantle) continue;
        const radius = (p.rangedAttack ? 3 : 1) + (p.fatigueRecovery && !p.fatigue ? 1 : 0);
        for (let x=c.x-radius; x<=c.x+radius; x++) {
            for (let y=c.y-radius; y<=c.y+radius; y++) {
                const ids = byTile[x+','+y];
                if (!ids) continue;
                for (const id of ids) {
                    const {kind,record:asset} = byId[id];
                    if (kind === 'built') record(c,asset,'structures',id,asset.type,asset.hits);
                }
            }
        }
    }
    return result;
}

function assess({realm, security, logistics, colony}) {
    const {tick,hive,remotes} = realm.infrastructure;
    if (tick !== security.tick || tick !== logistics.tick) return null;
    const defense = security.defense && security.defense.tick === tick ? security.defense : null;
    const report = {tick, hive:roomExposure(hive,realm.home,security.hive,colony,defense && defense.hive),
        remotes:{}, sources:{}};
    const rooms = {[hive.room]:report.hive};
    for (const name in remotes) {
        const {status,lastSeen,inventory} = remotes[name];
        const local = defense && defense.remotes[name];
        const exposure = inventory ? roomExposure(inventory,realm.remotes[name].observation,
            security.remotes[name],colony,local && local.capabilities) : null;
        report.remotes[name] = {status,lastSeen,exposure};
        rooms[name] = exposure;
    }
    // An assigned hauler may be under attack in a different room from its source.
    for (const id in logistics.sources) {
        const route = logistics.sources[id];
        const room = rooms[route.room];
        if (!room) continue;
        const entry = {room:route.room, harvesters:[], haulers:[], containers:[], unknown:[], exposedAssets:0};
        for (const role of ['harvesters','haulers']) {
            for (const name of route[role]) {
                const bee = colony[name];
                const location = bee && rooms[bee.room];
                if (!location || !positioned(bee)) entry.unknown.push(name);
                else if (location.bees[name]) {
                    entry[role].push(name);
                    if (location.bees[name].exposed) entry.exposedAssets++;
                }
            }
        }
        for (const box of route.containers) {
            if (!room.structures[box]) continue;
            entry.containers.push(box);
            if (room.structures[box].exposed) entry.exposedAssets++;
        }
        report.sources[id] = entry;
    }
    return report;
}

module.exports = {assess};
