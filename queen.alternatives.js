// One change at a time against the same combined assessment. References to
// checks are local to this tick. Never stack hypothetical savings or cover.
const rank = {fits:0,conditional:1,unknown:2,blocked:3};
const units = n => Number.isSafeInteger(n) && n >= 0;
const protectedDuty = item => item.category === 'survival' ||
    (item.authority && (item.authority.binding || item.authority.category === 'survival'));

function compare(report,option,changes) {
    option.changed = [];
    option.remaining = [];
    report.combined.checks.forEach((check,index) => {
        if (check.status === 'fits') return;
        if (changes(check)) option.changed.push(index);
        else {
            option.remaining.push(index);
            if (rank[check.status] > rank[option.status]) option.status = check.status;
        }
    });
    report.alternatives.push(option);
}

function postpone(report,item) {
    const p = item.preservation, total = report.combined.projects;
    if (!total || !units(p.energyKept) || !p.energyKept || protectedDuty(item)) return;
    const after = total.limitAfter === null ? null : total.limitAfter + p.energyKept;
    const balance = total.balanceAfter === null ? null : total.balanceAfter + p.energyKept;
    const option = {kind:'postponeDevelopment',objectives:[item.id],reason:p.reason,
        tradeoff:'delayedCapacity',energyKept:p.energyKept,limitAfter:after,
        preferredGap:balance === null ? null : Math.max(0,report.preservation.floor-balance),
        status:after === null ? 'unknown' : after < 0 ? 'blocked' : 'fits'};
    compare(report,option,c => {
        if (!c.objectives.includes(item.id)) return false;
        if (c.resource === 'intent' || c.reason === 'combinedCostExceedsLocalLimit') return true;
        if (c.objectives.length === 1) return true;
        // A joint answer does not price the reduced set. Never erase an
        // independent baseline funding gap or credit a future project return.
        if (['projectedReserveGap','protectedStockShortfall','insufficientMovableEnergy'].includes(c.reason)) {
            option.recheck = 'reassessReducedBudget';
            if (option.status !== 'blocked') option.status = 'unknown';
            return true;
        }
        return false;
    });
}

function schedules(report,group,items,index,request) {
    const timing = group.timing;
    if (group.resource !== 'spawn' || !timing || !timing.plans || group.status === 'covered') return;
    const ids = group.objectives;
    if (!request || request.objectives.length !== ids.length) return;
    const byBee = new Map(ids.map(id => [items.get(id).bee,items.get(id)]));
    const pool = report.combined.replacements;
    for (const [planIndex,plan] of timing.plans.entries()) {
        // Keep a late order only when there is affirmative evidence for
        // every affected service through this particular handoff.
        const delays = plan.delays || [];
        if (!plan.fits && (!delays.length || delays.some(d => (!d.covered && !d.partial) ||
            protectedDuty(items.get(d.id))))) continue;
        if (plan.fits && planIndex === 0 && timing.status === 'flexible') continue;
        const partial = delays.some(d => !d.covered && d.partial);
        const first = plan.starts[0];
        const cost = byBee.get(first.bee).feasibility.details.cost;
        const ready = pool && pool.ready;
        const gap = !units(cost) || !units(ready) ? null : Math.max(0,cost-ready);
        const option = {kind:plan.fits ? 'changeSpawnOrder' : partial ? 'acceptReducedProduction' : 'useTemporaryCover',
            objectives:ids,group:index,plan:planIndex,first:first.bee,firstIn:first.startIn,firstGap:gap,
            reason:plan.fits ? timing.reason : partial ? 'otherHarvesterMaintainsProduction' : 'temporaryReplacementCover',
            tradeoff:plan.fits ? 'differentStartTimes' : 'delayedReplacement',
            status:gap === null ? 'unknown' : gap && first.startIn === 0 ? 'blocked' : 'conditional',
            recheck:'verifyEnergyAtEachStart'};
        compare(report,option,c => {
            if (c.resource === 'spawn' && c.request === group.request &&
                ['queueMissesDeadline','reorderToMeetDeadlines','currentOrderFits','bothOrdersFit'].includes(c.reason)) {
                return c.objectives.every(id => ids.includes(id));
            }
            return c.resource === 'response' && c.objectives.every(id => ids.includes(id)) &&
                ['queueMissesDeadline','waitForSpawnSlot'].includes(c.reason);
        });
    }
}

