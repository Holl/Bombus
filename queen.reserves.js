// The reserve is a contingency held after planned bills. No orders or transfers.
const spawner = require('queen.spawner');

function localSupply(snapshot) {
    const home = snapshot.realm.home;
    const map = snapshot.logistics;
    const trend = snapshot.flows.trends && snapshot.flows.trends[100];
    const samples = trend ? trend.samples : 0;

    function localPower(name) {
        const bee = snapshot.colony[name];
        if (!bee.spawning && bee.physical && bee.room === home.name) return bee.physical.capabilities;
    }
    function mobile(name) {
        const power = localPower(name);
        return power && power.carry > 0 && power.fatigueRecovery > 0;
    }
    const drones = map.sinks.drones.filter(mobile).length;
    const capable = [], producing = [], boxes = new Set();
    const access = {};
    for (const id of map.rooms[home.name].sources) {
        const route = map.sources[id];
        const direct = route.haulers.some(name => mobile(name) &&
            (snapshot.colony[name].role === 'worker' || !home.storage));
        if (!direct && !(drones && route.haulers.some(mobile))) continue;
        access[id] = {direct, exclusive:0};
        for (const box of route.containers) boxes.add(box);
        if (!route.harvesters.some(name => {
            const power = localPower(name);
            return power && power.harvest > 0;
        })) continue;
        capable.push(id);
        if (samples >= 100 && trend.perTick.bySource[id] > 0) producing.push(id);
    }
    // An alternate working route keeps a shared container accessible. Count
    // each box once, including when several Workers can bypass Storage.
    let containers = 0, directContainers = 0;
    for (const box of boxes) {
        const pickup = map.pickups[box];
        const amount = pickup.energy || 0;
        const routes = pickup.sources.filter(id => access[id]);
        containers += amount;
        if (routes.length === 1) access[routes[0]].exclusive += amount;
        if (routes.some(id => access[id].direct)) directContainers += amount;
    }
    const stored = snapshot.inventory.rooms[home.name].energy.storage;
    return {samples, capable, producing, drones, containers, storage:drones ? stored : 0,
        access, directContainers};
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
