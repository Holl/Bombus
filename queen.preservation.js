// Keeping the treasury intact is a standing alternative, even on a quiet tick.
// The spending ceiling already accounts for recovery, pledges and forecasts.
const units = n => Number.isSafeInteger(n) && n >= 0;

function storage(q,tick) {
    const map = q.logistics;
    const sinks = map && map.tick === tick && map.queen === q.name && map.sinks;
    if (!sinks || !('storage' in sinks)) return {status:'unknown'};
    if (sinks.storage === null) return {status:'absent'};
    const free = sinks.storageFree;
    if (!sinks.storage || !units(free)) return {status:'unknown'};
    if (!free) return {status:'full',free};

    // Home stock includes other stores. Test capacity under sustained growth
    // if all of that increase went into Storage. This is no overflow forecast.
    const health = q.economicHealth;
    const trend = health && health.tick === tick && health.stores;
    if (trend && [trend.home,trend.recentHome].every(n => Number.isFinite(n) && n > 0)) {
        const ticks = Math.ceil(free / Math.min(trend.home,trend.recentHome));
        if (ticks <= 1500) return {status:'pressure',free,ticks};
    }
    return {status:'space',free};
}

function baseline(q,report) {
    const f = q.protections.findings || {};
    const budget = f.solvency && f.solvency.details;
    const reserve = f.discretionaryReserve && f.discretionaryReserve.details;
    const stock = storage(q,report.tick);
    const result = {storage:stock,limit:null,remaining:null,floor:null};
    const finding = (status,reason) => ({...result,status,reason});
    if (reserve && units(reserve.floor) && Number.isSafeInteger(reserve.remaining)) {
        result.floor = reserve.floor;
        result.remaining = reserve.remaining;
    }
    if (budget && units(budget.localLimit)) result.limit = budget.localLimit;
    if (f.solvency && ['atRisk','strained'].includes(f.solvency.status)) return finding('retain','fundingUnderPressure');
    if (f.imperialFidelity && ['atRisk','strained'].includes(f.imperialFidelity.status)) return finding('retain','pledgesUnderReview');
    const health = q.economicHealth;
    if (health && health.tick === report.tick && ['deficit','strained'].includes(health.status)) {
        return finding('retain','unfavorableOutlook');
    }
    const threat = q.threatSeverity;
    if (threat && threat.tick === report.tick && ['serious','critical'].includes(threat.status)) {
        return finding('retain','defensiveReadiness');
    }
    const plan = q.developmentPotential;
    if (plan && plan.tick === report.tick && (plan.holds || []).some(h => h === 'imperialAttack' || h === 'imperialCapture')) {
        return finding('retain','imperialCampaign');
    }
    if (result.floor !== null && result.remaining < result.floor) return finding('retain','rebuildPreferredReserve');
    if (result.limit === null || result.floor === null || f.solvency.status !== 'secure' ||
        !report.assessmentComplete || stock.status === 'unknown') return finding('unknown','incompleteAssessment');
    if (!result.limit) return finding('retain','noLocalHeadroom');
    if (stock.status === 'full' || stock.status === 'pressure') return finding('review','limitedStorageSpace');
    return finding('retain','preserveFlexibility');
}

function compare(q,report,item) {
    const role = item.authority;
    if (role && role.binding) return {status:'duty',reason:role.basis};
    if (item.category !== 'development' && item.category !== 'prosperity') {
        return {status:'outsideScope',reason:'separateResponsibility'};
    }
    const b = item.benefit;
    if (b.kind !== 'capacity' || !units(b.energy) || item.feasibility.details.cost !== b.energy) {
        return {status:'unknown',reason:'unverifiedCost'};
    }
    const base = report.preservation;
    const cost = b.energy;
    const after = base.remaining === null ? null : base.remaining - cost;
    const facts = {energyKept:cost,remainingAfter:after,
        floorGapAfter:after === null ? null : Math.max(0,base.floor - after),
        limitAfter:base.limit === null ? null : base.limit - cost};
    const cap = q.imperialCapacity;
    const alt = cap && cap.tick === report.tick && cap.alternative;
    if (alt && alt.room === item.room && alt.type === b.type && alt.energy === cost &&
        units(cap.offer) && units(alt.offerAfterCost) && alt.offerAfterCost <= cap.offer) {
        facts.offerKept = cap.offer - alt.offerAfterCost;
    }
    const finding = (status,reason) => ({...facts,status,reason});
    if (!cost) return finding('neutral','noEnergySaved');
    if (facts.limitAfter < 0) return finding('retain','exceedsLocalLimit');
    if (base.status === 'retain' && base.reason !== 'preserveFlexibility') return finding(base.status,base.reason);
    if (facts.floorGapAfter > 0) return finding('retain','drawsOnPreferredReserve');
    if (base.status === 'unknown' || item.readiness !== 'ready' || item.questions.length) {
        return finding('unknown','incompleteAssessment');
    }
    if (base.status === 'review') return finding(base.status,base.reason);
    return finding('retain',b.deliveryGainUnproven ? 'deliveryGainUnproven' : 'preserveFlexibility');
}

function assess(q,report) {
    report.preservation = baseline(q,report);
    for (const item of report.items) item.preservation = compare(q,report,item);
}

module.exports = {assess};