// With one replacement there is no shared Spawn question or pair of plans.
// The consequence already tests the actual scheduled delay against the backup.
function singleDelay(report,item) {
    const c = item.consequence;
    if (item.feasibility.reason !== 'queueMissesDeadline' || !(c.lateBy > 0)) return;
    const partial = c.reason === 'otherHarvesterMaintainsProduction';
    if (!partial && c.reason !== 'temporaryReplacementCover') return;
    compare(report,{kind:partial ? 'acceptReducedProduction' : 'useTemporaryCover',objectives:[item.id],
        lateBy:c.lateBy,reason:c.reason,tradeoff:'delayedReplacement',status:'conditional',
        recheck:'verifyEnergyAtEachStart'},check => check.resource === 'response' &&
        check.reason === 'queueMissesDeadline' && check.objectives.includes(item.id));
}

function relief(q,report,item) {
    const composition = q.composition;
    const pool = composition && composition.tick === report.tick && composition.relief;
    if (!pool || item.room !== report.queen) return;
    const controller = item.objective === 'protectController';
    const shared = controller && item.competition.some(i =>
        report.competition[i].reason === 'sameStarterNeededTwice' && report.competition[i].status === 'confirmed');
    const need = controller ? 'assignControllerBee' : 'assignRepairBee';
    if (item.feasibility.reason !== need && !(shared && item.feasibility.status === 'ready')) return;
    const role = controller ? 'carpenters' : 'upgraders';
    if (!(pool[role] >= 2)) return;
    compare(report,{kind:'temporaryReassignment',objectives:[item.id],from:role,remainingCrew:pool[role]-1,
        reason:shared ? 'freeSharedStarter' : need,tradeoff:controller ? 'lessRepairCapacity' : 'lessControllerWork',
        status:'unknown',recheck:'verifyTravelEnergyAndDonorWorkload'},c =>
        c.objectives.includes(item.id) && (c.reason === need || c.reason === 'sameStarterNeededTwice'));
}

// The baseline may report the same queue miss on the shared Spawn and the
// waiting Bee. Only revisit the latter when a tested order gets her there.
function freedStarts(report,item,items) {
    const freed = new Set();
    for (const index of item.competition) {
        const group = report.competition[index];
        if (group.resource !== 'spawn' || !group.timing || group.objectives.length !== 2) continue;
        const peer = items.get(group.objectives.find(id => id !== item.id));
        if (peer && (group.timing.plans || []).some(plan =>
            plan.starts[0].bee === peer.bee && plan.starts[0].slack >= 0)) freed.add(peer.id);
    }
    return freed;
}

function assess(q,report,items) {
    for (const item of report.items) {
        if (item.category === 'development') postpone(report,item);
        if (item.objective === 'protectController' || item.objective === 'preserveEssentialInfrastructure') {
            relief(q,report,item);
        }
        if (item.objective === 'preserveEssentialService' && !protectedDuty(item)) {
            if (!item.competition.some(i => report.competition[i].resource === 'spawn')) singleDelay(report,item);
            if (item.benefit.kind !== 'redundant') continue;
            const d = item.feasibility.details;
            if (!units(d.cost) || !units(d.spawnTicks)) continue;
            const pool = report.combined.replacements;
            const due = pool && units(pool.dueNow) && Number.isSafeInteger(d.latestStart) ?
                pool.dueNow - (d.latestStart <= 0 ? d.cost : 0) : null;
            const refillAfter = units(due) && units(pool.ready) ? Math.max(0,due-pool.ready) : null;
            const freed = freedStarts(report,item,items);
            compare(report,{kind:'skipReplacement',objectives:[item.id],reason:item.benefit.reason,
                tradeoff:'lessTransportRedundancy',avoidedCost:d.cost,spawnTicks:d.spawnTicks,refillAfter,
                status:'unknown',recheck:'reforecastQueueAndFunding'},c =>
                (c.resource === 'response' && c.reason === 'queueMissesDeadline' && freed.has(c.objectives[0])) ||
                (c.objectives.includes(item.id) && (['spawn','response','prerequisite'].includes(c.resource) ||
                    (c.reason === 'spawnRefillNeededNow' && refillAfter === 0))));
        }
    }
    const requests = q.priorityCandidates.relationships.questions;
    report.competition.forEach((group,i) => schedules(report,group,items,i,requests[group.request]));
}

module.exports = {assess};
