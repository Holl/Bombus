// The Queen assesses seasons independently of spawning decisions.
const objectives = {
    spring:'Establishment', summer:'Economic expansion',
    fall:'Computational efficiency', winter:'Survival'
};
const growthTypes = new Set(['spawn','storage','tower','terminal','factory','lab','powerSpawn']);
const decision = (season,reason,room) => ({season,reason,room});

// Phase 1C can supply active Queen projects here. Until then require observed
// work on the relevant structures, not an empty site or an investment option.
function growthEvidence(q,tick) {
    const construction = q.realm.construction;
    if (!construction || construction.tick !== tick || !construction.complete) return null;
    function building(work,room) {
        if (!work || work.status !== 'building') return false;
        for (const type in work.byType) {
            const part = work.byType[type];
            if (!Number.isFinite(part.lastWorked) || tick - part.lastWorked > 100) continue;
            if (growthTypes.has(type) || (type === 'extension' && part.sites >= 2) ||
                (type === 'road' && part.sites >= 5) || (type === 'container' && room !== q.name)) {
                return decision('summer',type + 'Construction',room);
            }
        }
        return false;
    }
    const home = building(construction.hive,q.name);
    if (home) return home;
    for (const name in construction.remotes) {
        const remote = building(construction.remotes[name].work,name);
        if (remote) return remote;
    }
    return false;
}

// Fast path for confirmed emergencies, including ticks without economic history.
function emergency(q,tick,prior) {
    const security = q.threatSeverity;
    if (security && security.tick === tick && security.status === 'critical') return 'criticalThreat';
    const i = q.independence;
    if (!i || i.tick !== tick) return null;
    if (i.reasons.includes('downgradeSoon') && i.reasons.includes('controllerUncovered')) {
        return 'uncoveredDowngrade';
    }
    if (prior.established && i.recovery && i.recovery.blocked) return 'recoveryBlocked';
    return null;
}

function propose(q,tick,prior,crisis) {
    if (crisis) return decision('winter',crisis);
    // Storage starts the transition. Route evidence tells us when it has settled.
    if (prior.current === 'spring' && q.realm.home?.storage) return decision('summer','storageOnline');
    const a = q.assessment, i = q.independence;
    if (!a || a.tick !== tick || !i || i.tick !== tick) return decision(null,'missingReports');
    const reasons = i.reasons;
    const chainLost = reasons.some(r => ['noLocalChain','noLocalHarvest','noLocalDelivery'].includes(r));
    const starter = i.recovery && i.recovery.starters > 0;
    const rebuilding = starter && !i.recovery.blocked && !i.recovery.shortfall;
    const shortage = i.replacements && i.replacements.firstShortfall;
    if (prior.established && prior.current !== 'spring') {
        if (chainLost && !rebuilding) return decision('winter','supplyFailure');
        if (shortage && shortage.dueIn <= 100 && a.judgments.economicHealth === 'strained') {
            return decision('winter','essentialReplacementShortfall');
        }
    }
    // Positive bootstrap evidence distinguishes startup from a runtime reset.
    if (!prior.established && !prior.current && starter && chainLost) return decision('spring','establishingSupply');
    if (!a.complete || i.complete === false) return decision(null,'incompleteEvidence');
    if (prior.current === 'winter' && a.judgments.threatSeverity === 'serious') {
        return decision(null,'threatUnresolved');
    }
    if (i.status === 'dependent' || (chainLost && (!prior.established || rebuilding))) {
        return decision('spring',prior.established ? 'rebuildingSupply' : 'establishingSupply');
    }
    const economy = i.supply && i.supply.economy;
    if (economy === 'direct') return decision('spring','directWorkerSupply');
    if (economy !== 'centralized') {
        // A quiet interval between refills cannot undo an established Hive.
        if (economy === 'transitioning' && !prior.current) return decision('summer','storageOnline');
        return decision(null,'storageFlowUnverified');
    }
    if (prior.current === 'spring' && i.status === 'independent') {
        return decision('summer','centralizedSupply');
    }
    const growth = growthEvidence(q,tick);
    // A funded build can temporarily consume more than the Colony earns.
    // Never waive a missing service or an actual replacement shortfall.
    const fundedBuild = growth && (prior.current === 'fall' || prior.current === 'summer') &&
        a.judgments.economicHealth === 'deficit' && reasons.length === 1 &&
        reasons[0] === 'unsustainableReplacements' && a.localShortfall === 0;
    if (i.status !== 'independent' && !fundedBuild) return decision(null,'independenceUncertain');
    if (growth === null) return decision(null,'constructionUnknown');
    if (growth) return growth;
    // Independence already covers essential infrastructure. CPU efficiency
    // is the next objective, so no CPU or bucket threshold belongs here.
    if (!['balanced','surplus'].includes(a.judgments.economicHealth)) {
        return decision(null,'economyUnsettled');
    }
    return decision('fall','computationalEfficiency');
}

function delay(current,next,crisis) {
    if (!current || crisis) return 0;
    if (next === 'winter') return 50;
    if (current === 'winter') return 250;
    if (current === 'spring' && next === 'summer') return 0;
    return next === 'fall' ? 250 : 100;
}

// Persist only the last transition and one candidate. A missed observation
// breaks confirmation, but never erases the last supported season.
function assess(q,tick,prior={},interval=25) {
    const crisis = emergency(q,tick,prior);
    const next = propose(q,tick,prior,crisis);
    const current = prior.current || null;
    const state = {...prior,tick,interval,current,objective:objectives[current] || null,proposed:next.season,
        reason:next.reason,room:next.room,proposedSince:null,requiredTicks:null};
    if (!next.season) return state;
    const continuous = prior.proposed === next.season && Number.isFinite(prior.proposedSince) &&
        tick >= prior.tick && tick - prior.tick <= Math.max(interval,prior.interval || 0);
    state.proposedSince = continuous ? prior.proposedSince : tick;
    state.requiredTicks = current === next.season ? 0 : delay(current,next.season,crisis);
    if (current !== next.season && tick - state.proposedSince >= state.requiredTicks) {
        state.previous = current;
        state.current = next.season;
        state.objective = objectives[next.season];
        state.since = tick;
        state.enteredBecause = next.reason;
        state.enteredRoom = next.room;
        if (next.season === 'summer' || next.season === 'fall') state.established = true;
    }
    return state;
}

module.exports = {assess,emergency};
