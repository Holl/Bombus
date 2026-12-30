// Review one local handoff, even if the normal queue has
// enough slack that no replacement warning was raised.
const spawner = require('queen.spawner');
const protections = require('queen.protections');
const scheduler = require('tools.scheduler');
const units = n => Number.isSafeInteger(n) && n >= 0;

function assess(q,review) {
    const {tick,queen,reign} = review;
    const life = q.lifecycle, home = q.realm && q.realm.home;
    if (!life || life.tick !== tick || !Array.isArray(life.replacements) ||
        !home || !Array.isArray(home.sources) || home.name !== queen || home.lastSeen !== tick || !home.visible) return null;
    const interval = scheduler.lifecycleInterval();
    const routes = q.logistics && q.logistics.tick === tick && q.logistics.queen === queen && q.logistics.sources;
    let best = null;
    for (const job of life.replacements) {
        if (job.role !== 'harvester' || job.room !== queen || !units(job.ttl)) continue;
        const bee = q.colony && q.colony[job.name];
        if (!bee || bee.spawning || bee.role !== job.role || bee.source !== job.source || bee.ttl !== job.ttl ||
            !job.source || !home.sources.some(s => s.id === job.source)) continue;
        const body = spawner.harvesterRecipe(bee.physical && bee.physical.design);
        const known = body && body.cost === job.cost && body.spawnTicks === job.spawnTicks &&
            job.opening && units(job.opening.travelMin);
        // Estimate plain travel for the current recipe. The route distance is
        // still a lower bound. Allow one tick to hand an order to the spawner.
        const travel = known ? job.opening.travelMin * Math.ceil(body.work / body.moves) : null;
        const startIn = known ? job.ttl - body.spawnTicks - travel : null;
        if (job.ttl > life.horizon && (!known || startIn > interval + 1)) continue;
        const evidence = {tick,queen,reign,bee:job.name,source:job.source,ttl:job.ttl,
            spawn:job.opening && job.opening.spawn,level:body && body.level,cost:body && body.cost,
            spawnTicks:body && body.spawnTicks,travel,startIn};
        const result = (decision,reason) => ({...evidence,decision,reason});
        const route = routes && routes[job.source];
        const accepted = (q.spawnAttempts || []).find(a => a.name && a.code === OK &&
            a.role === 'harvester' && a.source === job.source);
        let finding;
        if (accepted) finding = result('decline','replacementUnderway');
        else if (!route || route.room !== queen || !Array.isArray(route.harvesters) || !route.harvesters.includes(job.name)) {
            finding = result('wait','sourceCoverageUnknown');
        } else {
            for (const name of route.harvesters) {
                if (name === job.name) continue;
                const other = q.colony[name];
                if (!other || other.role !== 'harvester' || other.source !== job.source) continue;
                if (other.spawning) {
                    finding = result('decline','replacementUnderway');
                    break;
                }
                const power = other.physical && other.physical.capabilities;
                if (body && other.room === queen && other.ttl > job.ttl + interval &&
                    power && power.harvest >= body.work * HARVEST_POWER &&
                    ['ground','onSite','onContainer','offContainer'].includes((route.positions || {})[name])) {
                    finding = result('decline','sourceCovered');
                    break;
                }
                if (other.ttl >= job.ttl || !units(other.ttl)) finding = result('wait','verifyOtherHarvester');
            }
        }
        if (!finding && !known) finding = result('wait',job.blocked || 'missingHandoffEstimate');
        if (!finding && startIn > interval + 1) finding = result('wait','reviewBeforeHandoff');
        // An already-covered source cannot hide a second source needing action.
        const priority = !finding ? 0 : finding.decision === 'decline' ? 2 : 1;
        const due = known ? startIn : job.ttl;
        if (!best || priority < best.priority || (priority === best.priority && due < best.due)) {
            best = {job,evidence,finding,priority,due};
        }
    }
    // Workforce omits a body it could not price from the replacement queue.
    if (!best) {
        for (const name of life.unassessed || []) {
            const bee = q.colony && q.colony[name];
            if (bee && bee.role === 'harvester' && !bee.spawning && units(bee.ttl) && bee.ttl <= life.horizon &&
                home.sources.some(s => s.id === bee.source)) {
                return {tick,queen,reign,bee:name,source:bee.source,ttl:bee.ttl,
                    decision:'wait',reason:'missingHandoffEstimate'};
            }
        }
        return null;
    }
    if (best.finding) return best.finding;
    return decide(q,review,best.job,best.evidence);
}

