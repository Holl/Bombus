const events = require('tools.events');

// Retain only scalar facts about the opening balance and action participants.
// The two frames keep cross-Queen transfers independent of Queen execution order.
let prior, current;
function frame(tick) {
    return {tick, queens:new Map(), owners:new Map()};
}

function capture(queen) {
    const inv = queen.inventory;
    const home = inv.rooms[queen.name].energy;
    // Physical home stock. The reserve assessment separately checks access.
    const homeStock = inv.spawn.available + home.storage + home.container;
    const rooms = Object.keys(inv.rooms).sort();
    const logs = new Set(rooms);
    const sources = new Set();
    const actors = new Map();
    const miners = new Set(), accelerated = new Set();
    const spawns = new Map();
    const pickups = [];
    let decayEstimate = 0;
    for (const name of rooms) {
        const room = name === queen.name ? queen.realm.home : queen.realm.remotes[name].observation;
        // The engine rounds decay up per pile. Same-tick pickups and drops
        // can change the amount before decay, so keep this estimate separate.
        for (const drop of room.drops) {
            if (drop.energy > 0) decayEstimate += Math.ceil(drop.energy / ENERGY_DECAY);
        }
        for (const source of room.sources) sources.add(source.id);
        for (const asset of room.assets) {
            if (asset.my || asset.type === STRUCTURE_CONTAINER) actors.set(asset.id, asset.type);
        }
    }
    for (const id of inv.salvageIds) actors.set(id, 'salvage');
    for (const name in queen.colony) {
        const member = queen.colony[name];
        const bee = Game.creeps[name];
        if (!bee || !bee.id) continue;
        actors.set(bee.id, 'bee');
        if (member.accelerated) accelerated.add(bee.id);
        if (member.role === 'harvester' || member.role === 'remoteHarvester') miners.add(bee.id);
        if (member.room) logs.add(member.room);
        const action = member.activity;
        if (action && action.method === 'pickup' && action.code === OK) {
            pickups.push({name, id:bee.id, energy:member.energy});
        }
    }
    for (const name of queen.hive.spawns) {
        const spawn = Game.spawns[name];
        if (spawn) spawns.set(name, spawn.spawning && spawn.spawning.name);
    }
    return {home:queen.name, homeStock, total:inv.resources.energy.total, complete:inv.complete, scope:rooms.join(','),
        logs, sources, actors, miners, accelerated, spawns, pickups, decayEstimate};
}

function measure(old, now) {
    const spend = {spawn:0, build:0, repair:0, upgrade:0, defense:0};
    const flow = {tick:prior.tick, harvested:0, bySource:{}, minedBySource:{}, imports:0, exports:0,
        acceleratedSpent:0, internal:0, delivered:0, homeDelivered:0, withdrawn:0, pickupEstimate:0, spend, missingLogs:[]};
    for (const room of old.logs) {
        const log = events.read(room);
        if (!log) {
            flow.missingLogs.push(room);
            continue;
        }
        for (const {event, objectId, data} of log.events) {
            if (!data) continue;
            const actor = old.actors.get(objectId);
            const amount = Number.isFinite(data.amount) ? data.amount : 0;
            const energy = Number.isFinite(data.energySpent) ? data.energySpent : 0;
            if (event === EVENT_TRANSFER && data.resourceType === RESOURCE_ENERGY) {
                const target = old.actors.get(data.targetId);
                if (actor && target) {
                    flow.internal += amount;
                    if (actor === 'bee' && target !== 'bee') flow.delivered += amount;
                    if (room === old.home && actor === 'bee' &&
                        ['spawn','extension','tower','storage'].includes(target)) flow.homeDelivered += amount;
                    if (actor !== 'bee' && target === 'bee') flow.withdrawn += amount;
                } else if (actor && prior.owners.has(data.targetId)) flow.exports += amount;
                else if (target && prior.owners.has(objectId)) flow.imports += amount;
            } else if (actor === 'bee') {
                if (event === EVENT_HARVEST && old.sources.has(data.targetId)) {
                    const id = data.targetId;
                    flow.bySource[id] = (flow.bySource[id] || 0) + amount;
                    // Self-supplying Bees harvest income without creating a hauling job.
                    if (old.miners.has(objectId)) {
                        flow.minedBySource[id] = (flow.minedBySource[id] || 0) + amount;
                    }
                    flow.harvested += amount;
                } else if (event === EVENT_BUILD) {
                    // Standard progress is one per energy. Boosts can distort this estimate.
                    spend.build += Number.isFinite(data.energySpent) ? energy : amount;
                } else if (event === EVENT_REPAIR) spend.repair += energy;
                else if (event === EVENT_UPGRADE_CONTROLLER) {
                    spend.upgrade += energy;
                    if (old.accelerated.has(objectId)) flow.acceleratedSpent += energy;
                }
            } else if (actor === STRUCTURE_TOWER) {
                if (event === EVENT_REPAIR) spend.repair += energy;
                if (event === EVENT_ATTACK || event === EVENT_HEAL) spend.defense += TOWER_ENERGY_COST;
            }
        }
    }
    // A new active spawn with a real body confirms the expense even if an
    // earlier spawn request failed. An ongoing spawn is charged only once.
    for (const [spawn, beeName] of now.spawns) {
        if (!beeName || !old.spawns.has(spawn) || old.spawns.get(spawn) === beeName) continue;
        const bee = Game.creeps[beeName];
        if (bee && bee.body) {
            for (const part of bee.body) spend.spawn += BODYPART_COST[part.type];
        }
    }
    for (const pickup of old.pickups) {
        const bee = Game.creeps[pickup.name];
        if (bee && bee.id === pickup.id && bee.store && Number.isFinite(pickup.energy)) {
            flow.pickupEstimate += Math.max(0, (bee.store.energy || 0) - pickup.energy);
        }
    }
    flow.spent = Object.values(spend).reduce((sum, n) => sum + n, 0);
    flow.spawnSpent = spend.spawn;
    flow.operatingNet = flow.harvested + flow.imports - flow.exports - flow.spent;
    flow.decayEstimate = old.decayEstimate;
    flow.net = flow.operatingNet - flow.decayEstimate;
    flow.stockChange = now.total - old.total;
    flow.homeStockChange = now.homeStock - old.homeStock;
    flow.unexplained = flow.stockChange - flow.net;
    return flow;
}

