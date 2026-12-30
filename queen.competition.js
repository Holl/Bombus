// Identify conflicts in the tested arrangements. No ranking, alternative
// schedules or resource reservations here. A general shortage proves less
// than two identified duties needing the very same capacity.
function identify(review,items,answers) {
    const groups = [];
    function add(status,reason,resource,room,ids,request) {
        const objectives = ids.filter(id => items.has(id));
        if (objectives.length < 2) return;
        const index = groups.length;
        groups.push({status,reason,resource,room,objectives,request});
        for (const id of objectives) items.get(id).competition.push(index);
    }
    for (const conflict of review.relationships.incompatible || []) {
        add('confirmed',conflict.reason,'intent',null,conflict.objectives,null);
    }
    // Only questions already commissioned by this Queen are considered.
    const requests = review.relationships.questions;
    for (let i = 0; i < requests.length; i++) {
        const {resource,room,objectives} = requests[i];
        const a = answers[i];
        const record = (status,reason,ids = objectives) => add(status,reason,resource,room,ids,i);
        if (!a) {
            record('unknown','awaitingAssessment');
            continue;
        }
        if (a.status === 'shortfall' && a.reason === 'sameStarterNeededTwice' && resource === 'workforce') {
            const duties = objectives.filter(id => {
                const item = items.get(id);
                return item && ['restoreLocalSupply','protectController'].includes(item.objective);
            });
            if (duties.length === 2) {
                record('confirmed',a.reason,duties);
                continue;
            }
        }
        if (resource === 'energy' && a.reason === 'spawnRefillNeededNow' && a.status === 'shortfall') {
            // Count only named replacements that could each use the opening
            // pool on their own. A lone unaffordable body is a separate problem.
            const available = a.dueNow - a.refill;
            let total = 0;
            const competing = objectives.filter(id => {
                const item = items.get(id);
                if (!item || item.objective !== 'preserveEssentialService') return false;
                const {latestStart,cost} = item.feasibility.details;
                if (latestStart !== 0 || !Number.isSafeInteger(cost) || cost <= 0 || cost > available) return false;
                total += cost;
                return true;
            });
            if (competing.length > 1 && total > available) {
                record('confirmed','combinedStartsExceedReadyEnergy',competing);
                continue;
            }
        }
        if (resource === 'spawn' && a.reason === 'queueMissesDeadline' && a.status === 'shortfall') {
            // Two starts due now cannot share the Queen's one start this tick.
            // A single late job could have been late even in an empty queue.
            const due = new Set((a.starts || []).filter(job => job.latestStart === 0 &&
                !job.blocked && job.spawnOnly === false).map(job => job.bee));
            const simultaneous = objectives.filter(id => {
                const item = items.get(id);
                return item && item.objective === 'preserveEssentialService' && due.has(item.bee);
            });
            if (simultaneous.length > 1) {
                record('confirmed','simultaneousStartsDue',simultaneous);
                continue;
            }
            // In the tested queue an earlier job can occupy this lane through
            // a later job's last safe start. Reordering belongs to a later pass.
            const lanes = new Map();
            const contested = new Set();
            for (const job of a.starts || []) {
                if (!job.spawn || job.blocked || job.spawnOnly !== false ||
                    !Number.isSafeInteger(job.startIn) || !Number.isSafeInteger(job.latestStart)) continue;
                const prior = lanes.get(job.spawn);
                if (prior && job.startIn > job.latestStart && prior.startIn <= job.latestStart &&
                    prior.startIn + prior.spawnTicks > job.latestStart) {
                    contested.add(prior.bee);
                    contested.add(job.bee);
                }
                if (job.startIn <= job.latestStart && job.spawnTicks > 0) lanes.set(job.spawn,job);
            }
            if (contested.size) {
                const delayed = objectives.filter(id => items.has(id) && contested.has(items.get(id).bee));
                if (delayed.length > 1) {
                    record('confirmed','spawnOccupiedThroughDeadline',delayed);
                    continue;
                }
            }
        }
        if (a.status === 'shortfall' || a.status === 'atRisk') {
            record('pressure',a.reason);
        } else if (a.partial || (a.unpriced && a.unpriced.length)) {
            record('unknown',a.partial ? 'partialAnswer' : 'unpricedOptions');
        } else if (a.status === 'covered' || a.status === 'shared') {
            record(a.status,a.reason);
        } else record('unknown',a.reason || 'missingEvidence');
    }
    return groups;
}

module.exports = {identify};
