// Descriptive only. Capacity, layout coverage and service coverage are distinct.
const layout = require('queen.layout');

function capacity(inventory, level, home) {
    const byType = Object.create(null);
    const nextLevel = {};
    // Unknown levels and missing rules must never appear as zero available slots.
    if (!Number.isInteger(level) || typeof CONTROLLER_STRUCTURES === 'undefined') return null;
    for (const type in CONTROLLER_STRUCTURES) {
        const limits = CONTROLLER_STRUCTURES[type];
        const limit = limits[level];
        if (!Number.isFinite(limit)) continue;
        const {built, sites} = inventory.byType[type] || {built:0, sites:0};
        const free = limit - built - sites;
        const reliable = !inventory.missing.type;
        byType[type] = {
            limit, unlocked:limit > 0, built, sites,
            available:reliable ? Math.max(0, free) : null,
            overLimit:reliable ? Math.max(0, -free) : null,
            baseCost:typeof CONSTRUCTION_COST !== 'undefined' && Number.isFinite(CONSTRUCTION_COST[type])
                ? CONSTRUCTION_COST[type] : null
        };
        if (home && limits[level+1] > limit) nextLevel[type] = limits[level+1] - limit;
    }
    return Object.keys(byType).length ? {level, byType, nextLevel:home ? nextLevel : null} : null;
}

function planCoverage(hive) {
    const level = hive.controller.level;
    if (!Number.isInteger(level) || level < 1) return {status:'unknownLevel'};
    if (level === 1) return {status:'noTemplate'};
    const spawns = hive.byType.spawn;
    if (!spawns || spawns.built !== 1 || spawns.structureIds.length !== 1) {
        return {status:'uncertainAnchor'};
    }
    const anchor = spawns.structureIds[0];
    const {x,y} = hive.byId[anchor].record;
    if (!Number.isInteger(x) || !Number.isInteger(y)) return {status:'uncertainAnchor'};
    const result = {status:'observed', anchor, throughLevel:Math.min(level,4),
        built:0, sites:0, missing:[], unknown:[]};
    const incomplete = hive.missing.id || hive.missing.type || hive.missing.position;
    for (let stage=2; stage<=result.throughLevel; stage++) {
        layout.visit(stage, x, y, (px, py, type) => {
            const occupants = hive.byTile[px + ',' + py] || [];
            const match = occupants.find(id => hive.byId[id].record.type === type);
            if (match) {
                result[hive.byId[match].kind]++;
                return;
            }
            const tile = {stage, type, x:px, y:py, occupants,
                inRoom:px >= 0 && px < 50 && py >= 0 && py < 50};
            if (incomplete) result.unknown.push(tile);
            else result.missing.push(tile);
        });
    }
    if (result.unknown.length) result.status = 'partial';
    return result;
}

function inspect(room, home) {
    const sources = {};
    for (const id in room.sources) {
        const {containers, containerSites, x, y} = room.sources[id];
        const uncertain = !Number.isInteger(x) || !Number.isInteger(y) ||
            room.missing.position || room.missing.type || room.missing.id;
        sources[id] = containers.length ? 'container' : containerSites.length ? 'building' :
            uncertain ? 'unknown' : 'ground';
    }
    // Remotes use the unowned room limits, never the Queen's controller level.
    return {capacity:capacity(room, home ? room.controller.level : 0, home), sources};
}

function assess(infrastructure) {
    const {tick, hive, remotes} = infrastructure;
    const report = {tick, hive:inspect(hive, true), remotes:{},
        excludedRooms:infrastructure.summary.excludedRooms.slice()};
    report.hive.plan = planCoverage(hive);
    for (const name in remotes) {
        const {status, lastSeen, inventory} = remotes[name];
        report.remotes[name] = {status, lastSeen, availability:inventory ? inspect(inventory, false) : null};
    }
    return report;
}

module.exports = {assess};
