// A Queen's record outlives her tick-local Census. Persistent data only:
// no Game objects, Counselor reports, imperial directives or treasury balances.
const db = require('tools.debug');
const orders = require('queen.orders');
const VERSION = 1;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const maps = ['policies','projects'];
const lists = ['priorities','orders','decisions'];

function startReign(home, tick, season, previous) {
    const record = {
        home, reign:previous ? previous.reign + 1 : 1, createdAt:tick,
        status:'active', statusSince:tick, lastSeen:tick,
        season:season || null, priorities:[], policies:{}, projects:{}, orders:[], decisions:[]
    };
    if (previous) {
        // Retain one predecessor for inspection, without a recursive history.
        const {previousReign, ...archive} = previous;
        record.previousReign = archive;
    }
    return record;
}

function setStatus(record, status, tick) {
    if (record.status === status) return;
    record.status = status;
    record.statusSince = tick;
}

function restore(record, home, tick, legacy) {
    if (record === undefined) return startReign(home,tick,legacy.season);
    if (!isObject(record) || record.home !== home || !Number.isSafeInteger(record.reign) || record.reign < 1) {
        throw new Error('Invalid Queen record for ' + home);
    }
    if (record.status === 'absent') return startReign(home,tick,null,record);
    // Validate first so a malformed record is preserved for inspection.
    for (const key of maps) {
        if (record[key] !== undefined && !isObject(record[key])) throw new Error('Invalid ' + key + ' for ' + home);
    }
    for (const key of lists) {
        if (record[key] !== undefined && !Array.isArray(record[key])) throw new Error('Invalid ' + key + ' for ' + home);
    }
    if (record.season != null && !isObject(record.season)) throw new Error('Invalid season for ' + home);
    for (const key of maps) if (record[key] === undefined) record[key] = {};
    for (const key of lists) if (record[key] === undefined) record[key] = [];
    if (!record.season && legacy.season) record.season = legacy.season;
    if (record.season && record.lastSeen !== tick && record.lastSeen !== tick - 1) {
        // Unsupported ticks cannot establish a pending seasonal transition.
        record.season = {...record.season, proposed:null, proposedSince:null,
            requiredTicks:null, reason:'observationGap'};
    }
    setStatus(record,'active',tick);
    record.lastSeen = tick;
    return record;
}

// Run after a complete imperial index. A failed room observation leaves its
// last good record intact. Only successfully observed Queens get a live handle.
function reconcile(memory) {
    const {tick, empireObject, queenObject} = memory.census;
    if (memory.bombusGovernance === undefined) {
        memory.bombusGovernance = {version:VERSION, queens:{}};
    }
    const registry = memory.bombusGovernance;
    if (!isObject(registry) || registry.version !== VERSION || !isObject(registry.queens)) {
        throw new Error('Unsupported Bombus governance registry');
    }
    const records = registry.queens;
    const active = Object.create(null);
    const owned = new Set(empireObject.ownedRooms);
    const failed = new Set(empireObject.failedQueens);
    for (const home in records) {
        const record = records[home];
        if (queenObject[home] || !isObject(record) || record.status === 'absent') continue;
        const status = failed.has(home) ? 'deferred' : owned.has(home) ? 'spawnless' : 'absent';
        if (status === 'absent') {
            if (Array.isArray(record.orders)) orders.retire(record,tick,'roomLost');
            if (isObject(record.handoffs)) {
                for (const h of Object.values(record.handoffs)) {
                    record.lastHandoff = {...h,status:'cancelled',updatedAt:tick};
                }
                delete record.handoffs;
            }
        }
        setStatus(record,status,tick);
    }
    for (const home in queenObject) {
        db.guard(home + '/governance', () => {
            const legacy = queenObject[home];
            const record = restore(records[home],home,tick,legacy);
            records[home] = record;
            active[home] = record;
            // Keep the 1B console path available during the governance rollout.
            if (record.season) legacy.season = record.season;
            else delete legacy.season;
        });
    }
    return active;
}

module.exports = {reconcile};
