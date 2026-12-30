// Confidence belongs to a particular claim. A missing forecast cannot erase
// an observed constraint, and a verified duty cannot prove a response works.
function benefitEvidence(b) {
    if (b.kind === 'unknown') return 'unknown';
    if (Number.isFinite(b.recentThroughput) && Number.isFinite(b.longThroughput)) return 'observed';
    if (b.kind === 'capacity' || b.avoidedWithinForecast || Number.isFinite(b.delayTicks) ||
        b.kind === 'redundant' || b.reason === 'preserveDeliveryCapacity') return 'modeled';
    // Identifying the service at stake establishes its purpose only.
    return 'limited';
}

function objective(item,report) {
    const {feasibility:f,timing,consequence:loss,benefit:b,preservation:p} = item;
    const projected = item.category === 'development' || f.reason === 'queueMissesDeadline' ||
        f.reason === 'waitForSpawnSlot' || f.reason === 'currentIncomeRestoresBuffer' ||
        f.reason === 'coverScheduledShortfall';
    const evidence = {
        readiness:item.readiness === 'unknown' ? 'unknown' : projected ? 'modeled' : 'supported',
        consequence:loss.severity === 'unknown' ? 'unknown' :
            loss.reason === 'possibleTowerDrain' ? 'limited' :
            Number.isFinite(loss.downgradeIn) || loss.reason === 'pledgeBackingGap' ? 'supported' : 'modeled',
        recovery:loss.recoverability === 'unknown' ? 'unknown' : 'modeled',
        benefit:benefitEvidence(b)
    };
    if (item.authority) evidence.authority = item.authority.category ? 'supported' : 'unknown';
    if (item.requires.length) {
        evidence.prerequisite = item.requires.some(i => report.dependencies[i].status === 'unknown') ?
            'unknown' : 'supported';
    }
    if (item.questions.length) evidence.sharedResources = 'unknown';
    if (timing.reason !== 'noDeadline') {
        // A known event time does not establish how long the response takes.
        evidence.safeDelay = Number.isFinite(timing.slack) ? 'modeled' : 'unknown';
    }
    if (item.objective === 'preserveEssentialService') {
        evidence.travel = f.details.spawnOnly === false && Number.isFinite(f.details.travelMin) ?
            'lowerBound' : 'unknown';
        if (evidence.travel === 'unknown') evidence.safeDelay = 'unknown';
    }
    if (b.kind === 'capacity') {
        evidence.payback = Number.isFinite(b.paybackTicks) ? 'modeled' : 'unknown';
        if (b.deliveryGainUnproven) evidence.extraDeliveries = 'unknown';
    }
    if (b.reason === 'conserveTowerEnergy' || loss.reason === 'possibleTowerDrain') {
        evidence.hostileIntent = 'unknown';
    }
    if (p.status !== 'outsideScope' && p.status !== 'duty') {
        evidence.energyKept = Number.isSafeInteger(p.energyKept) ? 'supported' : 'unknown';
        evidence.preservation = p.status === 'unknown' ? 'unknown' : 'modeled';
    }
    return evidence;
}

function comparison(group,answer) {
    const {status,resource,precedence,timing,consequence,benefit} = group;
    const evidence = {contention:status === 'unknown' ? 'unknown' : status === 'pressure' ? 'limited' :
        (resource === 'spawn' || (resource === 'energy' && status === 'covered')) ? 'modeled' : 'supported'};
    // A partial answer may still establish a collision for a named subset.
    if (answer && (answer.partial || (answer.unpriced && answer.unpriced.length))) {
        evidence.coverage = 'partial';
    }
    if (timing) evidence.timing = timing.status === 'unknown' ? 'unknown' :
        resource === 'spawn' ? 'modeled' : 'supported';
    if (precedence) {
        evidence.authority = precedence.status === 'unknown' ? 'unknown' : 'supported';
        if (precedence.unresolved && precedence.unresolved.length) evidence.authorityCoverage = 'partial';
    }
    if (consequence) evidence.consequence = consequence.status === 'unknown' ? 'unknown' : 'modeled';
    if (benefit) {
        if (benefit.reason === 'productionTrendsDisagree') evidence.benefit = 'conflicting';
        else if (benefit.status === 'incomparable') evidence.benefit = 'incomparable';
        else if (benefit.status === 'unknown') evidence.benefit = 'unknown';
        else if (['higherObservedThroughput','equalObservedThroughput'].includes(benefit.reason)) {
            evidence.benefit = 'observed';
        } else evidence.benefit = 'modeled';
    }
    return evidence;
}

function assess(report,answers) {
    const stock = report.preservation.storage;
    report.confidence = {coverage:report.assessmentComplete ? 'complete' : 'partial',
        storage:stock.status === 'unknown' ? 'unknown' : 'observed',
        preservation:report.preservation.status === 'unknown' ? 'unknown' : 'modeled'};
    if (stock.status === 'pressure') report.confidence.fillTime = 'scenario';
    for (const item of report.items) item.confidence = objective(item,report);
    for (const group of report.competition) {
        group.confidence = comparison(group,answers[group.request]);
    }
}

module.exports = {assess};
