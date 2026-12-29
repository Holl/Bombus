// One primary intent per Bee, resolved on the next tick. No Creep prototypes
// or persistent Memory are modified. Only scalar observations survive a tick.
const WINDOW = 100;
const intents = new WeakMap();
const actions = {
    move: 'travelling', moveTo: 'travelling', moveByPath: 'travelling',
    harvest: 'harvesting', withdraw: 'collecting', pickup: 'collecting',
    transfer: 'delivering', build: 'building', repair: 'repairing',
    upgradeController: 'upgrading', reserveController: 'reserving',
    claimController: 'claiming', signController: 'signing', attackController: 'attacking',
    attack: 'attacking', heal: 'healing', suicide: 'retiring'
};

function record(bee, priority, type, reason, method, target, code) {
    const old = intents.get(bee);
    if (old && old.tick === Game.time && old.priority > priority) return;
    intents.set(bee, {tick: Game.time, priority, type, reason, method, target, code});
}

function wait(bee, reason) {
    record(bee, 1, 'waiting', reason);
}

function scout(bee) {
    record(bee, 5, 'scouting');
}

// Forward the original arguments exactly once. Preserve the game's return code.
function act(bee, method, ...args) {
    const result = bee[method](...args);
    const type = actions[method];
    const destination = args[0];
    const target = destination && (destination.id || destination.roomName) || undefined;
    const moving = type === 'travelling';
    if (result === OK) {
        // A simultaneous sign or move should not hide a successful work intent.
        const priority = method === 'signController' ? 2 : moving ? 3 : 4;
        record(bee, priority, type, undefined, method, target, result);
    } else if (result < 0) {
        let reason = 'rejected';
        if (result === ERR_NOT_IN_RANGE) reason = 'outOfRange';
        else if (result === ERR_NOT_ENOUGH_RESOURCES) reason = method === 'harvest' ? 'sourceDepleted' : 'noEnergy';
        else if (result === ERR_FULL) reason = method === 'transfer' ? 'destinationFull' : 'cargoFull';
        else if (result === ERR_TIRED) reason = 'fatigue';
        else if (result === ERR_NO_PATH) reason = 'noPath';
        else if (result === ERR_INVALID_TARGET) reason = 'invalidTarget';
        record(bee, moving ? 2 : 1, 'waiting', reason, method, target, result);
    }
    return result;
}

function eventType(method) {
    switch (method) {
        case 'harvest': return EVENT_HARVEST;
        case 'transfer': case 'withdraw': return EVENT_TRANSFER;
        case 'build': return EVENT_BUILD;
        case 'repair': return EVENT_REPAIR;
        case 'upgradeController': return EVENT_UPGRADE_CONTROLLER;
        case 'reserveController': return EVENT_RESERVE_CONTROLLER;
        case 'attackController': return EVENT_ATTACK_CONTROLLER;
        case 'attack': return EVENT_ATTACK;
        case 'heal': return EVENT_HEAL;
    }
}

// Only parse logs for rooms where we actually need evidence, once per room.
function eventsFor(roomName, logs) {
    if (logs.has(roomName)) return logs.get(roomName);
    const index = new Map();
    logs.set(roomName, index);
    const room = Game.rooms[roomName];
    if (!room || !room.getEventLog) return index;
    let events;
    try {
        events = room.getEventLog();
    } catch (error) {
        // Missing evidence should not discard observations for the rest of the Empire.
        return index;
    }
    for (const event of events) {
        if (!index.has(event.objectId)) index.set(event.objectId, []);
        index.get(event.objectId).push(event);
    }
    return index;
}

