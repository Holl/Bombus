// All offsets are relative to this Queen's current review. Only replacement
// deadlines already include the time to spawn and travel to the assignment.
const ticks = n => Number.isSafeInteger(n) && n >= 0;
const unknown = reason => ({status:'unknown',reason});

function windowFor(item,tick) {
    const f = item.feasibility;
    const d = f.details;
    if (item.objective === 'preserveEssentialService') {
        if (d.spawnOnly !== false || f.reason === 'missingSpawnSchedule' ||
            !Number.isSafeInteger(d.latestStart) || !ticks(d.startIn)) return unknown('missingStartWindow');
        if (f.reason === 'startAlreadyUsed' || f.reason === 'rescheduleStart') return unknown('pendingStartChangesQueue');
        const slack = d.latestStart - d.startIn;
        return {status:slack < 0 ? 'late' : slack === 0 ? 'noSlack' : 'flexible',
            latestStart:d.latestStart,startIn:d.startIn,slack};
    }
    if (!ticks(item.deadline)) return unknown('noDeadline');
    // A breach, downgrade or funding deadline is an event, not a last start.
    const dueIn = item.deadline - tick;
    return {status:dueIn < 0 ? 'overdue' : dueIn === 0 ? 'dueNow' : 'deadlineKnown',dueIn};
}

// Keep other jobs in their exact slots, even on another Spawn. Changing
// lanes would invalidate the travel estimate for this assignment.
function schedule(order,lanes,occupied,nextStart) {
    const free = new Map(), cursor = new Map();
    const starts = [];
    for (const job of order) {
        const lane = lanes.get(job.spawn);
        let start = Math.max(nextStart,free.get(job.spawn) || lane.free);
        let index = cursor.get(job.spawn) || 0;
        while (index < lane.fixed.length) {
            const slot = lane.fixed[index];
            while (occupied.has(start)) start++;
            if (start + job.spawnTicks <= slot.start) break;
            start = Math.max(start,slot.end);
            index++;
        }
        cursor.set(job.spawn,index);
        while (occupied.has(start)) start++;
        const slack = job.latestStart - start;
        starts.push({bee:job.name,spawn:job.spawn,startIn:start,latestStart:job.latestStart,slack});
        free.set(job.spawn,start + job.spawnTicks);
        nextStart = start + 1;
    }
    return {starts,fits:starts.every(s => s.slack >= 0)};
}

function spawnTiming(q,report,group,items) {
    const life = q.lifecycle;
    if (!life || life.tick !== report.tick || !Array.isArray(life.spawnAvailability) ||
        !Array.isArray(life.replacements) || !Array.isArray(life.unknownLifetime) ||
        !Array.isArray(life.unassessed) || life.unknownLifetime.length || life.unassessed.length) {
        return unknown('incompleteSchedule');
    }
    const wanted = new Set(group.objectives.map(id => items.get(id).bee));
    if (wanted.has(undefined) || wanted.size !== group.objectives.length) return unknown('unidentifiedJobs');
    const lanes = new Map();
    for (const lane of life.spawnAvailability) {
        if (!ticks(lane.free)) return unknown('unknownSpawnAvailability');
        lanes.set(lane.name,{free:lane.free,fixed:[]});
    }
    let nextStart = 0;
    for (const a of q.spawnAttempts || []) {
        if (!a.name || a.code !== OK) continue;
        const lane = lanes.get(a.spawn);
        if (!lane || !ticks(a.parts) || !a.parts || typeof CREEP_SPAWN_TIME !== 'number') {
            return unknown('pendingSpawnTiming');
        }
        lane.free = Math.max(lane.free,a.parts * CREEP_SPAWN_TIME);
        nextStart = 1;
    }
    const jobs = [], occupied = new Set();
    for (const job of life.replacements) {
        const lane = lanes.get(job.spawn);
        if (job.blocked || !lane || !ticks(job.startIn) || !ticks(job.spawnTicks) || !job.spawnTicks) {
            return unknown('incompleteSchedule');
        }
        if (wanted.delete(job.name)) {
            if (job.spawnOnly !== false || !Number.isSafeInteger(job.latestStart)) return unknown('missingStartWindow');
            jobs.push(job);
        } else {
            if (job.startIn < nextStart || job.startIn < lane.free) return unknown('pendingStartChangesQueue');
            occupied.add(job.startIn);
            lane.fixed.push({start:job.startIn,end:job.startIn + job.spawnTicks});
        }
    }
    if (wanted.size) return unknown('missingReplacement');
    // Workforce emits the queue in planned start order. Compare both orders
    // for a pair. For larger groups also test earliest completion deadline.
    const baseline = schedule(jobs,lanes,occupied,nextStart);
    const alternative = jobs.length === 2 ? jobs.slice().reverse() : jobs.slice().sort((a,b) =>
        (a.latestStart + a.spawnTicks) - (b.latestStart + b.spawnTicks));
    const plans = [baseline];
    if (alternative.some((job,i) => job !== jobs[i])) plans.push(schedule(alternative,lanes,occupied,nextStart));
    const fitting = plans.filter(p => p.fits);
    if (!fitting.length) return {status:'conflict',reason:'testedOrdersMissDeadline',plans};
    if (fitting.length > 1) return {status:'flexible',reason:'bothOrdersFit',plans};
    return {status:'sequence',reason:baseline.fits ? 'currentOrderFits' : 'reorderToMeetDeadlines',
        starts:fitting[0].starts,plans};
}

function assess(q,report,items) {
    for (const item of report.items) item.timing = windowFor(item,report.tick);
    for (const group of report.competition) {
        if (group.resource === 'spawn' && (group.status === 'confirmed' || group.status === 'covered' ||
            (group.status === 'pressure' && group.reason === 'queueMissesDeadline'))) {
            group.timing = spawnTiming(q,report,group,items);
        } else if (group.status === 'confirmed') {
            if (group.resource === 'intent') group.timing = {status:'conflict',reason:'opposingIntentions'};
            else if (group.reason === 'combinedStartsExceedReadyEnergy') {
                group.timing = {status:'conflict',reason:'energyRequiredNow'};
            } else group.timing = unknown('dutyDurationUnverified');
        }
    }
}

module.exports = {assess};
