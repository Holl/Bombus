// One Queen's advisory ceiling. Pledges remain on the treasury ledger.
const units = n => Number.isSafeInteger(n) && n >= 0;

function assess(q, tick) {
    const {contribution:c, investments, independence, economicHealth, resilience, threatSeverity,
        lifecycle, reserve, developmentPotential} = q;
    const current = r => r && r.tick === tick;
    const result = {tick,status:'unknown',offer:0,confirmedFree:0,spareSpawn:false,localShortfall:null,
        review:!!(current(c) && (c.committed || c.invalid.length)),reasons:[]};
    function unknown(reason) {
        result.reasons.push(reason);
        return result;
    }
    if (![c,investments,independence,economicHealth,resilience,threatSeverity,lifecycle,reserve].every(current)) {
        return unknown('missingCurrentReport');
    }
    const {reasons} = result;
    reasons.push(...c.reasons);
    result.committed = c.committed;
    result.allocated = c.allocated;
    result.unallocated = c.unallocated;
    result.floor = c.contributionFloor;
    const funding = investments.funding;
    if (reasons.includes('invalidLedger') || ![c.committed,c.allocated,c.unallocated,c.offer,
        c.confirmedFree,c.contributionFloor,c.eligible,c.local,c.stored,reserve.movable,reserve.target,
        funding.remoteWork,funding.remoteRepairs,funding.rampartSurvival].every(units) ||
        !Number.isSafeInteger(funding.margin)) return unknown('incompleteFunding');

    // The floor includes recovery. Home bills and outstanding pledges are
    // already in the treasury ceiling. Compare limits instead of adding them.
    const extra = funding.essentialRemote + funding.rampartSurvival;
    if (!units(extra)) return unknown('incompleteFunding');
    result.realmBills = c.local + extra;
    const afterBills = c.eligible - result.realmBills;
    const backing = Math.max(0,Math.min(reserve.movable - extra,c.stored - result.realmBills - result.floor));
    const balance = backing - c.committed;
    result.unpledged = Math.max(0,balance);
    // An aid signal describes local bills and recovery before imperial claims.
    result.localShortfall = Math.max(0,reserve.target - afterBills);
    result.backingGap = Math.max(0,-balance);
    result.floorGap = Math.max(0,result.floor + c.committed - afterBills);
    if (result.localShortfall && !reasons.includes('localShortfall')) reasons.push('localShortfall');
    if (result.backingGap) reasons.push('pledgeShortfall');

    if (![independence,economicHealth,resilience,threatSeverity].every(r => r.status && r.status !== 'unknown') ||
        !threatSeverity.complete) return unknown('incompleteAssessment');

    // Any new offer must leave recovery funds intact even through a single
    // supply interruption. The scenario minimum already excludes pledges.
    if (!resilience.baseline || !Number.isFinite(resilience.baseline.minimum) ||
        !resilience.home || !resilience.remotes || !resilience.spawns ||
        !Array.isArray(lifecycle.spawnAvailability)) return unknown('incompleteResilience');
    let minimum = resilience.baseline.minimum;
    for (const routes of [resilience.home,resilience.remotes]) {
        for (const id in routes) {
            if (!Number.isFinite(routes[id].minimum)) return unknown('incompleteResilience');
            minimum = Math.min(minimum,routes[id].minimum);
        }
    }
    if (resilience.drone) {
        if (!Number.isFinite(resilience.drone.minimum)) return unknown('incompleteResilience');
        minimum = Math.min(minimum,resilience.drone.minimum);
    }
    const cushion = Math.floor(minimum - reserve.target);
    result.limits = {treasury:c.offer,realm:Math.max(0,balance),interruption:Math.max(0,cushion)};

    if (independence.status !== 'independent') reasons.push('independence');
    if (economicHealth.status === 'strained' || economicHealth.status === 'deficit') reasons.push('economicHealth');
    if (resilience.status === 'exposed') reasons.push('exposed');
    if (cushion < 0) reasons.push('recoveryAtRisk');
    if (['serious','critical'].includes(threatSeverity.status) && !reasons.includes('threat')) reasons.push('threat');
    if (reasons.length) {
        result.status = result.review ? 'review' : 'withheld';
        return result;
    }

    result.review = false;
    result.confirmedFree = c.confirmedFree;
    result.offer = Math.min(c.offer,balance,cushion);
    result.status = result.offer ? 'available' : 'noSurplus';
    if (!result.offer) {
        if (afterBills <= result.floor + c.committed) reasons.push('contributionFloor');
        else reasons.push(!cushion ? 'interruptionReserve' : 'noAdditionalSurplus');
    }

    // This is an opening, not a reservation. No assumed imperial body or cost.
    result.spareSpawn = lifecycle.spawnAvailability.some(lane => lane.free === 0 &&
        resilience.spawns[lane.name] && resilience.spawns[lane.name].missed === null);
    const best = current(developmentPotential) && developmentPotential.best;
    if (best && units(best.energy)) {
        result.alternative = {room:best.room,type:best.type,energy:best.energy,
            offerAfterCost:Math.max(0,result.offer - best.energy)};
    }
    return result;
}

module.exports = {assess};
