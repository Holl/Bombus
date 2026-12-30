// Exposure if an objective slips. Classify the service at risk, never the
// original cost of a Bee. Comparisons are advisory and separate from authority.
const severity = ['opportunity','disruption','essential','survival'];
const recovery = ['covered','temporary','requiresWork','externalHelp'];
const ticks = n => Number.isSafeInteger(n) && n >= 0;

// Another active miner can keep a source producing at reduced throughput.
// Only inspect the relevant route. Its crew must outlive the projected gap.
function miningBackup(q,name,tick) {
    const member = q.colony && q.colony[name];
    if (!member || member.role !== 'harvester' || !member.source ||
        !q.logistics || q.logistics.tick !== tick || !q.composition || q.composition.tick !== tick) return null;
    const route = q.logistics.sources && q.logistics.sources[member.source];
    if (!route || route.room !== q.name || !route.positions || !route.harvesters) return null;
    let through = null;
    for (const other of route.harvesters) {
        if (other === name || !['onContainer','onSite','offContainer','ground'].includes(route.positions[other])) continue;
        const bee = q.colony[other];
        if (!bee || bee.spawning || !ticks(bee.ttl) || !bee.physical || !bee.physical.capabilities ||
            !(bee.physical.capabilities.harvest > 0)) continue;
        through = Math.max(through || 0,bee.ttl);
    }
    return through;
}

function assessItem(q,p,item,tick) {
    const findings = q.protections.findings || {};
    const details = key => findings[key] && findings[key].details;
    const control = details('sovereignty');
    const restart = details('recovery');
    const continuity = details('continuity');
    const c = p.consequence || {};
    const loss = (severity,recoverability,reason,facts = {}) => ({
        effect:c.effect || p.objective,severity,recoverability,reason,...facts
    });
    const unknown = reason => loss('unknown','unknown',reason);
    switch (item.objective) {
        case 'preserveEssentialService': {
            const d = item.feasibility.details;
            const facts = {};
            if (ticks(d.cost)) facts.replacementEnergy = d.cost;
            if (ticks(d.ttl)) facts.remainingLife = d.ttl;
            if (ticks(d.spawnTicks) && ticks(d.travelMin)) facts.leadTime = d.spawnTicks + d.travelMin;
            if (Number.isFinite(item.timing.slack)) facts.lateBy = Math.max(0,-item.timing.slack);
            if (continuity && continuity.coveredReplacement === item.bee && ticks(continuity.horizon)) {
                facts.coverThrough = continuity.horizon;
                if (ticks(facts.remainingLife) && ticks(facts.lateBy) &&
                    facts.remainingLife + facts.lateBy <= facts.coverThrough) {
                    return loss('disruption','covered','temporaryReplacementCover',facts);
                }
            }
            const backup = ticks(facts.leadTime) ? miningBackup(q,item.bee,tick) : null;
            if (ticks(backup) && ticks(facts.remainingLife) && ticks(facts.lateBy) &&
                backup > facts.remainingLife + facts.lateBy) {
                facts.productionThrough = backup;
                return loss('disruption','requiresWork','otherHarvesterMaintainsProduction',facts);
            }
            if (item.feasibility.reason === 'noOperationalSpawn') {
                return loss('essential','externalHelp','noOperationalSpawn',facts);
            }
            if (!ticks(facts.leadTime) || !ticks(facts.lateBy)) {
                return loss('essential','unknown','unverifiedReplacementWindow',facts);
            }
            return loss('essential','requiresWork','replacementNeededForService',facts);
        }
        case 'restoreLocalSupply':
            if (!restart) return unknown('restartUnverified');
            if (restart.starters > 0 && restart.harvestIn === 0) return loss('disruption','covered','starterCoveringSupply');
            if (restart.restart === 'blocked' || item.feasibility.reason === 'noDemonstratedRefillPath') {
                return loss('survival','externalHelp','independentRestartUnavailable');
            }
            if (ticks(restart.earliestHarvestIn)) return loss('essential','requiresWork','localRestartPossible',
                {earliestHarvestIn:restart.earliestHarvestIn});
            return loss('essential','unknown','restartUnverified');
        case 'protectController':
            if (!control || !ticks(control.downgradeIn) || !(control.level > 0)) return unknown('controllerTimerUnknown');
            return control.level === 1 ?
                loss('survival','externalHelp','ownershipAtStake',{downgradeIn:control.downgradeIn}) :
                loss('essential','requiresWork','controllerLevelAtStake',{downgradeIn:control.downgradeIn});
        case 'protectRealm': {
            const security = details('security');
            const room = security && security.rooms && security.rooms[item.room];
            if (item.room === q.name && control && control.activeSpawns === 1 && ticks(control.spawnLossIn)) {
                return loss('survival','externalHelp','lastSpawnLossProjected',{lossIn:control.spawnLossIn});
            }
            if (room && room.first && ticks(room.first.inTicks)) {
                const event = room.first;
                const threat = q.threatSeverity;
                const local = threat && threat.tick === tick && threat.rooms && threat.rooms[item.room];
                const match = local && (local.findings || []).find(f => f.id === event.id &&
                    f.reason === event.event && f.inTicks === event.inTicks);
                const facts = {asset:event.id,eventIn:event.inTicks};
                if (match && match.impact && match.impact.escalates) {
                    return loss('essential','unknown','serviceLossProjected',facts);
                }
                if (match && match.impact && !match.impact.contextOnly && match.impact.status === 'resilient') {
                    return loss('disruption','covered','lossWithinResilienceForecast',facts);
                }
                return loss('unknown','unknown',event.event,facts);
            }
            if (c.effect === 'possibleTowerEnergyLoss') return loss('disruption','unknown','possibleTowerDrain');
            return unknown('assetLossUnverified');
        }
        case 'preserveEssentialInfrastructure':
            if (continuity && continuity.urgentRepairs > 0) {
                return loss('essential','requiresWork','urgentRepairsOutstanding');
            }
            return unknown('assetLossUnverified');
        case 'secureImperialPledges':
            return c.gap > 0 ? loss('essential','requiresWork','pledgeBackingGap',{gap:c.gap}) :
                unknown('pledgeBackingUnverified');
        case 'restoreProtectedReserves':
        case 'sustainOperatingBudget':
            if (ticks(c.unfundedIn)) return loss('essential','requiresWork','scheduledCostsUnfunded',{unfundedIn:c.unfundedIn});
            if (c.affects) return loss('essential','requiresWork','essentialReplacementAtRisk',{affected:c.affects});
            if (c.basis === 'bufferProjectedToRecover') return loss('disruption','temporary',c.basis);
            return loss('disruption','requiresWork',c.basis || 'fundingPressure');
        case 'strengthenContinuity':
            return loss('disruption','unknown','interruptionScenarioOnly');
        default:
            return item.category === 'development' || item.category === 'prosperity' ?
                loss('opportunity','temporary','optionalBenefitDelayed') : unknown('consequenceUnverified');
    }
}

