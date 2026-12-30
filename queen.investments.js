// Independent comparisons for the Queen. No ranking, allocation or orders.
const HORIZON = 1500;

function funding(snapshot) {
    const {contribution, realm} = snapshot;
    const {construction, maintenance} = realm;
    // Remote improvements compete with imperial projects. Only immediate
    // losses and essential infrastructure repairs take precedence.
    const remoteWork = construction.summary.remaining - construction.hive.remaining;
    const remoteRepairs = maintenance.summary.repairEnergy - maintenance.hive.repairEnergy;
    let essentialRemote = 0;
    for (const item of Object.values(maintenance.byId || {})) {
        if (item.room === realm.home.name || item.fortification) continue;
        if (item.reason === 'imminentDecay' || (item.essential && ['urgent','soon'].includes(item.priority))) {
            essentialRemote += item.repairEnergy;
        }
    }
    const survival = maintenance.summary.rampartSurvivalEnergy;
    const holds = contribution.reasons.slice();
    if (!construction.complete) holds.push('incompleteConstruction');
    if (!maintenance.complete) holds.push('incompleteMaintenance');
    const known = !holds.some(reason => ['invalidLedger','incompleteEvidence',
        'incompleteConstruction','incompleteMaintenance','awaitingAssessment'].includes(reason)) &&
        [contribution.available, remoteWork, remoteRepairs, survival].every(n => Number.isSafeInteger(n) && n >= 0);
    const essentialMargin = known ? contribution.available - essentialRemote - survival : null;
    const margin = known ? contribution.available - remoteWork - remoteRepairs - survival -
        (contribution.optionalWork || 0) : null;
    return {eligible:contribution.eligible, protectedReserve:contribution.reserve,
        homeObligations:contribution.local, optionalWork:contribution.optionalWork || 0, committed:contribution.committed,
        incomeAfterMaintenance:contribution.incomeAfterMaintenance,
        uncommitted:known ? contribution.available : null, remoteWork, remoteRepairs,
        rampartSurvival:survival, essentialRemote, essentialMargin, margin, holds};
}

function upkeep(type, home) {
    switch (type) {
        case 'container':
            return CONTAINER_DECAY * REPAIR_COST / (home ? CONTAINER_DECAY_TIME_OWNED : CONTAINER_DECAY_TIME);
        case 'road': return ROAD_DECAY_AMOUNT * REPAIR_COST / ROAD_DECAY_TIME;
        case 'rampart': return RAMPART_DECAY_AMOUNT * REPAIR_COST / RAMPART_DECAY_TIME;
        default: return 0;
    }
}

// Gross capacity of the proposed structures only. An RCL change can separately
// upgrade existing extensions, which is not a benefit of new construction.
function capacityGain(type, count, level) {
    switch (type) {
        case 'extension': return {spawnEnergy:count * EXTENSION_ENERGY_CAPACITY[level]};
        case 'spawn': return {spawnEnergy:count * SPAWN_ENERGY_CAPACITY, spawns:count};
        case 'storage': return {storage:count * STORAGE_CAPACITY};
        case 'container': return {storage:count * CONTAINER_CAPACITY};
        default: return null;
    }
}

function assessRoom(snapshot, name, availability, work, budget, home) {
    const {capacity, sources} = availability;
    const local = snapshot.composition.byLocation[name];
    const power = !local ? 0 : local.unassessed ? null : local.capabilities.build;
    const pace = work.status === 'building' ? work.rates[100].perTick : null;
    const report = {buildPower:power, observedPace:pace, backlog:work.remaining,
        units:{}, layout:{}, nextLevel:{}, sources:{}};

    function estimate(type, count, level = capacity.level) {
        const rule = capacity.byType[type];
        const cost = rule && rule.baseCost;
        const energy = Number.isFinite(cost) ? count * cost : null;
        const decayPerTick = count * upkeep(type, home);
        return {count, level, energy, gain:capacityGain(type, count, level),
            decayPerTick, terrainDependent:type === 'road',
            marginAfter:energy === null || budget.margin === null ? null : budget.margin - energy,
            workTicks:energy !== null && power > 0 ? Math.ceil(energy / power) : null,
            extraTicksAtPace:energy !== null && pace > 0 ? Math.ceil(energy / pace) : null,
            breakEvenPerTick:energy === null ? null : energy / HORIZON + decayPerTick};
    }

    if (capacity) {
        for (const type in capacity.byType) {
            if (capacity.byType[type].available > 0) report.units[type] = estimate(type, 1);
        }
        if (home) {
            for (const type in capacity.nextLevel) {
                report.nextLevel[type] = estimate(type, capacity.nextLevel[type], capacity.level + 1);
            }
            const gaps = {};
            for (const tile of availability.plan.missing || []) {
                const group = gaps[tile.type] || (gaps[tile.type] = []);
                group.push(tile);
            }
            for (const type in gaps) {
                const tiles = gaps[type];
                const rule = capacity.byType[type];
                const available = rule ? rule.available : null;
                report.layout[type] = Object.assign(estimate(type, tiles.length), {
                    tiles, withinLimit:available === null ? null : tiles.length <= available,
                    occupied:tiles.filter(t => t.occupants.length).length,
                    outsideRoom:tiles.filter(t => !t.inRoom).length
                });
            }
        }
    }

    const availabilityTick = snapshot.realm.availability.tick;
    const {transport} = snapshot.logistics;
    const staffing = snapshot.staffing;
    for (const id in sources) {
        const source = snapshot.logistics.sources[id];
        const route = transport && transport.tick === availabilityTick && transport.sources[id];
        const staff = staffing && staffing.tick === availabilityTick && staffing.sources[id];
        const next = staff && staff.team.next;
        const trend = route && route[HORIZON];
        const evidence = report.sources[id] = {coverage:sources[id],
            container:sources[id] === 'ground' ? report.units.container || null : null,
            groundEnergy:source.groundEnergy, decayEstimate:source.decayEstimate,
            cycleTicks:null, cycleWithoutNext:null, ticksToSave:null};
        // How much faster would this route have to become to absorb the next
        // retirement? No assumption that a road would achieve that improvement.
        if (!next || staff.team.missing.length || staff.team.pending || !trend ||
            Math.min(trend.samples, trend.routeTicks) < 300 || trend.trips < 2 ||
            !(trend.loadFactor > 0 && trend.minedPerTick > 0 && trend.cycleTicks > 0)) continue;
        const remaining = staff.team.carry - next.carry;
        evidence.departure = next.name;
        evidence.cycleTicks = trend.cycleTicks;
        evidence.cycleWithoutNext = remaining * trend.loadFactor / trend.minedPerTick;
        if (remaining > 0) evidence.ticksToSave = Math.max(0, trend.cycleTicks - evidence.cycleWithoutNext);
    }
    return report;
}

function assess(snapshot) {
    const {realm, contribution} = snapshot;
    const {availability, construction, maintenance} = realm;
    const tick = availability.tick;
    if ([construction, maintenance, contribution].some(r => r.tick !== tick)) return null;
    const budget = funding(snapshot);
    const report = {tick, horizon:HORIZON, funding:budget, remotes:{}};
    report.hive = assessRoom(snapshot, realm.home.name, availability.hive, construction.hive, budget, true);
    for (const name in availability.remotes) {
        const entry = availability.remotes[name];
        const remote = construction.remotes[name];
        report.remotes[name] = {status:entry.status, lastSeen:entry.lastSeen,
            estimates:entry.availability && remote && remote.work ?
                assessRoom(snapshot, name, entry.availability, remote.work, budget, false) : null};
    }
    return report;
}
module.exports = {assess};
