// Potential value of a response, independent of urgency, authority and cost
// of failure. No assumed revenue, automatic spending or future deliveries.
const nonnegative = n => Number.isFinite(n) && n >= 0;
const unknown = reason => ({kind:'unknown',reason});
const services = {
    restoreLocalSupply:'restoreLocalProduction',
    protectController:'retainControllerCapacity',
    preserveEssentialInfrastructure:'maintainInfrastructure',
    restoreProtectedReserves:'restoreRecoveryBuffer',
    sustainOperatingBudget:'sustainOperations',
    strengthenContinuity:'improveResilience',
    secureImperialPledges:'restoreImperialBacking'
};

function development(q,p,tick) {
    const plan = q.developmentPotential;
    const project = plan && plan.tick === tick && plan.status === 'ready' && plan.best;
    if (!project || project.status !== 'ready' || !project.benefit || !project.type ||
        project.room !== p.subject.room || (project.source || null) !== (p.subject.source || null) ||
        !p.reasons.includes(project.type + 'Opportunity') ||
        p.objective !== 'improve' + project.benefit[0].toUpperCase() + project.benefit.slice(1)) {
        return unknown('unverifiedInvestment');
    }
    const benefit = {kind:'capacity',reason:project.benefit,type:project.type,
        energy:project.energy,workTicks:project.workTicks,capacity:{},paybackTicks:null};
    for (const key of ['spawnEnergy','spawns','storage']) {
        if (project.gain && nonnegative(project.gain[key])) benefit.capacity[key] = project.gain[key];
    }
    if (project.count > 0 && project.type === 'tower') benefit.capacity.towers = project.count;
    if (project.horizon > 0 && nonnegative(project.breakEvenPerTick) && nonnegative(project.decayPerTick)) {
        benefit.horizon = project.horizon;
        benefit.breakEvenPerTick = project.breakEvenPerTick;
        benefit.upkeepPerTick = project.decayPerTick;
    }
    if (project.source && project.evidence) {
        benefit.source = project.source;
        benefit.pressure = project.evidence.diagnosis;
        // A buffer helps collect stock but does not fix a shortage of haulers.
        benefit.deliveryGainUnproven = true;
    }
    return benefit;
}

function replacement(q,item,tick) {
    const bee = q.colony && q.colony[item.bee];
    if (!bee || !bee.role) return unknown('missingAssignment');
    const value = {kind:'service',reason:'maintainService',role:bee.role};
    const logistics = q.logistics;
    if (!logistics || logistics.tick !== tick) return value;
    const route = logistics.sources && logistics.sources[bee.source];
    if (bee.role === 'harvester' && route && route.room === q.name) {
        value.reason = 'maintainProduction';
        const demand = logistics.transport;
        const data = demand && demand.tick === tick && demand.sources && demand.sources[bee.source];
        const recent = data && data[100], long = data && data[1500];
        // Only attribute a route's observed throughput to its sole assigned
        // miner. Cap it at measured deliveries to avoid valuing stranded piles.
        if (route.harvesters && route.harvesters.length === 1 && route.harvesters[0] === item.bee &&
            data && data.room === q.name && data.destinationOpen === true && recent && long &&
            recent.samples >= 100 && recent.routeTicks >= 100 && long.samples >= 300 &&
            long.routeTicks >= 300 && long.trips >= 2 &&
            [recent.minedPerTick,recent.deliveredPerTick,long.minedPerTick,long.deliveredPerTick].every(nonnegative)) {
            value.source = bee.source;
            value.recentThroughput = Math.min(recent.minedPerTick,recent.deliveredPerTick);
            value.longThroughput = Math.min(long.minedPerTick,long.deliveredPerTick);
            value.samples = long.samples;
        }
    } else if (['worker','collector','drone'].includes(bee.role)) {
        const staff = q.staffing;
        const advice = staff && staff.tick === tick && staff.status !== 'stale' &&
            (bee.role === 'drone' ? staff.distribution : staff.sources && staff.sources[bee.source]);
        if (!advice || !advice.team || !advice.team.next || advice.team.next.name !== item.bee) return value;
        if (advice.action === 'letExpire') return {kind:'redundant',reason:'capacitySurvivesDeparture',role:bee.role};
        if (advice.nextDecision === 'replace') value.reason = 'preserveDeliveryCapacity';
        const estimates = q.investments && q.investments.tick === tick && q.investments.hive;
        const source = estimates && estimates.sources && estimates.sources[bee.source];
        if (source && source.departure === item.bee && source.ticksToSave > 0) {
            value.cycleReductionNeeded = source.ticksToSave;
        }
    }
    return value;
}

