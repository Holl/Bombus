// Test one temporary interruption at a time. No new scans, orders or history.
const HISTORY = 1500;

// The balance is linear between bills. Check the deadlines, including jobs
// due now, and solve for the first unfunded whole tick without simulating ticks.
function funding(opening, rate, deadlines, horizon, target) {
    let paid = 0, minimum = opening;
    let firstGapIn = opening < 0 ? 0 : null;
    function check(at, cost) {
        const before = opening - paid + rate * at;
        if (firstGapIn === null) {
            if (before < 0) firstGapIn = Math.floor((opening - paid) / -rate) + 1;
            else if (before < cost) firstGapIn = at;
        }
        paid += cost;
        minimum = Math.min(minimum, before - cost);
    }
    for (const job of deadlines) {
        if (job.dueIn > horizon) break;
        check(job.dueIn, job.cost);
    }
    check(horizon, 0);
    const status = firstGapIn !== null ? 'exposed' : minimum < target ? 'buffered' : 'resilient';
    return {status, opening, rate, due:paid, minimum, firstGapIn};
}

// Delay new starts on one Spawn. Preserve current jobs, Workforce's travel
// estimates, deadline order and the one-start-per-Queen-per-tick constraint.
function spawnPause(lanes, paused, deadlines, horizon) {
    const free = lanes.map(lane => lane === paused ? Math.max(lane.free, horizon) : lane.free);
    let next = 0;
    for (const job of deadlines) {
        if (job.dueIn > horizon) break;
        let first = 0;
        for (let i = 1; i < free.length; i++) if (free[i] < free[first]) first = i;
        const start = Math.max(next, free[first]);
        if (start > job.dueIn) return {status:'exposed', missed:job.name, dueIn:job.dueIn, startIn:start};
        free[first] = start + job.spawnTicks;
        next = start + 1;
    }
    const backup = lanes.some(lane => lane !== paused && lane.free < horizon);
    return {status:backup ? 'resilient' : 'buffered', missed:null};
}

