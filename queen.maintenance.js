// Architect assessment only. The Economist already accounts for home repairs.
const URGENT_TICKS = 100;
const URGENT_FRACTION = 0.25;
const SOON_FRACTION = 0.60;

function totals() {
    return {built:0, healthy:0, routine:0, soon:0, urgent:0, unknown:0,
        fortifications:0, ungraded:0, repairHits:0, repairEnergy:0,
        rampartSurvivalEnergy:0, decayEnergyPerTick:0, missingTimers:0};
}

// Baseline natural decay only. Road traffic may advance the next decay.
function decay(asset, home) {
    let amount, interval;
    switch (asset.type) {
        case 'road':
            // Maximum hits and decay share the same terrain multiplier.
            amount = ROAD_DECAY_AMOUNT * asset.hitsMax / ROAD_HITS;
            interval = ROAD_DECAY_TIME;
            break;
        case 'container':
            amount = CONTAINER_DECAY;
            interval = home ? CONTAINER_DECAY_TIME_OWNED : CONTAINER_DECAY_TIME;
            break;
        case 'rampart':
            amount = RAMPART_DECAY_AMOUNT;
            interval = RAMPART_DECAY_TIME;
            break;
        default: return null;
    }
    const timer = asset.ticksToDecay;
    const nextIn = Number.isFinite(timer) && timer >= 0 ? timer : null;
    const events = Math.ceil(asset.hits / amount);
    return {amount, interval, nextIn, failureIn:nextIn === null ? null : nextIn + (events - 1) * interval};
}

function classify(item) {
    const {fraction, decay, fortification, essential} = item;
    if (decay && decay.failureIn !== null && decay.failureIn <= URGENT_TICKS) {
        return ['urgent','imminentDecay'];
    }
    if (fortification) {
        if (item.survivalEnergy > 0) return ['soon','nextDecayLethal'];
        return ['ungraded','noDefenseTarget'];
    }
    if (fraction === 1) return ['healthy','intact'];
    if (fraction <= URGENT_FRACTION) return ['urgent','lowIntegrity'];
    if (fraction <= SOON_FRACTION) return ['soon','substantialWear'];
    if (essential && !decay) return ['soon','essentialStructureDamaged'];
    return ['routine','minorWear'];
}

// Same damage assessment for the Queen's early work review and the full
// Architect report. The caller provides the Census context for this asset.
function condition(asset, home, soleContainer) {
    const {type,hits,hitsMax} = asset;
    const essential = type === 'spawn' || type === 'storage' || type === 'tower' || soleContainer;
    const loss = decay(asset,home);
    const minimum = type === 'rampart' ? Math.max(0, loss.amount + 1 - hits) : 0;
    const item = {essential,fraction:hits/hitsMax,decay:loss,
        fortification:type === 'rampart' || type === 'constructedWall'};
    if (item.fortification) item.survivalEnergy = Math.ceil(minimum * REPAIR_COST);
    [item.priority,item.reason] = classify(item);
    return item;
}

function assessRoom(inventory, home, report) {
    const summary = totals();
    const soleContainers = new Set();
    for (const source of Object.values(inventory.sources)) {
        if (source.containers.length === 1) soleContainers.add(source.containers[0]);
    }
    let indexed = 0;
    for (const id in inventory.byId) {
        const entry = inventory.byId[id];
        if (entry.kind !== 'built') continue;
        indexed++;
        const asset = entry.record;
        const {type, hits, hitsMax} = asset;
        const fortification = type === 'constructedWall' || type === 'rampart';
        if (fortification) summary.fortifications++;
        const item = report.byId[id] = {id, room:inventory.room, type, hits, hitsMax, fortification};
        if (!Number.isFinite(hits) || !Number.isFinite(hitsMax) || hitsMax <= 0 ||
            hits <= 0 || hits > hitsMax || !type) {
            summary.unknown++;
            item.priority = 'unknown';
            item.reason = 'invalidObservation';
            continue;
        }
        Object.assign(item,condition(asset,home,soleContainers.has(id)));
        if (item.decay) {
            if (item.decay.nextIn === null) summary.missingTimers++;
            summary.decayEnergyPerTick += item.decay.amount * REPAIR_COST / item.decay.interval;
        }
        if (fortification) {
            // Keep a rampart standing through one decay. Its defense target is a separate decision.
            summary.rampartSurvivalEnergy += item.survivalEnergy;
        } else {
            item.repairHits = hitsMax - hits;
            item.repairEnergy = Math.ceil(item.repairHits * REPAIR_COST);
            summary.repairHits += item.repairHits;
            summary.repairEnergy += item.repairEnergy;
        }
        summary[item.priority]++;
        if (report.priorities[item.priority]) report.priorities[item.priority].push(id);
    }
    summary.built = inventory.totals.built;
    summary.unknown += summary.built - indexed;
    for (const field in summary) report.summary[field] += summary[field];
    return summary;
}

function assess(infrastructure) {
    const report = {tick:infrastructure.tick, summary:totals(), byId:Object.create(null),
        priorities:{urgent:[], soon:[], routine:[]}, remotes:{},
        excludedRooms:infrastructure.summary.excludedRooms.slice()};
    report.hive = assessRoom(infrastructure.hive, true, report);
    for (const name in infrastructure.remotes) {
        const remote = infrastructure.remotes[name];
        report.remotes[name] = {status:remote.status, lastSeen:remote.lastSeen,
            summary:remote.inventory ? assessRoom(remote.inventory, false, report) : null};
    }
    report.complete = infrastructure.summary.complete && !report.summary.unknown && !report.summary.missingTimers;
    // Rank the time-sensitive queues only. Routine work keeps observation order.
    const deadline = item => item.decay && item.decay.failureIn !== null ? item.decay.failureIn : Infinity;
    function rank(a, b) {
        const left = report.byId[a], right = report.byId[b];
        return Math.min(deadline(left), URGENT_TICKS + 1) - Math.min(deadline(right), URGENT_TICKS + 1) ||
            right.essential - left.essential || deadline(left) - deadline(right) ||
            left.fraction - right.fraction || a.localeCompare(b);
    }
    report.priorities.urgent.sort(rank);
    report.priorities.soon.sort(rank);
    return report;
}

// Compare the Queen's essential repair queue with observed exposure.
// A structure needing protection and repairs can serve both objectives.
function sharedAssets(q,items,current,room) {
    const maintenance = current(q.realm.maintenance);
    const exposure = current(q.security && q.security.exposure);
    const independence = current(q.independence);
    const queue = independence && independence.infrastructure;
    const duties = new Set(items.map(p => p.objective));
    if (room !== q.name || !maintenance || !queue || !exposure || !exposure.hive ||
        !duties.has('preserveEssentialInfrastructure') || !duties.has('protectRealm')) return null;
    const local = exposure.hive;
    const shared = [];
    let missing = !maintenance.complete || local.unassessed.length || local.unlocated.length ||
        Object.values(local.missing || {}).some(Boolean) || duties.size > 2;
    for (const id of queue.urgent.concat(queue.soon)) {
        const asset = local.structures[id];
        const repair = maintenance.byId[id];
        // Exposure indexes only assets near a contact.
        if (!repair || repair.room !== room) missing = true;
        else if (asset && asset.exposed) shared.push({id,type:repair.type,priority:repair.priority});
    }
    if (shared.length) return {status:'shared',reason:'exposedRepairTargets',shared,partial:!!missing};
    return missing ? null : {status:'covered',reason:'noExposedRepairTargets',shared};
}

module.exports = {assess,sharedAssets,condition};