// Only a due local handoff may rely on current stock during the Economist's
// warm-up. A skipped report, broken supply route or known deficit cannot qualify.
function fundedDuringWarmup(q,e,funds,deadline) {
    const {forecast,flows,reserve,economicHealth,independence} = q;
    if (![flows,reserve,economicHealth,independence].every(r=>r?.tick === e.tick) ||
        !['baseline','observed'].includes(flows.status) ||
        !economicHealth.reasons?.includes('insufficientHistory') ||
        !independence.reasons?.includes('productionHistory') ||
        !reserve.supply?.capable?.includes(e.source) ||
        reserve.firstDeadlineBelowTargetIn !== null ||
        forecast.firstUnfundedDeadlineIn !== null) return false;

    const rate = forecast.rate;
    const due = forecast.windows?.[0]?.cost;
    if (!units(rate?.samples) || rate.samples >= 100 || rate.perTick !== null ||
        !units(due) || !units(deadline.dueIn)) return false;
    // The zero-income window already charges every body due immediately.
    // Travel may require this start earlier than the generic queue predicts.
    return funds.operatingMargin >= due + (deadline.dueIn === 0 ? 0 : e.cost);
}

function decide(q,review,job,e) {
    const safeguards = q.protections, f = safeguards.findings || {};
    const wait = reason => ({...e,decision:'wait',reason});
    const recovery = f.recovery && f.recovery.details;
    const funds = f.solvency && f.solvency.details;
    const pledge = f.imperialFidelity;
    if ((safeguards.emergencies || []).length || q.starterWait ||
        review.items.some(i => i.category === 'survival' && i.bee !== e.bee)) return wait('survivalFirst');
    if (review.items.some((i,index) => i.authority && i.authority.binding && i.bee !== e.bee &&
        (q.priorityCandidates.items[index].resources || []).some(r => r === 'spawn' || r === 'energy'))) {
        return wait('imperialDutyFirst');
    }
    if (!pledge || pledge.status !== 'secure' || !pledge.details || pledge.details.backingGap !== 0) return wait('verifyImperialBacking');
    if (job.blocked || !e.spawn || !units(job.opening.free)) return wait(job.blocked || 'missingSpawnSchedule');
    if (job.opening.free > 1) return wait('spawnUnavailable');
    if (recovery && recovery.spent > 0) return wait('spawnAlreadyUsed');
    if (!recovery || !units(recovery.ready) || !units(recovery.starterCost)) return wait('missingSpawnEnergy');
    e.ready = recovery.ready;
    if (e.ready < e.cost) return wait('insufficientEnergy');
    if (e.ready - e.cost < recovery.starterCost) return wait('preserveStarterEnergy');
    // Compare today's price to accessible funds after recovery and pledges.
    // The timed balances already include this body and observed running costs.
    // A project shortfall cannot veto a funded essential replacement.
    const forecast = q.forecast;
    const deadline = forecast?.tick === e.tick && forecast.complete && Array.isArray(forecast.deadlines) &&
        forecast.deadlines.find(d => d.name === e.bee && d.cost === e.cost && d.spawnTicks === e.spawnTicks);
    if (!deadline || !units(funds?.operatingMargin) || funds.operatingMargin < e.cost ||
        funds.firstGapIn !== null || funds.firstReserveGapIn !== null) return wait('verifyReplacementFunding');
    const warmup = funds.projectedOperatingMargin === null && fundedDuringWarmup(q,e,funds,deadline);
    if (!warmup && !units(funds.projectedOperatingMargin)) return wait('verifyReplacementFunding');

    // Independence also waits for delivery history. Verify restart capability
    // locally for this decision without upgrading the Hive's overall rating.
    const restart = warmup && f.recovery.status === 'unknown' && recovery.restart === 'funded' &&
        recovery.reserveGap === 0 && units(recovery.earliestHarvestIn);
    const control = f.sovereignty && f.sovereignty.details;
    if (!control || !units(recovery.starterIn) || f.sovereignty.status !== 'secure' ||
        (f.recovery.status !== 'secure' && !restart) ||
        !(control.downgradeIn > 1 + e.spawnTicks + recovery.starterIn)) return wait('verifyHiveRecovery');
    const ruling = protections.evaluate(safeguards,{tick:e.tick,queen:e.queen,kind:'ordinary',
        impacts:{sovereignty:'preserved',recovery:'preserved',imperialFidelity:'preserved',solvency:'preserved'}},e.tick);
    if (ruling.status !== 'allowed') return wait(ruling.reason);
    if (warmup) return {...e,decision:'replace',reason:'fundedDuringWarmup',
        samples:forecast.rate.samples,starterCost:recovery.starterCost};
    return {...e,decision:'replace',reason:e.startIn < 1 ? 'handoffAlreadyLate' : 'preserveLocalHarvest'};
}

module.exports = {assess};
