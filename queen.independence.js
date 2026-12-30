// One Queen's judgment over current Counselor reports. No orders or saved state.
const HISTORY = 1500;
const MIN_SAMPLES = 100;
const localRoles = new Set(['harvester', 'worker', 'collector', 'drone', 'upgrader']);

// Require a working route from a home source. Imported energy, a remote
// delivery or a Drone drawing down old stores cannot prove local production.
function supply(q, risks, missing) {
    const {capable} = q.reserve.supply;
    const {performance, sinks} = q.logistics;
    const trend = q.flows.trends && q.flows.trends[HISTORY];
    const result = {capable:capable.length, samples:trend ? trend.samples : 0,
        producing:[], delivering:[], economy:sinks.storage ? 'transitioning' : 'direct'};
    if (!capable.length) {
        if (q.forecast.unassessed.length) missing.push('unassessedBees');
        else risks.push('noLocalChain');
        return result;
    }
    if (result.samples < MIN_SAMPLES) {
        missing.push('productionHistory');
        return result;
    }
    const routes = performance.routes;
    const distribution = sinks.storage && routes[sinks.storage] && routes[sinks.storage][HISTORY];
    const distributed = q.reserve.supply.drones > 0 && distribution && distribution.refill > 0;
    let observed = false;
    for (const id of capable) {
        if (!(trend.perTick.minedBySource[id] > 0)) continue;
        result.producing.push(id);
        const route = routes[id] && routes[id][HISTORY];
        if (!route) continue;
        if (route.ticks >= MIN_SAMPLES &&
            (!route.storage || (distribution && distribution.ticks >= MIN_SAMPLES))) observed = true;
        if (route.refill > 0 || (route.storage > 0 && distributed)) result.delivering.push(id);
        // A Worker can keep a young Hive independent while Storage comes
        // online. Require both specialized legs before declaring the switch.
        const deposit = routes[id].collectorDeposit;
        if (distributed && distribution.ticks >= MIN_SAMPLES && route.ticks >= MIN_SAMPLES &&
            route.storage > 0 && Number.isSafeInteger(deposit) && deposit < performance.tick &&
            performance.tick - deposit <= HISTORY && q.logistics.sources[id].haulers.some(name => {
                const bee = q.colony[name];
                const power = bee && bee.physical && bee.physical.capabilities;
                return power && bee.role === 'collector' && !bee.spawning && bee.room === q.name &&
                    power.carry > 0 && power.fatigueRecovery > 0;
            })) result.economy = 'centralized';
    }
    if (!result.producing.length) {
        if (capable.every(id => q.logistics.sources[id].energy === 0)) missing.push('awaitingRegeneration');
        else risks.push('noLocalHarvest');
    } else if (!result.delivering.length) {
        // A full spawn pool may simply have had no demand during observation.
        if (observed && q.inventory.spawn.deficit > 0) risks.push('noLocalDelivery');
        else missing.push('deliveryHistory');
    }
    return result;
}

// Keep Workforce's queue timings. For funding, add back the discretionary
// jobs already deducted by the Economist before each essential deadline.
function replacements(q, needsRepair, risks, missing) {
    const {forecast, reserve} = q;
    const result = {count:0, cost:0, firstRisk:null, firstShortfall:null,
        incomeBeforeReplacements:forecast.rate.perTick};
    let optional = 0;
    const projected = forecast.complete && Number.isFinite(forecast.rate.perTick);
    if (!projected) missing.push('replacementForecast');
    for (const job of forecast.deadlines) {
        if (q.colony?.[job.name]?.accelerated || (!localRoles.has(job.role) && !(needsRepair && job.role === 'carpenter'))) {
            optional += job.cost;
            continue;
        }
        result.count++;
        result.cost += job.cost;
        if (job.risk && !result.firstRisk) {
            result.firstRisk = {name:job.name, dueIn:job.dueIn, risk:job.risk};
            risks.push('replacementRisk');
        }
        if (projected && !Number.isFinite(job.projectedBalance)) {
            if (!missing.includes('replacementForecast')) missing.push('replacementForecast');
        } else if (projected && !result.firstShortfall) {
            const remaining = job.projectedBalance + optional - reserve.excludedStored;
            if (remaining < reserve.target) {
                result.firstShortfall = {name:job.name, dueIn:job.dueIn, gap:reserve.target - remaining};
                risks.push('replacementShortfall');
            }
        }
    }
    // These local roles have ordinary lifetimes. Compare recurring costs
    // separately from the scheduled bills so no replacement is paid twice.
    result.energyPerTick = result.count ? result.cost / CREEP_LIFE_TIME : 0;
    if (projected && forecast.rate.perTick < result.energyPerTick) risks.push('unsustainableReplacements');
    return result;
}

function assess(q, tick) {
    const {composition, lifecycle, forecast, reserve, inventory, flows, logistics, realm} = q;
    const maintenance = realm && realm.maintenance;
    const inputs = [composition, lifecycle, forecast, reserve, inventory, flows, logistics,
        logistics && logistics.performance, maintenance];
    if (inputs.some(input => !input || input.tick !== tick)) {
        return {tick, status:'unknown', reasons:['missingCurrentReport']};
    }
    const risks = [], missing = [];
    const services = composition.homeServices;
    const recovery = {activeSpawns:lifecycle.summary.activeSpawns, starters:services.starters,
        blocked:reserve.blocked, busy:reserve.busy, target:reserve.target, shortfall:reserve.shortfall};
    if (!forecast.complete) missing.push('incompleteForecast');
    // During warm-up the Economist prices an entire fallback chain. Do not
    // turn that precaution alone into a new failure after a runtime reset.
    if (reserve.shortfall > 0 && forecast.complete &&
        (reserve.supply.samples >= MIN_SAMPLES || reserve.eligible < reserve.costs.starter)) {
        risks.push('recoveryShortfall');
    }
    const controller = {capable:services.controller, downgradeIn:forecast.hiveWork.downgradeIn};
    if (!Number.isFinite(controller.downgradeIn)) missing.push('controllerTimer');
    else if (controller.downgradeIn <= lifecycle.horizon) risks.push('downgradeSoon');
    if (!controller.capable && !forecast.unassessed.length) risks.push('controllerUncovered');

    // Inspect only the Architect's priority queues, never rescan the Realm.
    const essential = id => {
        const asset = maintenance.byId[id];
        return asset.room === q.name && asset.essential;
    };
    const urgent = maintenance.priorities.urgent.filter(essential);
    const soon = maintenance.priorities.soon.filter(essential);
    const infrastructure = {urgent, soon, repairers:services.repair};
    if (!maintenance.complete) missing.push('incompleteMaintenance');
    if (urgent.length) risks.push('urgentInfrastructure');
    if ((urgent.length || soon.length) && !services.repair && !forecast.unassessed.length) {
        risks.push('repairsUncovered');
    }

    const production = supply(q, risks, missing);
    const renewal = replacements(q, urgent.length || soon.length, risks, missing);
    // A busy or temporarily empty spawn can recover. A blocked Starter cannot.
    if (reserve.blocked) risks.unshift('cannotSpawnStarter');
    const status = reserve.blocked ? 'dependent' : risks.length ? 'fragile' :
        missing.length ? 'unknown' : 'independent';
    return {tick, status, complete:missing.length === 0, reasons:risks.concat(missing), supply:production, recovery,
        replacements:renewal, controller, infrastructure};
}

module.exports = {assess};
