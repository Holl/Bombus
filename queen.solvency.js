// Current stock and timed forecasts are independent limits on the same funds.
// The treasury owns the ledger. This review never releases or allocates energy.
const units = n => Number.isSafeInteger(n) && n >= 0;

function assess(q,tick) {
    const current = r => r && r.tick === tick;
    const {contribution:c,imperialCapacity:cap,investments,economicHealth:health,resilience} = q;
    if (!current(c)) return {};
    const invalid = !Array.isArray(c.reasons) || c.reasons.includes('invalidLedger') ||
        !Array.isArray(c.expired) || !Array.isArray(c.invalid) || c.invalid.length > 0 ||
        ![c.committed,c.allocated,c.unallocated].every(units) || c.allocated + c.unallocated !== c.committed;
    const pledge = {committed:c.committed,allocated:c.allocated,unallocated:c.unallocated,
        expired:Array.isArray(c.expired) ? c.expired.slice() : [],backingGap:null,offer:null};
    const fidelity = {status:'unknown',reasons:[],details:pledge};
    const findings = {imperialFidelity:fidelity};
    if (invalid) {
        fidelity.reasons.push('invalidLedger');
        return findings;
    }
    if (!c.committed) {
        fidelity.status = 'secure';
        fidelity.reasons.push('noOutstandingPledges');
    } else if (pledge.expired.length) {
        fidelity.status = 'strained';
        fidelity.reasons.push('expiredPledge');
    }
    const funding = current(investments) && investments.funding;
    const pending = c.reasons.includes('spawnPending');
    if (!current(cap) || !funding || !Number.isSafeInteger(funding.margin) ||
        ![c.eligible,c.reserve,cap.realmBills,cap.floor,cap.floorGap,cap.backingGap].every(units) ||
        cap.committed !== c.committed || cap.floor < c.reserve || pending) {
        fidelity.reasons.push(pending ? 'pendingSpawnCost' : 'incompleteFunding');
        return findings;
    }

    pledge.backingGap = cap.backingGap;
    pledge.offer = cap.status !== 'unknown' && units(cap.offer) ? cap.offer : null;
    if (c.committed) {
        if (cap.backingGap) {
            fidelity.status = 'atRisk';
            fidelity.reasons.push('pledgeBackingGap');
        } else if (cap.review) {
            fidelity.status = 'strained';
            fidelity.reasons.push('pledgeReview');
        } else {
            fidelity.status = 'secure';
            fidelity.reasons.push('pledgesBacked');
        }
    }

    const afterBills = c.eligible - cap.realmBills;
    const remaining = afterBills - c.committed;
    const margin = remaining - c.reserve;
    findings.discretionaryReserve = {status:cap.floorGap ? 'strained' : 'secure',
        reasons:[cap.floorGap ? 'belowContributionFloor' : 'contributionFloorCovered'],
        details:{floor:cap.floor,remaining,gap:cap.floorGap}};

    const baseline = current(resilience) && resilience.baseline;
    const forecast = current(health) && health.funding;
    const projected = forecast && forecast.projected;
    // A scheduled replacement is already in the timed forecast. Optional work
    // competes for the remaining funds after essential bills.
    const details = {eligible:c.eligible,realmBills:cap.realmBills,recovery:c.reserve,
        operatingMargin:c.eligible - c.reserve - c.committed, projectedOperatingMargin:null,
        committed:c.committed,margin,localLimit:null,net:current(health) && health.income ? health.income.net : null,
        firstGapIn:baseline && units(baseline.firstGapIn) ? baseline.firstGapIn : null,
        firstReserveGapIn:forecast && units(forecast.firstDeadlineGapIn) ? forecast.firstDeadlineGapIn : null};
    const reasons = [];
    const result = findings.solvency = {status:'unknown',reasons,details};
    if (afterBills < 0) reasons.push('realmBillsUnfunded');
    else if (afterBills < c.reserve) reasons.push('recoveryShortfall');
    else if (margin < 0) reasons.push('pledgesCutIntoRecovery');
    const essentialMargin = funding.essentialMargin ?? funding.margin;
    if (essentialMargin < 0) reasons.push('insufficientMovableEnergy');
    if (details.firstGapIn !== null) reasons.push('scheduledCostsUnfunded');
    if (reasons.length) result.status = 'atRisk';

    // The baseline already deducts pledges. Economic projections also deduct
    // recovery. Never subtract the backlog again from either forecast.
    const complete = baseline && Number.isFinite(baseline.minimum) && projected &&
        [100,500,1500].every(n => Number.isFinite(projected[n])) && Number.isFinite(details.net) &&
        (baseline.firstGapIn === null || units(baseline.firstGapIn)) &&
        (forecast.firstDeadlineGapIn === null || units(forecast.firstDeadlineGapIn));
    if (details.firstReserveGapIn !== null) reasons.push('replacementCutsIntoReserve');
    if (details.net < 0) reasons.push('spendingExceedsIncome');
    if (complete) {
        const cushion = Math.floor(Math.min(baseline.minimum - c.reserve,
            projected[100],projected[500],projected[1500]));
        details.projectedOperatingMargin = cushion;
        if (cushion < 0) reasons.push('projectedReserveGap');
        // With outstanding promises, avoid creating a new backing gap.
        const backingLimit = c.committed ? Math.min(remaining - cap.floor,cap.unpledged ?? Infinity) : margin;
        details.localLimit = result.status === 'atRisk' || details.firstReserveGapIn !== null || cap.backingGap ? 0 :
            Math.max(0,Math.min(essentialMargin,backingLimit,cushion));
    }
    if (result.status !== 'atRisk' && reasons.length) result.status = 'strained';
    if (!complete) reasons.push('incompleteForecast');
    if (!reasons.length) {
        result.status = 'secure';
        reasons.push('obligationsCovered');
    }
    return findings;
}

module.exports = {assess};
