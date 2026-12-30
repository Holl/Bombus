// A warning opens a question for deliberation, never a standing permission.
// Read the domain assessment before candidate urgency can raise its severity.
const units = value => Number.isSafeInteger(value) && value >= 0;

function grounds(viability,services) {
    const cases = [];
    if (!viability) return cases;
    const {sovereignty,recovery} = viability;
    const control = sovereignty.details;
    if (control.owned !== true || !(control.activeSpawns > 0)) return cases;
    function add(reason,capability,dueIn = null) {
        cases.push({reason,capability,dueIn:units(dueIn) ? dueIn : null});
    }
    for (const reason of sovereignty.reasons) {
        if (reason === 'lastOperationalSpawnThreatened' || reason === 'allOperationalSpawnsThreatened') {
            add(reason,'recovery',control.spawnLossIn);
        } else if (reason === 'controllerAttacked' || reason === 'controllerInReach') {
            add(reason,'sovereignty',control.level === 1 ? control.downgradeIn : null);
        } else if (control.level === 1 && ['downgradeDueNow','downgradeUncovered',
            'upgradeBlockedThroughDowngrade'].includes(reason)) {
            add(reason,'sovereignty',control.downgradeIn);
        }
    }
    if (recovery.reasons.includes('noDemonstratedRefillPath')) {
        add('noDemonstratedRefillPath','recovery');
    }
    if (services && services.status === 'atRisk') {
        for (const reason of services.reasons) {
            if (reason === 'localSupplyInterrupted' || reason === 'distributionInterrupted') {
                add(reason,'recovery');
            }
        }
    }
    return cases;
}

// Future deliberation supplies the counterfactual and comparison of alternatives.
// Only temporary exposure is within the Queen's emergency discretion.
function evaluate(report,option,protectedKeys) {
    const proof = option.emergency;
    const cause = proof && report.emergencies && report.emergencies.find(c => c.reason === proof.reason);
    if (!cause) return {status:'conditional',reason:'noCurrentEmergencyGrounds'};
    if (proof.withoutResponse !== 'lost' || option.impacts[cause.capability] !== 'preserved') {
        return {status:'unknown',reason:'survivalBenefitUnproven'};
    }
    if (proof.saferAlternative === true) return {status:'conditional',reason:'saferResponseAvailable'};
    if (proof.saferAlternative !== false || !units(proof.effectiveIn)) {
        return {status:'unknown',reason:'incompleteEmergencyAssessment'};
    }
    if (proof.lossIn !== undefined && !units(proof.lossIn)) return {status:'unknown',reason:'invalidLossTiming'};
    let dueIn = cause.dueIn;
    if (units(proof.lossIn) && (dueIn === null || proof.lossIn < dueIn)) dueIn = proof.lossIn;
    if (!units(dueIn)) return {status:'unknown',reason:'lossTimingUnproven'};
    if (proof.effectiveIn > dueIn) {
        return {status:'blocked',reason:'responseTooLate'};
    }
    if (protectedKeys.some(key => option.impacts[key] === 'lost')) {
        return {status:'conditional',reason:'protectedLossNeedsReview'};
    }
    const exception = {...cause,dueIn,tick:report.tick,queen:report.queen,effectiveIn:proof.effectiveIn,
        exposed:protectedKeys,reviewPledges:false};
    if (protectedKeys.includes('imperialFidelity')) {
        const ledger = report.findings.imperialFidelity.details;
        const amount = proof.pledgedEnergy;
        if (!ledger || !units(ledger.backingGap) || !units(amount) || !amount || amount > ledger.committed) {
            return {status:'unknown',reason:'pledgeExposureUnverified'};
        }
        // Describe the least possible impact on allocated projects. No transfer,
        // cancellation or selection of an individual project occurs here.
        exception.pledgedEnergy = amount;
        exception.minimumAllocatedExposure = Math.max(0,amount - ledger.unallocated);
        exception.reviewPledges = true;
    } else if (proof.pledgedEnergy !== undefined && proof.pledgedEnergy !== 0) {
        return {status:'unknown',reason:'undeclaredPledgeExposure'};
    }
    return {status:'allowed',reason:'emergencyExposureJustified',exception};
}

module.exports = {grounds,evaluate};
