// Advisory replacement scenario. The Queen's existing orders remain untouched.
const horizons = [0, 100, 500, 1500];

function hiveWork(snapshot) {
    const {hive, realm} = snapshot;
    const work = {construction:0, repairs:0, fortifications:0, towerRefill:0,
        downgradeIn:Number.isFinite(realm.home.downgrade) ? realm.home.downgrade : null,
        unknownSites:[]};
    for (const site of hive.sites) {
        if (!Number.isFinite(site.total) || !Number.isFinite(site.progress)) {
            work.unknownSites.push(site.id);
        } else work.construction += Math.max(0, site.total - site.progress);
    }
    const towers = new Set();
    for (const asset of hive.structures) {
        if (asset.type === STRUCTURE_TOWER) towers.add(asset.id);
        if (!(asset.hits < asset.hitsMax)) continue;
        // Fortifications have very large maximums. Do not assume a target.
        if (asset.type === STRUCTURE_WALL || asset.type === STRUCTURE_RAMPART) {
            work.fortifications++;
        } else work.repairs += Math.ceil((asset.hitsMax - asset.hits) * REPAIR_COST);
    }
    for (const demand of realm.home.demand) {
        if (towers.has(demand.id)) work.towerRefill += demand.thirst;
    }
    return work;
}

// No assumed future aid or exports. Historical non-spawn spending already
// includes ongoing construction, repairs, controller upkeep and defense.
function operatingRate(flows, horizon) {
    const trend = flows.trends && flows.trends[horizon];
    const samples = trend ? trend.samples : 0;
    if (samples < 100) return {samples, perTick:null};
    const rate = trend.perTick;
    const runningCosts = rate.spent - rate.spawnSpent;
    const perTick = rate.harvested - runningCosts - rate.decayEstimate + Math.min(0, rate.unexplained);
    return {samples, runningCosts, perTick};
}

function forecast(snapshot) {
    const {inventory, lifecycle, flows} = snapshot;
    const home = inventory.rooms[snapshot.name].energy;
    const ready = inventory.spawn.available;
    const stored = home.storage + home.terminal + home.container;
    const opening = ready + stored;
    const rate = operatingRate(flows, 1500);
    const unknown = lifecycle.unknownLifetime;
    const unassessed = lifecycle.unassessed.filter(name => !snapshot.colony[name].spawning);
    const complete = inventory.complete && !unknown.length && !unassessed.length;
    const project = complete && Number.isFinite(rate.perTick);
    const deadlines = lifecycle.replacements.map(job => ({
        name:job.name, role:job.role, cost:job.cost, spawnTicks:job.spawnTicks, dueIn:Math.max(0, job.latestStart),
        overdueBy:Math.max(0, -job.latestStart), risk:job.risk || null, spawnOnly:job.spawnOnly
    })).sort((a,b) => a.dueIn - b.dueIn || b.overdueBy - a.overdueBy);

    let count = 0, cost = 0, atRisk = 0, peakGap = 0, firstGap = null;
    const windows = {};
    // Negative balances represent unmet demand. Never reuse an earlier balance.
    const balance = inTicks => opening - cost + (inTicks ? inTicks * rate.perTick : 0);
    for (const horizon of horizons) {
        while (count < deadlines.length && deadlines[count].dueIn <= horizon) {
            const row = deadlines[count++];
            cost += row.cost;
            if (row.risk) atRisk++;
            row.cumulativeCost = cost;
            row.projectedBalance = project || row.dueIn === 0 ? balance(row.dueIn) : null;
            if (row.projectedBalance !== null && row.projectedBalance < 0) {
                if (firstGap === null) firstGap = row.dueIn;
                peakGap = Math.max(peakGap, -row.projectedBalance);
            }
        }
        const projectedBalance = project || horizon === 0 ? balance(horizon) : null;
        windows[horizon] = {
            count, cost, atRisk, shortfallWithoutIncome:Math.max(0, cost - opening),
            projectedBalance, peakDeadlineShortfall:project || horizon === 0 ? peakGap : null
        };
    }
    return {
        tick:inventory.tick, complete, unknownLifetime:unknown, unassessed,
        funding:{ready, stored, opening, readyShortfallNow:Math.max(0, windows[0].cost - ready)},
        rate, recentRate:operatingRate(flows, 100), windows, deadlines, firstUnfundedDeadlineIn:firstGap,
        maintenancePerTick:lifecycle.summary.energyPerTick, hiveWork:hiveWork(snapshot)
    };
}

module.exports = {forecast};