// Update both rolling windows in constant time, sharing the same sample ring.
const windows = [100, 1500];
const keys = ['harvested','imports','exports','spent','spawnSpent','acceleratedSpent','operatingNet','decayEstimate','net','stockChange','unexplained',
    'homeStockChange','delivered','homeDelivered','withdrawn','pickupEstimate'];
function trends(history, tick, flow) {
    const slot = tick % windows[1];
    const sample = {tick};
    for (const key of keys) sample[key] = flow[key];
    const reports = {};
    for (const length of windows) {
        const totals = history.totals[length] || (history.totals[length] = {});
        const expired = history.ring[(slot + windows[1] - length) % windows[1]];
        const rates = {};
        for (const key of keys) {
            totals[key] = (totals[key] || 0) + sample[key] -
                (expired && expired.tick === tick - length ? expired[key] : 0);
            rates[key] = totals[key] / Math.min(length, history.count + 1);
        }
        const samples = Math.min(length, history.count + 1);
        for (const key of ['bySource','minedBySource']) {
            sample[key] = flow[key];
            const sources = totals[key] || (totals[key] = {});
            if (expired && expired.tick === tick - length) {
                for (const id in expired[key]) {
                    sources[id] -= expired[key][id];
                    if (!sources[id]) delete sources[id];
                }
            }
            for (const id in flow[key]) sources[id] = (sources[id] || 0) + flow[key][id];
            rates[key] = {};
            for (const id in sources) rates[key][id] = sources[id] / samples;
        }
        reports[length] = {samples, perTick:rates};
    }
    history.ring[slot] = sample;
    history.count++;
    return reports;
}

function observe(queen) {
    const tick = queen.inventory.tick;
    if (!current || current.tick !== tick) {
        prior = current && current.tick === tick - 1 ? current : frame(tick - 1);
        current = frame(tick);
    }
    const name = queen.name;
    if (current.queens.has(name)) return current.queens.get(name).report;
    const now = capture(queen);
    const old = prior.queens.get(name);
    const report = {tick, status:'baseline', last:null, trends:null};
    if (!now.complete || (old && !old.complete)) report.status = 'incomplete';
    else if (old && old.scope !== now.scope) report.status = 'scopeChanged';
    else if (old) {
        const last = measure(old, now);
        if (last.missingLogs.length) {
            report.status = 'missingLogs';
            report.missingLogs = last.missingLogs;
        } else {
            report.status = 'observed';
            report.last = last;
            now.history = old.history || {ring:[], totals:{}, count:0};
            report.trends = trends(now.history, tick, last);
        }
    }
    now.report = report;
    current.queens.set(name, now);
    for (const id of now.actors.keys()) current.owners.set(id, name);
    return report;
}

module.exports = {observe};
