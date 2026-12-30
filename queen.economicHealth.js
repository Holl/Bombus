// A Queen's read-only judgment. Recurring income, changes in actual stores
// and the timing of outstanding bills answer different questions.
const RECENT = 100;
const HORIZON = 1500;

// Treat less than one energy over the observed window as break-even.
function balance(net, samples) {
    if (Math.abs(net) * samples < 1) return 'balanced';
    return net > 0 ? 'surplus' : 'deficit';
}

function assess(q, tick) {
    const {flows, forecast, reserve, contribution} = q;
    const unknown = reason => ({tick, status:'unknown', reasons:[reason]});
    if ([flows, forecast, reserve, contribution].some(r => !r || r.tick !== tick)) {
        return unknown('missingCurrentReport');
    }
    if (contribution.reasons.includes('invalidLedger')) return unknown('invalidLedger');
    if (!forecast.complete || contribution.reasons.includes('incompleteEvidence') ||
        contribution.local === undefined) return unknown('incompleteForecast');

    const recent = flows.trends && flows.trends[RECENT];
    const history = flows.trends && flows.trends[HORIZON];
    if (flows.status !== 'observed' || !recent || !history || recent.samples !== RECENT ||
        !(history.samples >= RECENT)) return unknown('insufficientHistory');

    const {committed, incomeAfterMaintenance} = contribution;
    const {rate, recentRate, maintenancePerTick} = forecast;
    const measured = history.perTick;
    if (!rate || !recentRate || !measured || !recent.perTick ||
        ![rate.perTick, recentRate.perTick, maintenancePerTick, incomeAfterMaintenance,
        measured.stockChange, measured.homeStockChange, recent.perTick.homeStockChange, measured.imports, measured.exports,
        reserve.eligible, reserve.target, reserve.excludedStored, committed].every(Number.isFinite)) {
        return unknown('incompleteEvidence');
    }
    const recentNet = recentRate.perTick - maintenancePerTick;
    const income = {status:balance(incomeAfterMaintenance, history.samples),
        beforeReplacements:rate.perTick, replacements:maintenancePerTick,
        net:incomeAfterMaintenance, recentNet, recentStatus:balance(recentNet, recent.samples)};
    const stores = {direction:measured.homeStockChange > 0 ? 'rising' :
        measured.homeStockChange < 0 ? 'falling' : 'steady',
        home:measured.homeStockChange, recentHome:recent.perTick.homeStockChange,
        realm:measured.stockChange, imports:measured.imports, exports:measured.exports};

    // Forecast balances already pay scheduled replacements and running costs.
    // Hold back outstanding pledges once. The imperial offer floor is separate.
    const margin = reserve.eligible - reserve.target - committed;
    const protectedStock = reserve.excludedStored + reserve.target + committed;
    const projected = {};
    for (const horizon of [RECENT, 500, HORIZON]) {
        const window = forecast.windows[horizon];
        if (!window || !Number.isFinite(window.projectedBalance)) return unknown('incompleteProjection');
        projected[horizon] = window.projectedBalance - protectedStock;
    }
    // Reuse the Economist's between-window check unless pledges change the threshold.
    let firstDeadlineGapIn = reserve.firstDeadlineBelowTargetIn;
    if (committed) {
        for (const job of forecast.deadlines) {
            if (job.dueIn > HORIZON) break;
            if (!Number.isFinite(job.projectedBalance)) return unknown('incompleteProjection');
            if (job.projectedBalance < protectedStock) {
                firstDeadlineGapIn = job.dueIn;
                break;
            }
        }
    }
    const funding = {eligible:reserve.eligible, recovery:reserve.target, committed,
        margin, projected, firstDeadlineGapIn};
    const reasons = [];
    if (margin < 0) reasons.push('reserveShortfall');
    if (firstDeadlineGapIn !== null) reasons.push('replacementGap');
    if (Object.values(projected).some(value => value < 0)) reasons.push('projectedShortfall');
    const status = reasons.length ? 'strained' : income.status;
    if (income.status === 'deficit') reasons.push('spendingExceedsIncome');
    if (income.recentStatus !== income.status) reasons.push('recentBalanceChanged');
    if (income.status === 'surplus' && stores.direction !== 'rising') reasons.push('homeStockNotGrowing');
    return {tick, status, reasons, samples:history.samples, income, stores, funding};
}

module.exports = {assess};
