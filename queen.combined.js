// Test the whole proposed set once. A preference never removes a demand.
// Evidence comes from this review and the answers already verified by open().
const units = n => Number.isSafeInteger(n) && n >= 0;
const add = (total,n) => total !== null && units(n) && units(total+n) ? total+n : null;
const rank = {fits:0,conditional:1,unknown:2,blocked:3};

function assess(q,report,answers) {
    const combined = report.combined = {status:'fits',checks:[]};
    function check(resource,status,reason,objectives,details) {
        combined.checks.push({resource,status,reason,objectives,...details});
        if (rank[status] > rank[combined.status]) combined.status = status;
    }
    if (!report.assessmentComplete) check('coverage','unknown','partialAssessment',[]);
    if (!report.items.length) {
        if (report.assessmentComplete) combined.status = 'quiet';
        return;
    }

    const requests = q.priorityCandidates.relationships.questions;
    const byRequest = new Map();
    for (const group of report.competition) {
        if (group.resource === 'intent') check('intent','blocked',group.reason,group.objectives);
        else byRequest.set(group.request,group);
    }
    let energy, reordered;
    for (let i = 0; i < requests.length; i++) {
        const {resource,room,objectives,counselor} = requests[i];
        const a = answers[i];
        const group = byRequest.get(i);
        const details = {room,counselor,request:i};
        if (!a) {
            check(resource,'unknown','awaitingAssessment',objectives,details);
            continue;
        }
        if (resource === 'energy') {
            energy = a;
            if (units(a.belowTargetAt)) details.belowTargetAt = a.belowTargetAt;
        }
        const timing = group && group.timing;
        // A queue change for a subset cannot certify the entire request.
        if (resource === 'spawn' && a.status === 'shortfall' && a.reason === 'queueMissesDeadline' &&
            timing && ['sequence','flexible'].includes(timing.status) &&
            group.objectives.length === objectives.length && !a.unspecified && !(a.missing || []).length) {
            reordered = new Set(objectives);
            check(resource,'conditional',timing.reason,objectives,details);
        } else {
            const status = a.status === 'shortfall' ? 'blocked' : a.status === 'atRisk' ? 'conditional' :
                a.status === 'covered' || a.status === 'shared' ? 'fits' : 'unknown';
            const scope = group && group.status === 'confirmed' ? group.objectives : objectives;
            check(resource,status,a.reason || 'missingEvidence',scope,details);
        }
        if (a.partial || (a.reason !== 'unpricedOptions' && Array.isArray(a.unpriced) && a.unpriced.length)) {
            check(resource,'unknown',a.partial ? 'partialAnswer' : 'unpricedOptions',
                a.partial ? objectives : a.unpriced,details);
        }
        if (resource === 'spawn' && timing && ['unknown','conflict'].includes(timing.status) && a.status === 'covered') {
            check(resource,'unknown',timing.reason,objectives,details);
        }
    }

    const projects = [], jobs = [], seen = new Set();
    let extra = 0, due = 0, replacementCost = 0, spawnTicks = 0;
    for (const item of report.items) {
        const f = item.feasibility, d = f.details;
        if (f.status !== 'ready' && !(reordered && reordered.has(item.id) && f.reason === 'queueMissesDeadline')) {
            check('response',f.status === 'needsPreparation' ? 'conditional' : f.status,f.reason,[item.id]);
        }
        if (item.category === 'development') {
            projects.push(item.id);
            const priced = item.benefit.kind === 'capacity' && item.benefit.energy === d.cost && units(d.cost);
            extra = add(extra,priced ? d.cost : null);
            if (!priced) check('energy','unknown','unverifiedProjectCost',[item.id]);
        } else if (item.objective === 'preserveEssentialService') {
            if (!item.bee || seen.has(item.bee)) {
                check('spawn','unknown','ambiguousReplacement',[item.id]);
                continue;
            }
            seen.add(item.bee);
            jobs.push(item.id);
            spawnTicks = add(spawnTicks,d.spawnTicks);
            replacementCost = add(replacementCost,d.cost);
            if (!Number.isSafeInteger(d.latestStart)) due = null;
            else if (d.latestStart <= 0) due = add(due,d.cost);
        }
    }
    for (const condition of report.dependencies) {
        check('prerequisite',condition.status === 'unmet' ? 'conditional' : 'unknown',
            condition.requires,[condition.objective],{gap:condition.gap,deadline:condition.deadline});
    }

    // Only additional project spending consumes the already-net local limit.
    // Existing obligations and overlapping funding warnings are never added.
    const base = report.preservation;
    if (projects.length) {
        if (energy && energy.extra !== extra) check('energy','unknown','projectEstimateMismatch',projects);
        const after = base.limit === null || extra === null ? null : base.limit - extra;
        const balance = base.remaining === null || extra === null ? null : base.remaining - extra;
        combined.projects = {extra,limitAfter:after,balanceAfter:balance,
            preferredGap:balance === null ? null : Math.max(0,base.floor - balance)};
        if (base.limit === null) check('energy','unknown','missingSpendingCeiling',projects);
        else if (after < 0) check('energy','blocked','combinedCostExceedsLocalLimit',projects,{gap:-after});
    }

    // Ready energy is net of accepted starts. Lane occupancy is a workload,
    // not elapsed time across parallel Spawns or a second energy charge.
    if (jobs.length) {
        const findings = q.protections.findings;
        const recovery = findings && findings.recovery && findings.recovery.details;
        const ready = recovery && units(recovery.ready) ? recovery.ready : null;
        if (energy && energy.dueNow !== due) {
            check('energy','unknown','replacementDeadlineMismatch',jobs);
        }
        const refill = ready === null || due === null ? null : Math.max(0,due - ready);
        const replenishment = ready === null || replacementCost === null ? null : Math.max(0,replacementCost - ready);
        combined.replacements = {count:jobs.length,replacementCost,spawnTicks,dueNow:due,ready,refill,replenishment};
        if (spawnTicks === null) check('spawn','unknown','missingSpawnDuration',jobs);
        if (replacementCost === null) check('energy','unknown','missingReplacementCost',jobs);
        if (due === null) check('energy','unknown','incompleteDeadlineCosts',jobs);
        if (ready === null) check('energy','unknown','missingSpawnEnergy',jobs);
        else if (refill > 0) {
            if (!energy || energy.reason !== 'spawnRefillNeededNow') {
                check('energy','blocked','spawnRefillNeededNow',jobs,{gap:refill});
            }
        } else if (refill === 0 && replenishment > 0) {
            check('energy','conditional','refillBeforeLaterStarts',jobs,{gap:replenishment});
        }
    }
}

module.exports = {assess};
