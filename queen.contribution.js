// The Queen keeps this much after local bills before backing imperial projects.
const ROYAL = 50000, IMPERIAL = 100000;

// Assess one Realm against its share of outstanding imperial commitments.
function assess(queen, legacy, ledger, invalid, tick, horizon) {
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
    // Without a current board we cannot safely distinguish optional projects.
    const board = queen.workOrders?.tick === tick ? queen.workOrders : null;
    const construction = board ? board.essentialConstruction : work.construction;
    const repairs = board ? board.essentialRepairs : work.repairs;
    const local = replacements.cost + construction + repairs + work.towerRefill;
    const stored = realm.home.storage ? reserve.supply.storage || 0 : 0;
    const required = reserve.target + local;
    const margin = reserve.eligible - required;
    // Local investments can use the Queen's funds above recovery needs. The
    // imperial floor includes that recovery reserve and only limits pledges.
    const localCapacity = Math.max(0, Math.min(margin, reserve.movable));
    const contributionFloor = Math.max(ROYAL, reserve.target);
    const imperialCapacity = Math.max(0, Math.min(stored - local - contributionFloor, reserve.movable));
    const covered = forecast.complete && !work.unknownSites.length &&
        [reserve.target, reserve.eligible, reserve.movable, stored, construction, repairs, local, localCapacity].every(n => Number.isSafeInteger(n) && n >= 0);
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
    if (ledger.committed > imperialCapacity) reasons.push('overcommitted');
    const known = covered && !invalid && !ledger.invalid.length;
    report.available = known ? Math.max(0, localCapacity - ledger.committed) : 0;
    if (!reasons.length) {
        report.offer = Math.max(0, Math.min(IMPERIAL,imperialCapacity) - ledger.committed);
        report.confirmedFree = report.unallocated;
        report.review = false;
    }
    return Object.assign(report, {samples:history ? history.samples : 0,
        incomeAfterMaintenance:Number.isFinite(forecast.rate.perTick) ?
            forecast.rate.perTick - forecast.maintenancePerTick : null,
        eligible:reserve.eligible, reserve:reserve.target, contributionFloor, local,
        replacements:replacements.cost, construction, repairs, stored,
        optionalWork:Math.max(0,work.construction + work.repairs - construction - repairs),
        towerRefill:work.towerRefill, localShortfall:Math.max(0, -margin),
        commitmentGap:known ? Math.max(0, ledger.committed - imperialCapacity) : null});
}

module.exports = {assess,ROYAL,IMPERIAL};
