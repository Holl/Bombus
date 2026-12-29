// A read-only energy report. All amounts remain at their Queen of origin.
const horizon = 1500;
const units = n => Number.isSafeInteger(n) && n >= 0;

function account() {
    return {committed:0, allocated:0, spent:0, released:0, outstanding:[], expired:[], invalid:[]};
}

// One record per pledge ID. Allocation partitions the outstanding balance.
// Expiry signals review. Never silently free an unresolved project allocation.
function readLedger(records, tick) {
    const donors = new Map();
    const invalid = [];
    if (records === undefined) return {donors, invalid};
    if (!records || typeof records !== 'object' || Array.isArray(records)) {
        return {donors, invalid:['ledger']};
    }
    for (const [id, entry] of Object.entries(records)) {
        if (!entry || typeof entry.queen !== 'string' || !entry.queen.trim()) {
            invalid.push(id);
            continue;
        }
        const {queen, amount, allocated=0, spent=0, released=0, expiresAt} = entry;
        if (!donors.has(queen)) donors.set(queen, account());
        const donor = donors.get(queen);
        if (![amount, allocated, spent, released].every(units) ||
            allocated + spent + released > amount ||
            (expiresAt !== undefined && !units(expiresAt))) {
            donor.invalid.push(id);
            continue;
        }
        const remaining = amount - spent - released;
        donor.committed += remaining;
        donor.allocated += allocated;
        donor.spent += spent;
        donor.released += released;
        if (remaining) donor.outstanding.push({id, remaining, allocated, expiresAt});
        if (remaining && expiresAt <= tick) donor.expired.push(id);
    }
    return {donors, invalid};
}

function assess(queen, legacy, ledger, invalid, tick) {
    const reasons = [];
    const report = {tick, ...ledger, reasons, available:0, offer:0, confirmedFree:0,
        unallocated:ledger.committed - ledger.allocated, review:ledger.committed > 0};
    if (invalid || ledger.invalid.length) reasons.push('invalidLedger');
    if (ledger.expired.length) reasons.push('expiredPledge');
    if (!queen || !legacy || !queen.reserve || !queen.forecast ||
        queen.reserve.tick !== tick || queen.forecast.tick !== tick) {
        reasons.push(queen ? 'awaitingAssessment' : 'missingQueen');
        return report;
    }

    const {reserve, forecast, realm} = queen;
    const work = forecast.hiveWork;
    const replacements = forecast.windows[horizon];
    // Use current stock only. Avoid adding cumulative windows or deducting
    // projected running costs a second time on top of the Hive backlog.
    const local = replacements.cost + work.construction + work.repairs + work.towerRefill;
    const required = reserve.target + local;
    const margin = reserve.eligible - required;
    const capacity = Math.max(0, Math.min(margin, reserve.movable));
    const covered = forecast.complete && !work.unknownSites.length &&
        [reserve.target, reserve.eligible, reserve.movable, local, capacity].every(units);
    if (!covered) reasons.push('incompleteEvidence');
    if (reserve.blocked || reserve.starterGap || legacy.recovering !== false) reasons.push('recovery');
    if (realm.home.hostiles.length || Object.values(realm.remotes).some(route =>
        route.observation.visible && route.observation.hostiles.length)) reasons.push('threat');
    if (!Number.isFinite(work.downgradeIn) || work.downgradeIn <= 100) reasons.push('controller');
    if (replacements.atRisk || reserve.firstDeadlineBelowTargetIn !== null) reasons.push('replacementRisk');
    if (legacy.spawnResult && legacy.spawnResult.code === OK) reasons.push('spawnPending');

    const history = queen.flows.trends && queen.flows.trends[horizon];
    if (!history || history.samples < 100 || !Number.isFinite(forecast.rate.perTick)) {
        reasons.push('warmingUp');
    } else {
        if (!(forecast.rate.perTick > forecast.maintenancePerTick)) reasons.push('unsustainable');
        if (!reserve.supply.producing.length) reasons.push('noLocalProduction');
        if (!(history.perTick.homeDelivered > 0)) reasons.push('unprovenDelivery');
    }
    if (!reserve.movable) reasons.push('noMovableEnergy');
    if (margin < 0) reasons.push('localShortfall');
    if (ledger.committed > capacity) reasons.push('overcommitted');
    const known = covered && !invalid && !ledger.invalid.length;
    report.available = known ? Math.max(0, capacity - ledger.committed) : 0;
    if (!reasons.length) {
        report.offer = report.available;
        report.confirmedFree = report.unallocated;
        report.review = false;
    }
    return Object.assign(report, {samples:history ? history.samples : 0,
        incomeAfterMaintenance:Number.isFinite(forecast.rate.perTick) ?
            forecast.rate.perTick - forecast.maintenancePerTick : null,
        eligible:reserve.eligible, reserve:reserve.target, local,
        replacements:replacements.cost, construction:work.construction, repairs:work.repairs,
        towerRefill:work.towerRefill, localShortfall:Math.max(0, -margin),
        commitmentGap:known ? Math.max(0, ledger.committed - capacity) : null});
}

function summarize(census, empire, records) {
    const {tick, queens} = census;
    const {donors, invalid} = readLedger(records, tick);
    const names = new Set([...empire.empireObject.queens, ...donors.keys()]);
    const byQueen = Object.create(null);
    const totals = {offer:0, committed:0, allocated:0, unallocated:0, confirmedFree:0,
        spent:0, released:0};
    const review = [];
    const missing = [];
    for (const name of names) {
        const queen = Object.prototype.hasOwnProperty.call(queens, name) ? queens[name] : null;
        const entry = assess(queen, empire.queenObject[name], donors.get(name) || account(),
            invalid.length > 0, tick);
        if (queen) queen.contribution = entry;
        byQueen[name] = entry;
        if (entry.review || entry.invalid.length) review.push(name);
        if (entry.local === undefined) missing.push(name);
        for (const key in totals) totals[key] += entry[key];
    }
    return {tick, horizon, totals, byQueen, missing, review, invalid};
}

module.exports = {summarize};
