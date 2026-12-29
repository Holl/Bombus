// Shared evidence for the Queen and her Counselors. No spawn or building policy.
const RECENT = 100;
const LONG = 1500;
const MIN_LOAD = 0.9;
const MIN_HISTORY = 300;

function frequent(count, recent) {
    return recent.carrierTicks > 0 && count >= recent.carrierTicks / 4;
}

function sourceDiagnosis(source, demand, history) {
    const recent = history && history[RECENT];
    const short = demand[RECENT], long = demand[LONG];
    const evidence = {
        destinationOpen:demand.destinationOpen, pickupEnergy:source.pickupEnergy,
        sourceEnergy:source.energy, miners:source.harvesters.length, mobile:demand.mobile,
        stockedTicks:source.stockedTicks, pickupState:source.state,
        availableCarry:demand.availableCarry, samples:short.samples,
        minedPerTick:short.minedPerTick, deliveredPerTick:short.deliveredPerTick,
        carrierTicks:recent ? recent.carrierTicks : 0, routeTicks:short.routeTicks,
        stopped:recent ? recent.stopped : null, pickupWait:recent ? recent.pickupWait : null,
        noDemand:recent ? recent.deliveryWait + recent.fallback : null,
        recentCarryGap:short.carryGap, recentLoadFactor:short.loadFactor,
        longSamples:long.samples, longRouteTicks:long.routeTicks,
        longMinedPerTick:long.minedPerTick, longDeliveredPerTick:long.deliveredPerTick,
        trips:long.trips, loadFactor:long.loadFactor, carryGap:long.carryGap
    };
    const result = (status, reason) => ({status, reason, evidence});
    // Instant observations remain useful while histories are warming up.
    if (demand.destinationOpen === false) return result('destinationClosed','noReceivingSpace');
    if (demand.destinationOpen !== true) return result('unknown','missingDestination');
    if (source.pickupEnergy === null) return result('unknown','ambiguousPickupStock');
    if (demand.availableCarry === null) return result('unknown','missingCarrierProfile');
    if (!demand.mobile && source.pickupEnergy > 0) return result('unserved','noMobileHauler');
    if (!source.harvesters.length && !source.pickupEnergy) return result('noMiner','noAssignedHarvester');
    if (!source.pickupEnergy && source.energy === 0) return result('depleted','awaitingRegeneration');
    if (short.samples < RECENT) return result('unknown','insufficientProductionHistory');
    if (!source.pickupEnergy && source.energy > 0 && short.minedPerTick === 0) {
        return result('productionLimited','noRecentMining');
    }
    if (!recent || recent.ticks < RECENT) return result('unknown','insufficientRouteHistory');
    if (frequent(evidence.noDemand, recent)) return result('demandLimited','frequentDeliveryWaitOrFallback');
    if (frequent(recent.stopped, recent)) return result('movementLimited','frequentStops');
    if (frequent(recent.pickupWait, recent)) return result('pickupLimited','frequentPickupWait');
    if (!long.trips || long.loadFactor === null) return result('unknown','missingCycleEvidence');

    // Demand can reopen after a long closure. A theoretical gap alone is insufficient.
    if (source.stockedTicks >= RECENT && short.minedPerTick > short.deliveredPerTick) {
        if (evidence.noDemand || recent.pickupWait) return result('inconclusive','intermittentWaits');
        if (Math.min(long.samples, long.routeTicks) < MIN_HISTORY) {
            return result('inconclusive','shortBaseline');
        }
        if (long.trips < 2) return result('inconclusive','tooFewTrips');
        if (short.loadFactor === null) return result('inconclusive','missingRecentLoads');
        if (long.loadFactor < MIN_LOAD || short.loadFactor < MIN_LOAD) return result('inconclusive','partialLoads');
        if (long.carryGap > 0 && long.minedPerTick > long.deliveredPerTick &&
            (short.carryGap === null || short.carryGap > 0)) {
            return result('haulLimited','persistentStockAndCapacityGap');
        }
        return result('inconclusive','stockWithoutConfirmedGap');
    }
    if (short.deliveredPerTick > 0 && short.deliveredPerTick >= short.minedPerTick) {
        return result('keepingUp','deliveriesCoverRecentMining');
    }
    return result('inconclusive','noSustainedPattern');
}

function distribution(snapshot) {
    const {sinks, transport, performance} = snapshot.logistics;
    if (!sinks.storage) return null;
    const energy = snapshot.realm.home.storedEnergy;
    const route = performance.routes[sinks.storage];
    const recent = route && route[RECENT];
    let mobile = 0, unknown = 0;
    for (const name of sinks.drones) {
        const bee = snapshot.colony[name];
        if (bee.spawning) continue;
        const power = bee.physical && bee.physical.capabilities;
        if (!power || !Number.isFinite(power.carry) || !Number.isFinite(power.fatigueRecovery)) unknown++;
        else if (power.carry > 0 && power.fatigueRecovery > 0) mobile++;
    }
    const evidence = {energy, refillFree:transport.refillFree, mobile, unknown};
    if (!transport.refillFree) return {status:'noRefillDemand', evidence};
    if (!Number.isFinite(energy)) return {status:'unknown', evidence};
    if (!energy) return {status:'emptyStorage', evidence};
    if (!mobile) return {status:unknown ? 'unknown' : 'noMobileDrone', evidence};
    if (!recent || recent.ticks < RECENT) return {status:'unknown', evidence};
    evidence.stopped = recent.stopped;
    evidence.carrierTicks = recent.carrierTicks;
    evidence.delivered = recent.refill;
    if (frequent(recent.stopped, recent)) return {status:'movementLimited', evidence};
    return {status:recent.refill ? 'delivering' : 'inconclusive', evidence};
}

function diagnose(snapshot) {
    const {tick, sources, transport, performance} = snapshot.logistics;
    const report = {tick, sources:{}, counts:{}, distribution:null};
    const fresh = transport.tick === tick && performance.tick === tick;
    for (const id in sources) {
        const demand = transport.sources[id];
        const entry = fresh && demand ? sourceDiagnosis(sources[id], demand, performance.routes[id]) :
            {status:'unknown', reason:'missingCurrentReport'};
        report.sources[id] = entry;
        report.counts[entry.status] = (report.counts[entry.status] || 0) + 1;
    }
    if (fresh) report.distribution = distribution(snapshot);
    return report;
}

module.exports = {diagnose};
