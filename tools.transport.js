// Capacity is energy in circulation. Keep production, travel and demand for
// immediate delivery separate so a full Hive cannot inflate the estimate.
function estimate(id, trend, route, availableCarry) {
    const samples = trend ? trend.samples : 0;
    const minedPerTick = samples ? trend.perTick.minedBySource[id] || 0 : null;
    const trips = route ? route.trips : 0;
    // Remove only explicit endpoint waits belonging to the completed cycles.
    // Terrain, fatigue, repeated stops and split deliveries still cost time.
    const cycleTicks = trips ? (route.outbound + route.returning - route.tripWait) / trips : null;
    const requiredCarry = minedPerTick === null || cycleTicks === null ? null : minedPerTick * cycleTicks;
    return {samples, minedPerTick, routeTicks:route ? route.ticks : 0, trips, cycleTicks,
        requiredCarry,
        carryGap:requiredCarry === null || availableCarry === null ? null : requiredCarry - availableCarry,
        maxCycleTicks:minedPerTick > 0 && availableCarry !== null ? availableCarry / minedPerTick : null,
        fullLoadPerTick:cycleTicks && availableCarry !== null ? availableCarry / cycleTicks : null,
        deliveredPerTick:route ? route.deliveredPerTick : null,
        loadFactor:route ? route.loadFactor : null};
}

function assess(snapshot) {
    const {logistics, colony, flows} = snapshot;
    const {tick, sinks, performance} = logistics;
    const trends = flows.tick === tick && flows.trends;
    const refillFree = snapshot.realm.home.demand.reduce((sum, target) => sum + target.thirst, 0);
    const sources = {};
    for (const id in logistics.sources) {
        const route = logistics.sources[id];
        let knownCarry = 0, mobile = 0, inbound = false;
        const unknown = [];
        for (const name of route.haulers) {
            const bee = colony[name];
            if (bee.spawning) continue;
            if (bee.role === 'collector' || bee.role === 'worker') inbound = true;
            const power = bee.physical && bee.physical.capabilities;
            if (!power || !Number.isFinite(power.carry) || !Number.isFinite(power.fatigueRecovery)) {
                unknown.push(name);
            } else if (power.carry > 0 && power.fatigueRecovery > 0) {
                knownCarry += power.carry;
                mobile++;
            }
        }
        const availableCarry = unknown.length ? null : knownCarry;
        let destinationOpen = refillFree > 0;
        if (!destinationOpen && inbound && sinks.storage) {
            destinationOpen = Number.isFinite(sinks.storageFree) ? sinks.storageFree > 0 : null;
        }
        const entry = sources[id] = {room:route.room, mobile, knownCarry, unknown, availableCarry, destinationOpen};
        const history = performance.tick === tick && performance.routes[id];
        for (const size of [100,1500]) {
            entry[size] = estimate(id, trends && trends[size], history && history[size], availableCarry);
        }
    }
    return {tick, refillFree, sources};
}

module.exports = {assess};
