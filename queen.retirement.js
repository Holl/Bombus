// The post-Spawn review runs after Bee intents. An empty Worker already
// collecting this tick must finish that load before she can be retired.
const activity = require('tools.activity');
const WINDOW = 100;

function reliable(bee,home,role) {
    return bee?.role === role && bee.room === home && !bee.spawning && bee.ttl > WINDOW &&
        bee.physical?.hits > 0 && bee.physical.hits === bee.physical.hitsMax &&
        bee.physical.capabilities.fatigueRecovery > 0;
}

function coverage(q,source,tick) {
    const id = source.id, route = q.logistics.sources[id];
    const advice = q.staffing.sources[id];
    const demand = q.logistics.transport.sources[id]?.[100];
    if (route?.room !== q.name || route.state !== 'container' || route.drops.length ||
        route.shared.length || route.removedContainers.length || !Number.isFinite(route.pickupEnergy) ||
        !advice || advice.team.pending || advice.team.missing.length ||
        ['unknown','movementLimited','haulLimited','destinationClosed','unserved'].includes(advice.diagnosis) ||
        ['add','replace','restore'].includes(advice.action) ||
        !(demand?.samples >= WINDOW && demand.routeTicks >= WINDOW && demand.minedPerTick > 0) ||
        !(source.capacity > 0)) return;
    if (!route.harvesters.some(name => reliable(q.colony[name],q.name,'harvester') &&
        route.positions[name] === 'onContainer')) return;
    // Never size a route down because the miner was absent or the source ran dry.
    const required = Math.max(source.capacity / ENERGY_REGEN_TIME,demand.minedPerTick);
    let rate = 0, carry = 0;
    for (const name of route.haulers) {
        const bee = q.colony[name];
        if (!reliable(bee,q.name,'collector') || bee.source !== id) continue;
        const cycles = q.logistics.performance.collectors[name];
        if (!(cycles?.previousTick >= tick-WINDOW && cycles.tick > cycles.previousTick &&
            cycles.ticks > 0 && cycles.previous > 0)) continue;
        const capacity = bee.physical.capabilities.carry;
        if (!(capacity > 0)) continue;
        // Include waits and use the slower round trip. A partially filled
        // Collector may run more slowly with a full load on rough terrain.
        const cycle = Math.max(cycles.ticks,cycles.previous);
        if (tick-cycles.tick > cycle + 2) continue;
        rate += capacity / cycle;
        carry += capacity;
    }
    if (rate >= required * 1.1 && route.pickupEnergy <= carry && q.logistics.sinks.storageFree >= carry) {
        return {source:id,carry,rate,required};
    }
}

function review(record,q,room,tick) {
    if (tick !== Game.time || !room.bees.worker?.length || !room.storage ||
        room.recovering !== false || room.spawnResult ||
        record.status !== 'active' || record.home !== q.name || record.lastSeen !== tick ||
        record.policies.retireWorkers === false || tick - record.lastRetirement < WINDOW || q.retirement) return;
    const home = q.realm.home, map = q.logistics;
    if (!home.controllerOwned || home.lastSeen !== tick || home.storage !== room.storage ||
        home.hostiles?.length !== 0 || !(home.storedEnergy > 0 && home.downgrade > WINDOW) ||
        !['summer','fall'].includes(q.season?.current) ||
        ![q.activity,q.staffing,q.lifecycle,q.protections,map,map?.transport,map?.performance]
            .every(r=>r?.tick === tick) || q.protections.emergencies?.length !== 0 ||
        map.sinks.storage !== room.storage) return;
    if (!map.sinks.drones.some(name=>reliable(q.colony[name],q.name,'drone') &&
        q.colony[name].physical.capabilities.carry > 0) ||
        !map.sinks.upgraders.some(name=>reliable(q.colony[name],q.name,'upgrader') &&
            !q.colony[name].accelerated && q.colony[name].physical.capabilities.upgrade > 0)) return;

    for (const source of home.sources) {
        const proof = coverage(q,source,tick);
        if (!proof) continue;
        for (const name of map.sources[source.id].haulers) {
            const worker = q.colony[name], live = Game.creeps[name];
            if (worker?.role !== 'worker' || worker.room !== q.name || worker.source !== source.id ||
                worker.spawning || worker.energy !== 0 || worker.deliveryTarget || worker.workTarget ||
                worker.remoteRoom || worker.targetRoom || !room.bees.worker.includes(name) ||
                !['travelling','waiting'].includes(worker.activity?.type) ||
                !live || live.id !== worker.id || live.my !== true || live.memory.queen !== q.name ||
                live.memory.role !== 'worker' || (live.memory.source?.id || live.memory.source) !== source.id ||
                live.store.getUsedCapacity() !== 0) continue;
            const code = activity.act(live,'suicide');
            q.retirement = {...proof,tick,name,code};
            if (code === OK) record.lastRetirement = tick;
            return;
        }
    }
}

module.exports = {review};