function outcome(last, bee, logs) {
    const action = last.action;
    if (action.type === 'travelling') {
        if (!bee.pos || !last.room || last.x === undefined) return 'unconfirmed';
        if (last.room !== bee.pos.roomName || last.x !== bee.pos.x || last.y !== bee.pos.y) {
            return 'positionChanged';
        }
        return 'stationary';
    }
    if (action.code !== OK) return 'observed';
    if (action.method === 'pickup') {
        return bee.store && bee.store.energy > last.energy ? 'cargoIncreased' : 'unconfirmed';
    }
    if (!Game.rooms[last.room] || !Game.rooms[last.room].getEventLog) return 'unconfirmed';
    const kind = eventType(action.method);
    if (kind === undefined) return 'unconfirmed';
    const index = eventsFor(last.room, logs);
    // Transfers are recorded in the direction resources flowed.
    const withdraw = action.method === 'withdraw';
    const actor = withdraw ? action.target : bee.id;
    const target = withdraw ? bee.id : action.target;
    for (const event of index.get(actor) || []) {
        if (event.event !== kind) continue;
        const data = event.data || {};
        if (data.targetId && data.targetId !== target) continue;
        if (data.resourceType && data.resourceType !== RESOURCE_ENERGY) continue;
        if (data.amount === 0) continue;
        return 'event';
    }
    return 'unconfirmed';
}

function stats() {
    return {samples: 0, ticks: {}, waits: {}, evidence: {}, confirmed: {}};
}

function change(counts, key, delta) {
    counts[key] = (counts[key] || 0) + delta;
    if (!counts[key]) delete counts[key];
}

function add(summary, sample, delta) {
    summary.samples += delta;
    change(summary.ticks, sample.type, delta);
    if (sample.reason) change(summary.waits, sample.reason, delta);
    change(summary.evidence, sample.evidence, delta);
    if (sample.evidence === 'event' || sample.evidence === 'positionChanged') {
        change(summary.confirmed, sample.type, delta);
    }
}

function merge(total, part) {
    total.samples += part.samples;
    for (const field of ['ticks','waits','evidence','confirmed']) {
        for (const key in part[field]) change(total[field], key, part[field][key]);
    }
}

let previous = new Map();
let lastTick;

function finish(queens) {
    if (lastTick === Game.time && Object.values(queens).every(q => q.activity)) return;
    if (lastTick !== Game.time - 1) previous.clear();
    const next = new Map();
    const logs = new Map();
    for (const name in queens) {
        const queen = queens[name];
        const recent = stats();
        const now = {};
        const byRole = Object.create(null);
        for (const beeName in queen.colony) {
            const member = queen.colony[beeName];
            const bee = Game.creeps[beeName];
            if (!bee) continue;
            const id = bee.id || beeName;
            let state = previous.get(id);
            if (!state || state.queen !== name || state.role !== member.role) {
                state = {queen:name, role:member.role, recent:stats(), ring:[], cursor:0};
            }
            const last = state.last;
            let resolved = null;
            if (last) {
                const evidence = outcome(last, bee, logs);
                resolved = {tick:last.action.tick, type:last.action.type, reason:last.action.reason, evidence};
                if (evidence === 'stationary') {
                    resolved.type = 'waiting';
                    resolved.reason = 'noMovement';
                }
                const expired = state.ring[state.cursor];
                if (expired) add(state.recent, expired, -1);
                state.ring[state.cursor] = resolved;
                state.cursor = (state.cursor + 1) % WINDOW;
                add(state.recent, resolved, 1);
            }
            const intent = intents.get(bee);
            const action = member.spawning ? {tick:Game.time, type:'spawning'}
                : intent && intent.tick === Game.time ? intent : {tick:Game.time, type:'idle'};
            const since = last && last.action.type === action.type && last.action.reason === action.reason
                ? last.since : Game.time;
            state.last = {action, since, room:member.room, x:bee.pos && bee.pos.x,
                y:bee.pos && bee.pos.y, energy:member.energy};
            next.set(id, state);
            member.activity = {type:action.type, since, reason:action.reason, method:action.method,
                target:action.target, code:action.code, previous:resolved, recent:state.recent};
            change(now, action.type, 1);
            const role = member.role || 'unknown';
            if (!byRole[role]) byRole[role] = stats();
            merge(byRole[role], state.recent);
            merge(recent, state.recent);
        }
        queen.activity = {tick:Game.time, window:WINDOW, now, recent, byRole};
    }
    previous = next;
    lastTick = Game.time;
}

module.exports = {act, wait, scout, finish};
