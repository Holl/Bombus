// Only the Queen's own judgments can nominate an objective. Candidates are
// tick-local evidence for later arbitration, with no authority to issue orders.
const relationships = require('queen.relationships');
const urgency = require('queen.urgency');
const {candidate} = require('queen.priorities');

function identify(q, tick) {
    const a = q.assessment;
    if (!a || a.tick !== tick || a.queen !== q.name) return null;
    const items = [];
    const report = {tick,queen:q.name,complete:a.complete,items};
    if (!a.concerns.length && !a.opportunity) {
        report.relationships = relationships.analyze(report);
        return report;
    }
    const home = {room:q.name};
    const current = key => q[key] && q[key].tick === tick &&
        a.judgments[key] !== 'unknown' && q[key].status === a.judgments[key] ? q[key] : null;
    function add(objective, category, urgency, reasons, resources, subject = home, dueIn) {
        if (!reasons.length) return;
        const deadline = Number.isSafeInteger(dueIn) && dueIn >= 0 ? tick + dueIn : null;
        items.push(candidate({objective,category,urgency,reasons,resources,subject,deadline}));
    }

    const i = current('independence');
    const risks = i && i.reasons || [];
    const select = (...keys) => keys.filter(key => risks.includes(key));
    const supply = select('cannotSpawnStarter','noLocalChain','noLocalHarvest','noLocalDelivery');
    const blocked = supply.includes('cannotSpawnStarter');
    add('restoreLocalSupply',blocked ? 'survival' : 'continuity',blocked ? 'critical' : 'high',
        supply,['energy','spawn','workforce']);

    const controller = select('downgradeSoon','controllerUncovered');
    const danger = controller.length === 2;
    add('protectController',danger ? 'survival' : 'continuity',danger ? 'critical' : 'high',
        controller,['energy','workforce','time'],home,i && i.controller && i.controller.downgradeIn);
    add('preserveEssentialInfrastructure','continuity','high',
        select('urgentInfrastructure','repairsUncovered'),['energy','workforce','infrastructure']);

    // A scheduling risk and a funding gap can refer to the very same Bee.
    const jobs = i && i.replacements;
    if (jobs && (jobs.firstRisk || jobs.firstShortfall)) {
        const targets = new Map();
        for (const [job,reason] of [[jobs.firstRisk,'replacementRisk'],[jobs.firstShortfall,'replacementShortfall']]) {
            if (!job || !risks.includes(reason)) continue;
            if (!targets.has(job.name)) targets.set(job.name,{due:job.dueIn,reasons:[]});
            const target = targets.get(job.name);
            target.reasons.push(reason);
            target.due = Math.min(target.due,job.dueIn);
        }
        for (const [bee,job] of targets) {
            add('preserveEssentialService','continuity','high',job.reasons,
                ['energy','spawn','time'],{room:q.name,bee},job.due);
        }
    }

    const economy = current('economicHealth');
    const costs = economy && economy.reasons || [];
    const reserves = select('recoveryShortfall');
    if (a.localShortfall > 0) reserves.push('localShortfall');
    if (costs.includes('reserveShortfall')) reserves.push('reserveShortfall');
    add('restoreProtectedReserves','stability','high',reserves,['energy']);
    const balance = select('unsustainableReplacements');
    for (const reason of ['spendingExceedsIncome','projectedShortfall','replacementGap']) {
        if (costs.includes(reason)) balance.push(reason);
    }
    const resilience = current('resilience');
    const baseline = resilience && resilience.baseline;
    if (baseline && Number.isSafeInteger(baseline.firstGapIn) && !reserves.length) {
        balance.push('baselineFundingGap');
    }
    add('sustainOperatingBudget','stability','moderate',balance,['energy'],
        home,economy && economy.funding && economy.funding.firstDeadlineGapIn);

    if (resilience && resilience.status === 'exposed' && !blocked) {
        const reasons = [];
        const exposed = service => service && service.status === 'exposed';
        if (exposed(resilience.drone) || Object.values(resilience.home || {}).some(exposed) ||
            Object.values(resilience.remotes || {}).some(exposed)) reasons.push('supplyInterruption');
        if (Object.values(resilience.spawns || {}).some(exposed)) reasons.push('spawnInterruption');
        if (exposed(resilience.controller) && !controller.length) reasons.push('controllerInterruption');
        add('strengthenContinuity','stability','moderate',reasons,['workforce','infrastructure']);
    }

    const threat = current('threatSeverity');
    if (threat && threat.status !== 'clear') {
        for (const room in threat.rooms) {
            const {status,findings} = threat.rooms[room];
            if (!['critical','serious','watch'].includes(status)) continue;
            const reasons = new Set();
            let due = Infinity;
            for (const finding of findings) {
                if (finding.status !== status || finding.reason === 'presence') continue;
                reasons.add(finding.reason);
                if (Number.isFinite(finding.inTicks)) due = Math.min(due,finding.inTicks);
            }
            const critical = status === 'critical';
            add('protectRealm',critical ? 'survival' : 'stability',
                critical ? 'critical' : status === 'serious' ? 'high' : 'moderate',
                [...reasons],['energy','infrastructure'],{room},due);
        }
    }

    const capacity = current('imperialCapacity');
    if (capacity && capacity.backingGap > 0) {
        add('secureImperialPledges','imperial','high',['pledgeShortfall'],['energy']);
    }
    const development = current('developmentPotential');
    const best = development && development.best;
    if (a.opportunity && best && best.status === 'ready' && best.benefit) {
        const subject = {room:best.room};
        if (best.source) subject.source = best.source;
        add('improve' + best.benefit[0].toUpperCase() + best.benefit.slice(1),'development','low',
            [best.type + 'Opportunity'],['energy','workforce'],subject);
    }
    urgency.assess(report,current);
    report.relationships = relationships.analyze(report);
    return report;
}

module.exports = {identify};
