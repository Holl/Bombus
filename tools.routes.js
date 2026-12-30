// Resolve the preceding tick against its own endpoints, even if a drop vanished.
let previous = new Map(), current = new Map(), lastTick;
const windows = [100, 1500];

function endpoint(map, carrier, action) {
    const target = action.target;
    if (!target) return;
    if (action.method === 'transfer') {
        if (target === map.sinks.storage) return 'storage';
        if (map.sinks.refill.includes(target)) return 'refill';
        return;
    }
    if (carrier.role === 'drone') {
        if (action.method === 'withdraw' && target === carrier.from) return 'withdraw';
        return;
    }
    const pickup = map.pickups[target];
    if (!pickup || !pickup.sources.includes(carrier.from)) return;
    if (action.method === 'withdraw' && pickup.kind === 'containers') return 'withdraw';
    if (action.method === 'pickup' && pickup.kind === 'drops') return 'ground';
}

function sample() {
    return {carrierTicks:0, loadedMoves:0, emptyMoves:0, stopped:0, pickupWait:0,
        deliveryWait:0, fallback:0, pickups:0, withdrawn:0, groundEstimate:0,
        ratedLoad:0, capacity:0, storage:0, refill:0, trips:0, tripEnergy:0,
        outbound:0, returning:0, tripWait:0};
}

function observe(s, last, now, result) {
    s.carrierTicks++;
    const deliveryWait = result.reason === 'noDeliveryDemand' || result.reason === 'destinationFull';
    const pickupWait = ['noPickupEnergy','noStorageEnergy','noEnergy'].includes(result.reason);
    if (last.trip && (pickupWait || deliveryWait)) last.trip.wait++;
    if (result.noDemand && result.type !== 'waiting') s.fallback++;
    else if (deliveryWait) s.deliveryWait++;
    else if (pickupWait) s.pickupWait++;
    else if (result.evidence === 'positionChanged') s[last.energy ? 'loadedMoves' : 'emptyMoves']++;
    else if (['noMovement','noPath','fatigue'].includes(result.reason)) s.stopped++;

    const delta = now.energy - last.energy;
    const {amount, tick, evidence} = result;
    const {end, trip} = last;
    if (amount > 0 && (end === 'ground' ? evidence === 'cargoIncreased' :
        end === 'withdraw' && evidence === 'event')) {
        s.pickups++;
        if (end === 'ground') s.groundEstimate += amount;
        else s.withdrawn += amount;
        if (last.energy !== 0 || delta !== amount) return;
        if (last.capacity >= amount) {
            s.ratedLoad += amount;
            s.capacity += last.capacity;
        }
        // Only a second pickup closes the return leg of a fully delivered load.
        if (trip && !trip.diverted && trip.finished !== undefined) {
            s.trips++;
            s.tripWait += trip.wait;
            s.tripEnergy += trip.load;
            s.outbound += trip.finished - trip.start;
            s.returning += tick - trip.finished;
            // Keep only this Collector's last two complete Storage cycles.
            // Other haulers and direct refills cannot establish her speed.
            if (trip.storage && trip.storage === now.vault) {
                now.cycles = {tick, ticks:tick-trip.start, previous:last.cycles?.ticks,
                    previousTick:last.cycles?.tick};
            }
        }
        return {start:tick, load:amount, delivered:0, wait:0};
    }
    if (amount > 0 && evidence === 'event' && (end === 'storage' || end === 'refill')) {
        if (!trip || trip.finished !== undefined || delta !== -amount) return;
        s[end] += amount;
        if (last.storage && amount === trip.load) trip.storage = last.storage;
        trip.delivered += amount;
        if (!now.energy && trip.delivered === trip.load) trip.finished = tick;
        return trip;
    }
    // A detour can leave identifiable cargo but invalidates cycle timing.
    const working = ['building','upgrading','repairing'].includes(result.type);
    if (delta > 0 || (delta < 0 && !working) || ['collecting','delivering'].includes(result.type)) return;
    if (trip && (working || (result.noDemand && result.type !== 'waiting'))) trip.diverted = true;
    return trip;
}

// Share a single bounded ring between both running totals.
function append(history, s) {
    const report = {};
    for (const size of windows) {
        const total = history[size] || (history[size] = sample());
        const expired = history.count >= size && history.ring[(history.count-size) % 1500];
        for (const field in total) total[field] += s[field] - (expired ? expired[field] : 0);
        const ticks = Math.min(history.count + 1, size);
        const duration = total.outbound + total.returning;
        const delivered = total.storage + total.refill;
        report[size] = Object.assign({}, total, {ticks, delivered,
            deliveredPerTick:delivered / ticks,
            loadFactor:total.capacity ? total.ratedLoad / total.capacity : null,
            meanOutbound:total.trips ? total.outbound / total.trips : null,
            meanReturn:total.trips ? total.returning / total.trips : null,
            meanTripTicks:total.trips ? duration / total.trips : null,
            cycleEnergyPerTick:duration ? total.tripEnergy / duration : null});
    }
    history.ring[history.count++ % 1500] = s;
    return report;
}

function measure(snapshot) {
    const map = snapshot.logistics;
    const {tick, queen} = map;
    if (lastTick !== tick) {
        previous = lastTick === tick - 1 ? current : new Map();
        current = new Map();
        lastTick = tick;
    }
    if (current.has(queen)) return current.get(queen).report;
    const prior = previous.get(queen) || {bees:{}, histories:{}};
    const bees = Object.create(null), histories = {}, samples = {};
    const report = {tick, routes:{}, collectors:Object.create(null)};
    for (const name in map.carriers) {
        const carrier = map.carriers[name];
        const {role, from, energy} = carrier;
        const {id, activity, physical, remoteRoom} = snapshot.colony[name];
        if (!from || carrier.spawning || !activity || !Number.isFinite(energy)) continue;
        const last = prior.bees[name];
        const result = activity.previous;
        const continuous = last && last.id === id && last.from === from && last.role === role &&
            last.remoteRoom === remoteRoom && result && result.tick === tick - 1;
        const issue = map.unresolved[name];
        if (issue && !(continuous && issue.reason === 'unseen')) continue;
        const now = bees[name] = {id, role, from, energy, remoteRoom,
            capacity:physical && physical.capabilities.carry, end:endpoint(map, carrier, activity)};
        if (role === 'collector') {
            now.vault = map.sinks.storage;
            if (now.end === 'storage') now.storage = activity.target;
            if (continuous && last.vault === now.vault && last.capacity === now.capacity) {
                now.cycles = last.cycles;
            }
        }
        if (!continuous) continue;
        if (!samples[from]) {
            samples[from] = sample();
            histories[from] = prior.histories[from] || {ring:[], count:0};
        }
        const s = samples[from];
        const before = s.storage;
        now.trip = observe(s, last, now, result);
        if (now.cycles) report.collectors[name] = now.cycles;
        // Keep the endpoint of the last proven Collector delivery separately
        // from source totals, which can include Workers or a previous Storage.
        if (last.storage && s.storage > before) {
            histories[from].collectorDeposit = {storage:last.storage,tick:result.tick};
        }
    }
    for (const id in samples) {
        const history = histories[id];
        const route = report.routes[id] = append(history, samples[id]);
        const deposit = history.collectorDeposit;
        if (deposit && deposit.storage === map.sinks.storage && tick - deposit.tick <= 1500) {
            route.collectorDeposit = deposit.tick;
        }
    }
    current.set(queen, {bees, histories, report});
    return report;
}

module.exports = {measure};
