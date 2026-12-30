// Compare independent opportunities. Ready means worth considering, never authorized.
const benefits = {spawn:'spawnRedundancy',tower:'defense',storage:'energyBuffer',
    extension:'largerBodies',road:'movement',container:'pickupBuffer'};
const priority = {spawn:0,tower:1,storage:2,extension:3,container:4,road:5};
const order = {ready:0,deferred:1,review:2};

function assess(q, tick, imperial) {
    const {investments,independence,economicHealth,resilience,threatSeverity,logistics} = q;
    const {availability,construction,maintenance} = q.realm;
    const current = r => r && r.tick === tick;
    if (![investments,availability,construction,maintenance,logistics,q.composition,q.contribution,
        independence,economicHealth,resilience,threatSeverity].every(current)) {
        return {tick,status:'unknown',reasons:['missingCurrentReport'],projects:[],best:null};
    }

    const {funding,hive,remotes} = investments;
    const gaps = [], holds = [], projects = [], underway = [], studies = [];
    const diagnosis = current(logistics.diagnosis) ? logistics.diagnosis : null;
    const report = {tick,margin:funding.margin,holds,gaps,projects,underway,studies,
        routineGround:[],nextLevel:hive.nextLevel,best:null};
    for (const key of ['independence','economicHealth','resilience','threatSeverity']) {
        if (q[key].status === 'unknown') gaps.push(key + 'Unknown');
    }
    if (threatSeverity.complete === false) gaps.push('threatCoverage');
    if (!Number.isFinite(funding.margin)) gaps.push('funding');
    if (independence.status !== 'independent') holds.push('independence');
    if (!['balanced','surplus'].includes(economicHealth.status)) holds.push('economicHealth');
    if (resilience.status === 'exposed') holds.push('exposed');
    if (['serious','critical'].includes(threatSeverity.status)) holds.push('threat');
    if (imperial.attack) holds.push('imperialAttack');
    if (imperial.order === 'capture') holds.push('imperialCapture');
    if (maintenance.priorities.urgent.length) holds.push('urgentMaintenance');
    // The ledger's blanket presence hold protects offers. Local decisions
    // instead use the Queen's severity judgment. No second deduction of pledges.
    for (const reason of funding.holds) {
        if (reason !== 'threat' && !holds.includes(reason)) holds.push(reason);
    }

    function consider(room, type, estimate, source, review, evidence) {
        const reasons = [];
        if (review) reasons.push(review);
        if (!estimate || !Number.isFinite(estimate.energy)) reasons.push('unpriced');
        if (estimate && estimate.withinLimit !== undefined) {
            if (estimate.withinLimit !== true) reasons.push('quota');
            if (estimate.occupied || estimate.outsideRoom) reasons.push('placement');
        }
        if (type === 'road') reasons.push('terrainAndBenefit');
        const study = reasons.length > 0;
        if (estimate && Number.isFinite(estimate.marginAfter) && estimate.marginAfter < 0) reasons.push('funds');
        if (estimate && !Number.isFinite(estimate.marginAfter)) reasons.push('unknownMargin');
        if (estimate && !Number.isFinite(estimate.workTicks)) reasons.push('noProvenBuilder');
        if (estimate && economicHealth.income && estimate.decayPerTick > economicHealth.income.net) reasons.push('upkeep');
        if (room.backlog > 0) reasons.push('existingWork');
        const blocked = reasons.length || holds.length || gaps.length;
        const status = study ? 'review' : blocked ? 'deferred' : 'ready';
        projects.push({room:room.name,type,source,benefit:benefits[type],status,reasons,evidence,
            count:estimate ? estimate.count : 1,energy:estimate ? estimate.energy : null,
            marginAfter:estimate ? estimate.marginAfter : null,workTicks:estimate ? estimate.workTicks : null,
            gain:estimate ? estimate.gain : null,
            horizon:investments.horizon,decayPerTick:estimate && estimate.decayPerTick,
            breakEvenPerTick:estimate && estimate.breakEvenPerTick});
    }

    function inspect(name, estimates, work) {
        const room = {name,backlog:estimates.backlog};
        if (work.sites) underway.push({room:name,status:work.status,sites:work.sites,
            remaining:work.remaining,ticksLeft:work.ticksLeft});
        if (name === q.name) {
            for (const type in estimates.layout) consider(room,type,estimates.layout[type],null);
            // Beyond the template, flag unlocked capacity for placement review.
            for (const type of ['spawn','tower','storage','extension']) {
                if (!estimates.layout[type] && estimates.units[type]) {
                    consider(room,type,estimates.units[type],null,'unplannedSite');
                }
            }
        }
        for (const id in estimates.sources) {
            const source = estimates.sources[id];
            const finding = diagnosis && diagnosis.sources[id];
            const status = finding && finding.status;
            if (source.coverage === 'ground') {
                // Occasional ground loss is normal. Look for sustained collection
                // pressure rather than treating a dropped pile as an emergency.
                const pressure = finding && finding.evidence && finding.evidence.stockedTicks >= 100 &&
                    finding.evidence.minedPerTick > 0 && ['haulLimited','movementLimited'].includes(status);
                if (pressure) {
                    consider(room,'container',source.container,id,null,{
                        diagnosis:status,stockedTicks:finding.evidence.stockedTicks,
                        groundEnergy:source.groundEnergy,decayEstimate:source.decayEstimate
                    });
                } else if (status && status !== 'unknown') report.routineGround.push(id);
            }
            if (status === 'movementLimited' || source.ticksToSave > 0) {
                studies.push({room:name,source:id,reason:status === 'movementLimited' ?
                    'movementLimited' : 'carrierDeparture',ticksToSave:source.ticksToSave});
            }
        }
    }

    if (!availability.hive.capacity) gaps.push('controllerLimits');
    if (['partial','unknownLevel'].includes(availability.hive.plan.status)) gaps.push('layout');
    report.layout = availability.hive.plan.status;
    function coverage(room) {
        for (const id in room.sources) {
            if (room.sources[id].coverage === 'unknown') gaps.push('source:' + id);
            const route = diagnosis && diagnosis.sources[id];
            if (room.sources[id].coverage === 'ground' && (!route || route.status === 'unknown')) {
                gaps.push('route:' + id);
            }
        }
    }
    coverage(hive);
    for (const name in remotes) {
        if (!remotes[name].estimates) gaps.push('room:' + name);
        else coverage(remotes[name].estimates);
    }
    inspect(q.name,hive,construction.hive);
    for (const name in remotes) {
        const local = remotes[name].estimates;
        if (local) inspect(name,local,construction.remotes[name].work);
    }
    projects.sort((a,b) => order[a.status]-order[b.status] || priority[a.type]-priority[b.type] ||
        a.energy-b.energy || a.room.localeCompare(b.room) || String(a.source).localeCompare(String(b.source)));
    report.best = projects.find(p => p.status === 'ready') || null;
    report.status = gaps.length ? 'unknown' : report.best ? 'ready' :
        projects.some(p => p.status === 'deferred') ? 'deferred' :
        underway.length ? 'underway' : projects.length || studies.length ? 'review' : 'steady';
    report.reasons = [...new Set(gaps.concat(holds))];
    return report;
}

module.exports = {assess};
