// The reserve is a contingency held after planned bills. No orders or transfers.
const spawner = require('counselor.beeSpawner');

function localSupply(snapshot) {
    const home = snapshot.realm.home;
    const routes = new Map();
    const trend = snapshot.flows.trends && snapshot.flows.trends[100];
    const samples = trend ? trend.samples : 0;
    for (const source of home.sources) {
        routes.set(source.id, {source, miners:0, workers:0, collectors:0,
            harvested:samples >= 100 ? trend.perTick.bySource[source.id] || 0 : null});
    }
    let drones = 0;
    for (const name in snapshot.colony) {
        const bee = snapshot.colony[name];
        if (bee.spawning || !bee.physical || bee.room !== home.name) continue;
        const power = bee.physical.capabilities;
        const mobile = power.carry > 0 && power.fatigueRecovery > 0;
        if (bee.role === 'drone' && mobile) drones++;
        const route = routes.get(bee.source);
        if (!route) continue;
        if (bee.role === 'harvester' && power.harvest > 0) route.miners++;
        if (bee.role === 'worker' && mobile) route.workers++;
        if (bee.role === 'collector' && mobile) route.collectors++;
    }
    const storage = !!home.storage;
    const capable = [], producing = [], pickup = [];
    for (const route of routes.values()) {
        const direct = route.workers || (!storage && route.collectors);
        const viaStorage = storage && drones && route.collectors;
        if (!direct && !viaStorage) continue;
        pickup.push(route.source);
        if (!route.miners) continue;
        capable.push(route.source.id);
        if (route.harvested > 0) producing.push(route.source.id);
    }
    // Test each container once, even if two sources share it.
    let containers = 0;
    for (const asset of home.assets) {
        if (asset.type !== STRUCTURE_CONTAINER || !(asset.energy > 0)) continue;
        if (pickup.some(source => Math.abs(source.x - asset.x) <= 1 &&
            Math.abs(source.y - asset.y) <= 1)) containers += asset.energy;
    }
    const stored = snapshot.inventory.rooms[home.name].energy.storage;
    return {samples, capable, producing, drones, containers, storage:drones ? stored : 0};
}

function assess(snapshot) {
    const {forecast, lifecycle, inventory} = snapshot;
    const supply = localSupply(snapshot);
    const storage = !!snapshot.realm.home.storage;
    const costs = {starter:spawner.minimumCost('starter'), harvester:spawner.minimumCost('harvester')};
    if (storage) {
        costs.collector = spawner.minimumCost('collector');
        costs.drone = spawner.minimumCost('drone');
    } else costs.worker = spawner.minimumCost('worker');

    // Keep one fallback Starter. With no demonstrated route, budget a complete
    // specialist chain as well. A single route needs its costliest single repair.
    const reasons = [];
    const routes = supply.producing.length;
    const haul = storage ? costs.collector : costs.worker;
    let specialists = 0;
    if (!forecast.complete || !routes) {
        specialists = costs.harvester + haul + (costs.drone || 0);
        if (!forecast.complete) reasons.push('incompleteCensus');
        if (!supply.capable.length) reasons.push('noLocalChain');
        else if (supply.samples < 100) reasons.push('warmingUp');
        else if (!routes) reasons.push('noRecentLocalHarvest');
    } else if (routes === 1) {
        specialists = Math.max(costs.harvester, haul, costs.drone || 0);
        reasons.push('singleSource');
    }
    if (storage && supply.drones < 2) {
        specialists = Math.max(specialists, costs.drone);
        reasons.push(supply.drones ? 'singleDrone' : 'noDrone');
    }

    const target = costs.starter + specialists;
    const ready = forecast.funding.ready;
    const movable = supply.storage + supply.containers;
    const eligible = ready + movable;
    const shortfall = Math.max(0, target - eligible);
    const starterGap = Math.max(0, costs.starter - ready);
    const blocked = !lifecycle.summary.activeSpawns || inventory.spawn.capacity < costs.starter;
    const busy = !blocked && !snapshot.hive.idleSpawns.length;
    if (blocked) reasons.push('cannotSpawnStarter');
    if (busy) reasons.push('spawnsBusy');
    if (starterGap) reasons.push('starterNeedsRefill');
    if (shortfall) reasons.push('underfunded');
    if (snapshot.realm.home.hostiles.length) reasons.push('hostiles');

    // Stress test scheduled replacements with no new income, preserving the
    // same reserve throughout. Each window is cumulative and independent.
    const excludedStored = forecast.funding.stored - movable;
    const windows = {};
    for (const horizon in forecast.windows) {
        const {cost:due, projectedBalance} = forecast.windows[horizon];
        const projectedShortfall = projectedBalance === null ? null :
            Math.max(0, target - (projectedBalance - excludedStored));
        windows[horizon] = {due, required:target + due,
            shortfall:Math.max(0, target + due - eligible), projectedShortfall};
    }
    // Forecast balances already deduct each replacement. Check between windows too.
    const breach = forecast.deadlines.find(job => job.projectedBalance !== null &&
        job.projectedBalance - excludedStored < target);
    return {tick:forecast.tick, target, costs, specialists, supply, reasons,
        ready, movable, eligible, excludedStored,
        covered:Math.min(eligible, target), shortfall, starterGap, blocked, busy, windows,
        firstDeadlineBelowTargetIn:breach ? breach.dueIn : null};
}

module.exports = {assess};