// Compare severity first. Only use recovery effort to distinguish like losses.
// Unknown evidence never counts as an inexpensive loss.
function compare(group,items) {
    const timing = group.timing;
    if (timing && timing.plans) {
        const byBee = new Map(group.objectives.map(id => [items.get(id).bee,items.get(id)]));
        for (const plan of timing.plans) {
            plan.delays = [];
            for (const start of plan.starts) {
                if (start.slack >= 0) continue;
                const item = byBee.get(start.bee);
                const c = item.consequence;
                const lateBy = -start.slack;
                const covered = ticks(c.coverThrough) && ticks(c.remainingLife) && c.remainingLife + lateBy <= c.coverThrough;
                const partial = ticks(c.productionThrough) && c.remainingLife + lateBy < c.productionThrough;
                plan.delays.push({id:item.id,lateBy,covered,partial});
            }
        }
    }
    if (timing && (timing.status === 'sequence' || timing.status === 'flexible')) {
        return {status:'avoidable',reason:'startsCanMeetDeadlines',leading:[]};
    }
    // A short delay may be covered while a longer alternative outlasts
    // the same backup. Do not extend the baseline finding to that plan.
    if (timing && timing.plans && timing.plans.some(plan => plan.delays.some(delay =>
        !delay.covered && !delay.partial && items.get(delay.id).consequence.severity === 'disruption'))) {
        return {status:'unknown',reason:'delayExceedsCoverWindow',leading:[]};
    }
    return compareLosses(group.objectives,items);
}

// Reuse the same ordering within an authority tier without rebuilding plans.
function compareLosses(objectives,items) {
    let leading = [], highest = -1;
    for (const id of objectives) {
        const rank = severity.indexOf(items.get(id).consequence.severity);
        if (rank < 0) return {status:'unknown',reason:'incompleteConsequences',leading:[]};
        if (rank > highest) {
            leading = [];
            highest = rank;
        }
        if (rank === highest) leading.push(id);
    }
    if (leading.length === 1) return {status:'greaterLoss',reason:'greaterServiceImpact',leading};
    const ranks = leading.map(id => recovery.indexOf(items.get(id).consequence.recoverability));
    if (ranks.includes(-1)) return {status:'unknown',reason:'recoveryUnverified',leading:[]};
    const hardest = Math.max(...ranks);
    leading = leading.filter((id,i) => ranks[i] === hardest);
    return leading.length === 1 ? {status:'greaterLoss',reason:'harderToRecover',leading} :
        {status:'tied',reason:'comparableConsequences',leading};
}

function assess(q,report,items) {
    for (const p of q.priorityCandidates.items) {
        const item = items.get(p.id);
        item.consequence = assessItem(q,p,item,report.tick);
    }
    for (const group of report.competition) {
        if (group.status === 'confirmed') group.consequence = compare(group,items);
    }
}

module.exports = {assess,compareLosses};