function assessItem(q,p,item,tick) {
    if (p.category === 'development') return development(q,p,tick);
    if (item.objective === 'preserveEssentialService') return replacement(q,item,tick);
    if (item.objective === 'protectRealm') {
        const security = q.protections.findings && q.protections.findings.security;
        const rooms = security && security.details && security.details.rooms;
        const first = rooms && rooms[item.room] && rooms[item.room].first;
        const result = {kind:'service',reason:p.consequence && p.consequence.effect === 'possibleTowerEnergyLoss' ?
            'conserveTowerEnergy' : 'preserveDefensiveResponse'};
        // One room's earliest independent scenario. Do not add exclusive
        // Tower actions together or infer permanent prevention from a horizon.
        if (first && first.supportModeled && nonnegative(first.inTicks)) {
            result.event = first.event;
            result.asset = first.id;
            if (first.supportedIn === null) result.avoidedWithinForecast = true;
            else if (nonnegative(first.supportedIn)) result.delayTicks = Math.max(0,first.supportedIn-first.inTicks);
        }
        return result;
    }
    const reason = Object.prototype.hasOwnProperty.call(services,item.objective) && services[item.objective];
    if (!reason) return unknown('unmodeledBenefit');
    const result = {kind:'service',reason};
    if (item.objective === 'secureImperialPledges' && item.feasibility.details.gap > 0) {
        result.backingGap = item.feasibility.details.gap;
    }
    if (item.objective === 'sustainOperatingBudget' && p.consequence && p.consequence.netDrain > 0) {
        result.deficitPerTick = p.consequence.netDrain;
    }
    return result;
}

// No universal score. Use direct, like-for-like evidence only. The number
// of complementary objectives cannot multiply a single economic benefit.
function compare(group,items) {
    const choices = group.objectives.map(id => items.get(id));
    const result = (status,reason,leading = []) => ({status,reason,leading});
    if (group.timing && ['sequence','flexible'].includes(group.timing.status)) {
        return result('compatible','startsCanMeetDeadlines');
    }
    if (choices.some(i => i.benefit.kind === 'unknown')) return result('unknown','incompleteBenefits');
    if (choices.some(i => i.benefit.kind === 'redundant') &&
        choices.every(i => ['capacitySurvivesDeparture','preserveDeliveryCapacity'].includes(i.benefit.reason))) {
        const needed = choices.filter(i => i.benefit.reason === 'preserveDeliveryCapacity');
        if (needed.length) return result('greaterBenefit','deliveryDependsOnReplacement',needed.map(i => i.id));
        return result('tied','capacitySurvivesDeparture');
    }
    if (!choices.every(i => nonnegative(i.benefit.recentThroughput) && nonnegative(i.benefit.longThroughput))) {
        return result('incomparable','differentOrUnmeasuredBenefits');
    }
    const peak = key => Math.max(...choices.map(i => i.benefit[key]));
    const recent = peak('recentThroughput'), long = peak('longThroughput');
    const leading = choices.filter(i => i.benefit.recentThroughput === recent && i.benefit.longThroughput === long);
    if (!leading.length) return result('unknown','productionTrendsDisagree');
    if (leading.length === choices.length) return result('tied','equalObservedThroughput');
    return result('greaterBenefit','higherObservedThroughput',leading.map(i => i.id));
}

function assess(q,report,items) {
    for (const p of q.priorityCandidates.items) {
        const item = items.get(p.id);
        const value = item.benefit = assessItem(q,p,item,report.tick);
        value.readiness = item.readiness;
        value.alsoSupports = item.supports.map(link => link.id);
    }
    for (const group of report.competition) {
        if (group.status === 'confirmed') group.benefit = compare(group,items);
    }
}

module.exports = {assess,compare};