function assess(q, tick) {
    const {independence, economicHealth, forecast, reserve, lifecycle, flows, logistics, composition} = q;
    const unknown = reason => ({tick, status:'unknown', reasons:[reason]});
    const transport = logistics && logistics.transport;
    const performance = logistics && logistics.performance;
    if ([independence, economicHealth, forecast, reserve, lifecycle, flows, logistics, transport, performance,
        composition].some(r => !r || r.tick !== tick)) return unknown('missingCurrentReport');
    if (independence.status === 'unknown' || economicHealth.status === 'unknown' ||
        !forecast.complete || !flows.trends) return unknown('incompleteAssessment');

    const {horizon, spawnAvailability, summary} = lifecycle;
    const {supply, eligible, target} = reserve;
    const {deadlines} = forecast;
    const {committed} = economicHealth.funding;
    const trend = flows.trends[HISTORY];
    if (flows.status !== 'observed' || !trend || trend.samples < 100 || !Number.isFinite(trend.perTick.harvested) ||
        !Number.isFinite(forecast.rate.perTick)) return unknown('insufficientHistory');
    if (![eligible, target, committed, reserve.movable, supply.directContainers, horizon].every(
        n => Number.isSafeInteger(n) && n >= 0)) return unknown('incompleteFunding');
    if (!spawnAvailability || spawnAvailability.length !== summary.activeSpawns ||
        spawnAvailability.some(lane => !Number.isFinite(lane.free))) return unknown('spawnAvailability');
    for (const job of deadlines) {
        if (job.dueIn > horizon) break;
        if (!Number.isFinite(job.spawnTicks) || job.spawnTicks <= 0) return unknown('spawnTiming');
    }

    // Loose energy is outside opening funds. Decay can consume the remaining
    // harvest, but cannot continue draining containers once harvesting stops.
    const decay = trend.perTick.decayEstimate;
    const drain = forecast.rate.runningCosts - Math.min(0, trend.perTick.unexplained);
    const delivering = new Set(independence.supply.delivering);
    const home = {}, remotes = {}, spawns = {};
    let harvest = 0, viaDrone = 0, direct = 0;
    for (const id of delivering) {
        const access = supply.access[id];
        const rate = trend.perTick.minedBySource[id];
        if (!access || !(rate > 0)) return unknown('localRoute');
        harvest += rate;
        const route = performance.routes[id] && performance.routes[id][HISTORY];
        if (access.direct && route && route.refill > 0) direct++;
        else viaDrone += rate;
    }
    for (const room in logistics.rooms) {
        if (room === q.name) continue;
        const entry = logistics.rooms[room];
        if (entry.status !== 'visible') return unknown('remoteCoverage');
        let rate = 0;
        for (const id of entry.sources) {
            const route = transport.sources[id];
            const crew = composition.bySource[id];
            if (!route || !route[HISTORY] || !crew) return unknown('remoteRoute');
            if (crew.allocated.harvest > 0 && route.mobile && route[HISTORY].deliveredPerTick > 0) {
                rate += route[HISTORY].minedPerTick;
            }
        }
        harvest += rate;
        remotes[room] = {lostPerTick:rate};
    }
    if (![harvest, drain, decay].every(n => Number.isFinite(n) && n >= 0)) {
        return unknown('incompleteFunding');
    }

    const opening = eligible - committed;
    function interruption(lostPerTick, inaccessible, remainingRoutes) {
        const income = Math.max(0, harvest - lostPerTick - decay);
        const result = funding(opening - inaccessible, income - drain, deadlines, horizon, target);
        if (!remainingRoutes && result.status === 'resilient') result.status = 'buffered';
        return Object.assign(result, {lostPerTick, inaccessible, remainingRoutes});
    }
    const baseline = interruption(0, 0, delivering.size);
    const reasons = [];
    let status = 'resilient';
    function record(reason, result) {
        if (result.status === 'resilient') return;
        reasons.push(reason);
        if (result.status === 'exposed' || status === 'resilient') status = result.status;
    }
    record('baselineFunding', baseline);
    if (reserve.blocked || !delivering.size) record('localRecovery', {status:'exposed'});
    else if (independence.status === 'fragile') record('existingFragility', {status:'buffered'});
    for (const id in supply.access) {
        const lost = delivering.has(id) ? trend.perTick.minedBySource[id] : 0;
        const exclusive = supply.access[id].exclusive;
        if (!lost && !exclusive) continue;
        home[id] = interruption(lost, exclusive, delivering.size - Number(delivering.has(id)));
        record('homeRoute:' + id, home[id]);
    }
    for (const room in remotes) {
        remotes[room] = interruption(remotes[room].lostPerTick, 0, delivering.size);
        record('remote:' + room, remotes[room]);
    }
    let drone = null;
    if (logistics.sinks.storage && supply.drones) {
        const last = supply.drones === 1;
        drone = last ? interruption(viaDrone, reserve.movable - supply.directContainers, direct) :
            interruption(0, 0, delivering.size);
        drone.remainingDrones = supply.drones - 1;
        record('drone', drone);
    }
    for (const lane of spawnAvailability) {
        spawns[lane.name] = spawnPause(spawnAvailability, lane, deadlines, horizon);
        record('spawn:' + lane.name, spawns[lane.name]);
    }
    const {capable, downgradeIn} = independence.controller;
    if (!Number.isFinite(downgradeIn)) return unknown('controllerTimer');
    const controller = {remaining:Math.max(0, capable - 1), downgradeIn,
        status:capable > 1 ? 'resilient' : !capable || downgradeIn <= horizon ? 'exposed' : 'buffered'};
    record('controller', controller);

    // A simultaneous stop at all sources is a separate endurance estimate.
    const noHarvest = funding(opening, -drain, deadlines, HISTORY, target);
    noHarvest.horizon = HISTORY;
    return {tick, status, reasons, horizon, recoveryTarget:target, committed,
        baseline, home, remotes, drone, spawns, controller, noHarvest};
}

module.exports = {assess,funding,spawnPause};
