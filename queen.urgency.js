// One pass over the Queen's candidates. Timings are relative to this review.
// The short window is a policy choice, not a prediction of the next CPU slot.
const SOON = 25;
const HORIZON = 100;
const duration = n => Number.isSafeInteger(n) && n >= 0;
const effects = {
    restoreLocalSupply:'localSupplyInterrupted',
    protectController:'controllerDowngrade',
    preserveEssentialInfrastructure:'essentialInfrastructureAtRisk',
    preserveEssentialService:'essentialServiceInterrupted',
    restoreProtectedReserves:'recoveryBufferReduced',
    sustainOperatingBudget:'operatingFundsDecline',
    strengthenContinuity:'vulnerableToInterruption',
    protectRealm:'assetsExposed',
    secureImperialPledges:'pledgesUnderfunded'
};

function assess(report, current) {
    const {items,tick} = report;
    if (!items.length) return;
    const i = current('independence');
    const economy = current('economicHealth');
    const funding = economy && economy.funding;
    const resilience = current('resilience');
    const baseline = resilience && resilience.baseline;
    const net = economy && economy.income && economy.income.net;
    const shortage = i && i.replacements && i.replacements.firstShortfall;
    const dependent = shortage && items.find(p => p.objective === 'preserveEssentialService' &&
        p.subject.bee === shortage.name && p.reasons.includes('replacementShortfall'));

    for (const p of items) {
        const has = key => p.reasons.includes(key);
        const c = p.consequence = {effect:effects[p.objective] || 'developmentDelayed',basis:'observedRisk'};
        const left = p.deadline === null ? null : p.deadline - tick;
        function judge(urgency,basis) {
            p.urgency = urgency;
            c.basis = basis;
        }
        function deadline(remaining,critical) {
            if (!duration(remaining)) return;
            if (remaining === 0) judge(critical ? 'critical' : 'high','dueNow');
            else if (remaining <= SOON) judge(critical ? 'critical' : 'high','shortResponseWindow');
            else if (remaining <= HORIZON) judge('high','withinPlanningWindow');
            else judge('moderate','timeToPrepare');
        }
        switch (p.objective) {
            case 'restoreLocalSupply': {
                const recovery = i && i.recovery;
                if (has('cannotSpawnStarter')) {
                    c.effect = 'independentRecoveryBlocked';
                    judge('critical','cannotSpawnStarter');
                } else if (recovery && recovery.blocked === false && recovery.starters > 0 &&
                    recovery.shortfall === 0 && baseline && baseline.firstGapIn === null) {
                    judge('moderate','starterAndFundsAvailable');
                } else judge('high','supplyAlreadyDisrupted');
                break;
            }
            case 'protectController':
                if (has('controllerUncovered') && has('downgradeSoon')) judge('critical','downgradeUncovered');
                else deadline(left,false);
                break;
            case 'preserveEssentialInfrastructure':
                if (has('urgentInfrastructure') && has('repairsUncovered')) judge('critical','noRepairCoverage');
                else if (!has('urgentInfrastructure')) judge('moderate','repairCoverageNeeded');
                break;
            case 'preserveEssentialService':
                deadline(left,true);
                if (p === dependent) {
                    if (shortage.gap > 0) c.gap = shortage.gap;
                    if (duration(shortage.dueIn)) c.replacementIn = shortage.dueIn;
                }
                break;
            case 'restoreProtectedReserves':
            case 'sustainOperatingBudget': {
                const reserve = p.objective === 'restoreProtectedReserves';
                if (reserve && funding && funding.margin < 0) c.gap = -funding.margin;
                if (!reserve && Number.isFinite(net) && net < 0) {
                    // Recurring net already includes replacement costs. Never add this
                    // estimate to the scheduled balances or treasury obligations.
                    c.netDrain = -net;
                }
                if (reserve && funding && funding.margin < 0 && Number.isFinite(net) && net > 0 &&
                    funding.projected && funding.projected[HORIZON] >= 0 &&
                    funding.firstDeadlineGapIn === null && !has('localShortfall') && !dependent) {
                    judge('moderate','bufferProjectedToRecover');
                }
                // A reserve breach, a shortfall at a replacement and an actual
                // inability to pay are distinct. Only the last warrants crisis timing.
                if (dependent) {
                    c.affects = dependent.id;
                    c.replacementIn = shortage.dueIn;
                    c.bee = shortage.name;
                    if (duration(shortage.dueIn) && shortage.dueIn <= HORIZON) {
                        judge('high','essentialReplacementAtRisk');
                    }
                }
                if (!reserve && funding && funding.projected && funding.projected[HORIZON] < 0) {
                    // A negative sample only bounds the time of a shortfall.
                    c.projectedGap = -funding.projected[HORIZON];
                    c.sampleIn = HORIZON;
                    judge('high','reserveBelowTargetInProjection');
                }
                if (!reserve && duration(left) && left <= HORIZON) judge('high','fundingDeadline');
                if (baseline && duration(baseline.firstGapIn) && baseline.firstGapIn <= HORIZON) {
                    c.unfundedIn = baseline.firstGapIn;
                    c.effect = 'scheduledCostsUnfunded';
                    judge(c.unfundedIn <= SOON ? 'critical' : 'high','baselineFundingGap');
                }
                break;
            }
            case 'strengthenContinuity':
                judge('moderate','interruptionScenarioOnly');
                break;
            case 'protectRealm':
                if (has('projectedLoss') && has('projectedBreach')) c.effect = 'projectedLossOrBreach';
                else if (has('projectedLoss')) c.effect = 'projectedAssetLoss';
                else if (has('projectedBreach')) c.effect = 'projectedBreach';
                else if (has('possibleTowerDrain')) c.effect = 'possibleTowerEnergyLoss';
                if (p.category === 'survival') judge('critical','criticalThreat');
                else if (duration(left) && left <= SOON) judge('critical','imminentUnassistedLossOrBreach');
                else if (has('possibleTowerDrain') && p.urgency === 'high') judge('high','economicPressure');
                break;
            case 'secureImperialPledges':
                c.gap = current('imperialCapacity').backingGap;
                judge('high','existingCommitment');
                break;
            default:
                judge('low','optionalOpportunity');
        }
    }
}

module.exports = {assess};
