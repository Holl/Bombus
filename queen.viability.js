// A Queen can hold her controller while lacking independent recovery.
// Use the observed Hive only. No imported energy, future refills or path searches.
const spawner = require('queen.spawner');
const ticks = value => Number.isSafeInteger(value) && value >= 0;
const minimum = (a,b) => !ticks(b) ? a : a === null ? b : Math.min(a,b);

function assess(q,tick) {
    const home = q.realm && q.realm.home;
    if (!home || home.name !== q.name || home.lastSeen !== tick || !home.visible) return null;
    const current = r => r && r.tick === tick ? r : null;
    const life = current(q.lifecycle);
    const reserve = current(q.reserve);
    const local = current(q.independence);
    const composition = current(q.composition);
    const threat = current(q.threatSeverity);
    const security = threat && threat.rooms && threat.rooms[q.name];
    const active = life ? life.summary.activeSpawns : null;
    const services = composition && composition.homeServices;
    const coverage = services && services.controller;
    const blocked = home.safeMode && home.safeMode.upgradeBlocked;
    const downgrade = home.downgrade;
    const horizon = life && life.horizon;
    const control = {owned:home.controllerOwned,level:home.level,downgradeIn:downgrade,
        upgradeBlocked:blocked,capable:coverage,activeSpawns:active};
    const risks = [], warnings = [];
    if (home.controllerOwned === false) risks.push('controllerNotOwned');
    if (active === 0) risks.push('noOperationalSpawn');
    if (ticks(downgrade)) {
        if (!downgrade) risks.push('downgradeDueNow');
        else if (ticks(blocked) && blocked >= downgrade) risks.push('upgradeBlockedThroughDowngrade');
        else if (ticks(horizon) && downgrade <= horizon) {
            if (coverage === 0 && composition.totals.unassessed === 0) risks.push('downgradeUncovered');
            else warnings.push('downgradeSoon');
        } else if (coverage === 0 && composition.totals.unassessed === 0) warnings.push('controllerUncovered');
    }
    const activeIds = life && life.summary.activeSpawnIds;
    const threatened = new Set();
    let exposed = false;
    control.spawnLossIn = null;
    for (const finding of security && security.findings || []) {
        if (finding.reason === 'controllerAttacked' || finding.reason === 'controllerInReach') risks.push(finding.reason);
        if (finding.type !== 'spawn' || !['essentialInReach','projectedLoss','projectedBreach'].includes(finding.reason)) continue;
        exposed = true;
        if (!finding.id || !activeIds || !activeIds.includes(finding.id)) continue;
        threatened.add(finding.id);
        if (active === 1 && finding.reason === 'projectedLoss') {
            control.spawnLossIn = minimum(control.spawnLossIn,finding.inTicks);
        }
    }
    // Distinct exposed Spawns can leave no safe fallback. Independent attack
    // scenarios do not establish a simultaneous destruction deadline.
    const spawnRisk = active > 0 && threatened.size === active;
    const spawnWarning = active === 1 ? 'lastOperationalSpawnThreatened' : 'allOperationalSpawnsThreatened';
    if (spawnRisk) risks.push(spawnWarning);
    else if (exposed) warnings.push('spawnExposed');
    const held = home.controllerOwned && home.level > 0 && ticks(downgrade) && ticks(blocked) &&
        ticks(horizon) && active > 0 && coverage > 0 && security && ['clear','watch','serious','critical'].includes(security.status) &&
        security.gaps && !security.gaps.length;
    const sovereignty = finding(control,risks,warnings,held,'controllerAndSpawningSupported');

    // Compare a total workforce loss against the current Bee-assisted path.
    // Accepted intents consume the opening pool and occupy their own lanes.
    const cost = spawner.minimumCost('starter');
    const duration = typeof CREEP_SPAWN_TIME === 'number' ? spawner.minimumParts('starter') * CREEP_SPAWN_TIME : null;
    const accepted = (q.spawnAttempts || []).filter(a => a.name && a.code === OK);
    const spent = accepted.reduce((sum,a) => sum + a.cost,0);
    const ready = ticks(home.energyNow) && ticks(spent) ? Math.max(0,home.energyNow - spent) : null;
    let free = null, arriving = null;
    for (const lane of life && life.spawnAvailability || []) {
        const start = accepted.find(a => a.spawn === lane.name);
        const wait = start ? (duration === null ? null : start.parts * CREEP_SPAWN_TIME) : lane.free;
        free = minimum(free,wait);
        if (start ? start.role === 'starter' : lane.starter) arriving = minimum(arriving,wait);
    }
    let harvestIn = null;
    for (const source of home.sources || []) {
        if (source.energy > 0) harvestIn = 0;
        else if (source.energy === 0) harvestIn = minimum(harvestIn,source.regeneration);
    }
    const capacity = home.energyMax;
    // The live recovery rule waits for an accepted Starter instead of ordering a duplicate.
    const starterIn = arriving !== null ? arriving :
        active > 0 && capacity >= cost && ready >= cost && free !== null && duration !== null ? free + duration : null;
    const earliest = starterIn !== null && harvestIn !== null ? Math.max(starterIn,harvestIn) : null;
    const routes = local && local.supply && local.supply.delivering;
    const starters = services && services.starters;
    const assisted = starters > 0 || (routes && routes.length > 0);
    const reserveGap = reserve && ticks(reserve.eligible) && ticks(reserve.target) && ticks(spent) ?
        Math.max(0,reserve.target - (reserve.eligible - spent)) : null;
    const restart = active === 0 || (ticks(capacity) && capacity < cost) ? 'blocked' :
        arriving !== null ? 'inProgress' : ready !== null && ready < cost ? 'needsRefill' :
        starterIn === null ? 'unknown' : free > 0 ? 'waitingForSpawn' : 'funded';
    const facts = {restart,activeSpawns:active,freeIn:free,starterCost:cost,ready,spent,starterIn,harvestIn,
        earliestHarvestIn:earliest,starters,delivering:routes ? routes.length : null,reserveGap};
    const failures = [], limits = [];
    if (active === 0) failures.push('noOperationalSpawn');
    if (ticks(capacity) && capacity < cost) failures.push('starterExceedsCapacity');
    if (Array.isArray(home.sources) && !home.sources.length) failures.push('noLocalSource');
    if (spawnRisk) failures.push(spawnWarning);
    if (home.controllerOwned === false) failures.push('controllerNotOwned');
    if (ready !== null && ready < cost && arriving === null) {
        if (assisted || (reserve && reserve.movable >= cost - ready)) limits.push('starterNeedsRefill');
        else if (local && local.reasons.includes('noLocalChain') && starters === 0 &&
            composition.totals.unassessed === 0 && reserve && reserve.movable < cost - ready) {
            failures.push('noDemonstratedRefillPath');
        }
    }
    if (starterIn !== null && harvestIn > starterIn) limits.push('waitingForRegeneration');
    if (reserveGap > 0) limits.push('recoveryReserveShortfall');
    if (arriving !== null) limits.push('starterInProgress');
    else if (free > 0) limits.push('spawnBusy');
    if (earliest !== null && ticks(downgrade) && earliest >= downgrade) {
        if (coverage === 0 && !composition.totals.unassessed) failures.push('starterTooLateForDowngrade');
        else limits.push('restartWindowTooShort');
    }
    if (starterIn !== null && !assisted && local && local.reasons.includes('noLocalChain')) limits.push('bootstrapRequired');
    const demonstrated = sovereignty.status === 'secure' && local && local.complete &&
        reserveGap === 0 && ticks(capacity) &&
        capacity >= cost && earliest !== null && earliest < downgrade && routes && routes.length > 0;
    return {sovereignty,recovery:finding(facts,failures,limits,demonstrated,'localSupplyAndRestartFunded')};
}

function finding(details,risks,warnings,secure,positive) {
    const status = risks.length ? 'atRisk' : warnings.length ? 'strained' : secure ? 'secure' : 'unknown';
    const reasons = [...new Set(risks.concat(warnings))];
    if (!reasons.length) reasons.push(secure ? positive : 'incompleteEvidence');
    return {status,reasons,details};
}

module.exports = {assess};
