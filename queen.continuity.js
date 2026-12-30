// Protect services, not the current production rate. Each interruption is
// compared to the same unmodified baseline, never combined with another.
const {funding,spawnPause} = require('queen.resilience');
const time = n => Number.isSafeInteger(n) && n >= 0;

function assess(q,tick) {
    const current = r => r && r.tick === tick ? r : null;
    const local = current(q.independence);
    if (!local || !local.supply || !local.controller || !local.infrastructure || !local.replacements || !local.recovery) return null;
    const life = current(q.lifecycle);
    const budget = current(q.resilience);
    const forecast = current(q.forecast);
    const {controller,infrastructure,supply,replacements,recovery} = local;
    const horizon = life && life.horizon;
    const risks = new Set(), warnings = new Set();
    const interruptions = [];
    const details = {horizon,routes:supply.delivering.length,controllerBees:controller.capable,
        downgradeIn:controller.downgradeIn,urgentRepairs:infrastructure.urgent.length,
        repairers:infrastructure.repairers,interruptions};
    const has = reason => local.reasons.includes(reason);
    if (has('noLocalChain') || has('noLocalHarvest') || has('noLocalDelivery')) {
        if (recovery.starters > 0 && !recovery.blocked) warnings.add('starterCoveringSupply');
        else risks.add(has('noLocalDelivery') ? 'distributionInterrupted' : 'localSupplyInterrupted');
    }
    if (recovery.blocked) risks.add('replacementSpawningBlocked');
    if (has('controllerUncovered')) {
        if (has('downgradeSoon')) risks.add('controllerServiceRequired');
        else warnings.add('controllerCoverageNeeded');
    }
    if (has('urgentInfrastructure') && has('repairsUncovered')) risks.add('criticalRepairsUnstaffed');
    else if (has('urgentInfrastructure') || has('repairsUncovered')) warnings.add('maintenanceNeedsAttention');
    const pending = (q.spawnAttempts || []).some(a => a.name && a.code === OK);
    const modeled = time(horizon) && budget && budget.status !== 'unknown' &&
        budget.horizon === horizon && budget.baseline && forecast && forecast.complete && !pending;
    if (modeled) {
        // Test delaying exploration only when the ordinary schedule fails.
        // Keep remote staff and other unknown or potentially essential duties.
        let reduced, scoutDue = false;
        function withoutScouts() {
            if (reduced) return reduced;
            reduced = [];
            for (const job of forecast.deadlines) {
                if (job.dueIn > horizon) break;
                if (job.role === 'scout') scoutDue = true;
                else reduced.push(job);
            }
            return reduced;
        }
        function gap(test) {
            if (test.firstGapIn === null) return null;
            const jobs = withoutScouts();
            return scoutDue ? funding(test.opening,test.rate,jobs,horizon,budget.recoveryTarget).firstGapIn : test.firstGapIn;
        }
        const baselineGap = gap(budget.baseline);
        details.baselineGapIn = baselineGap;
        if (baselineGap !== null) risks.add('existingFundingGap');
        else if (budget.baseline.firstGapIn !== null) warnings.add('scoutDeferralCouldCoverBills');

        function interruption(service,subject,status,reason,limit = null) {
            interruptions.push({service,subject,status,reason,limit});
            if (status === 'essential') warnings.add('essentialServiceExposed');
            if (status === 'conditional' && reason === 'drawsOnRecoveryReserve') warnings.add('interruptionUsesReserve');
        }
        function route(service,subject,test) {
            const failure = gap(test);
            if (failure !== null && (baselineGap === null || failure < baselineGap)) {
                interruption(service,subject,'essential','earlierFundingGap',failure);
            } else if (baselineGap !== null) {
                interruption(service,subject,'unknown','existingFundingGap');
            } else if (test.firstGapIn !== null) {
                interruption(service,subject,'conditional','deferScoutReplacement',test.firstGapIn);
            } else if (!test.remainingRoutes) {
                interruption(service,subject,'conditional','restoreLocalDelivery');
            } else if (test.minimum < budget.recoveryTarget) {
                interruption(service,subject,'conditional','drawsOnRecoveryReserve');
            } else {
                interruption(service,subject,'tolerable','supplyAndReserveMaintained');
            }
        }
        for (const id in budget.home) route('homeRoute',id,budget.home[id]);
        for (const room in budget.remotes) route('remote',room,budget.remotes[room]);
        if (budget.drone) route('distribution',q.name,budget.drone);

        let normal;
        for (const lane of life.spawnAvailability) {
            const pause = budget.spawns[lane.name];
            if (!pause.missed) {
                interruption('spawn',lane.name,pause.status === 'buffered' ? 'conditional' : 'tolerable',
                    pause.status === 'buffered' ? 'noBackupSpawn' : 'startsStillFit');
                continue;
            }
            const jobs = withoutScouts();
            if (!normal) normal = spawnPause(life.spawnAvailability,null,jobs,horizon);
            const delayed = scoutDue ? spawnPause(life.spawnAvailability,lane,jobs,horizon) : pause;
            if (!delayed.missed) interruption('spawn',lane.name,'conditional','deferScoutReplacement',pause.dueIn);
            else if (normal.missed && normal.dueIn <= delayed.dueIn) {
                warnings.add('existingQueueDelay');
                interruption('spawn',lane.name,'unknown','existingQueueDelay',normal.dueIn);
            } else interruption('spawn',lane.name,'essential','replacementWouldBeLate',delayed.dueIn);
        }
        const c = budget.controller;
        if (!controller.capable) interruption('controller',q.name,'unknown','alreadyUncovered');
        else if (c.remaining > 0) interruption('controller',q.name,'tolerable','backupControllerBee');
        else if (c.downgradeIn <= horizon) interruption('controller',q.name,'essential','downgradeWithinWindow',c.downgradeIn);
        else interruption('controller',q.name,'conditional','resumeBeforeDowngrade',c.downgradeIn);
    }
    // A missed individual replacement need not interrupt the service. Require a
    // demonstrated alternative for that Bee's actual assignment before easing it.
    for (const job of [replacements.firstRisk,replacements.firstShortfall]) {
        if (!job) continue;
        if (!time(horizon) || !time(job.dueIn) || job.dueIn > horizon) {
            warnings.add('futureReplacementPressure');
            continue;
        }
        const bee = q.colony && q.colony[job.name];
        const backup = modeled && bee && job !== replacements.firstShortfall &&
            interruptions.find(test => test.status === 'tolerable' && (
                (bee.role === 'harvester' && test.service === 'homeRoute' && test.subject === bee.source) ||
                (bee.role === 'upgrader' && test.service === 'controller') ||
                (bee.role === 'drone' && test.service === 'distribution' && budget.drone.remainingDrones > 0)));
        if (backup) {
            details.coveredReplacement = job.name;
            warnings.add('temporaryReplacementCover');
        } else risks.add('essentialReplacementDue');
    }
    details.complete = !!(modeled && local.complete && details.routes && controller.capable &&
        !interruptions.some(test => test.status === 'unknown'));
    const status = risks.size ? 'atRisk' : warnings.size ? 'strained' : details.complete ? 'secure' : 'unknown';
    const reasons = [...risks,...warnings];
    if (!reasons.length) reasons.push(status === 'secure' ? 'essentialServicesCovered' :
        pending ? 'spawnPending' : 'incompleteContinuityEvidence');
    return {status,reasons,details};
}

module.exports = {assess};
