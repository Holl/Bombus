// Advisory only. A finding describes the Realm now. A ruling concerns the
// projected consequences of ONE option and never grants an execution order.
const defensiveReadiness = require('queen.defensiveReadiness');
const emergency = require('queen.emergency');
const solvency = require('queen.solvency');
const continuity = require('queen.continuity');
const viability = require('queen.viability');
const strengths = Object.freeze({
    sovereignty:'inviolable', recovery:'inviolable',
    continuity:'protected', security:'protected', solvency:'protected', imperialFidelity:'protected',
    discretionaryReserve:'preferred', fullProductivity:'preferred', projectContinuity:'preferred'
});
const signals = {
    protectController:'sovereignty', restoreLocalSupply:'recovery',
    preserveEssentialInfrastructure:'continuity', preserveEssentialService:'continuity',
    strengthenContinuity:'continuity', protectRealm:'security',
    restoreProtectedReserves:'solvency', sustainOperatingBudget:'solvency',
    secureImperialPledges:'imperialFidelity'
};
const rank = {unknown:0,secure:1,strained:2,atRisk:3};
const own = (map,key) => Object.prototype.hasOwnProperty.call(map,key);

// Absence of a warning cannot establish safety. Later domain reviews can
// affirm security with positive evidence using the same finding format.
function note(report,key,status,evidence) {
    if (!own(strengths,key) || !own(rank,status) || !evidence || !evidence.reason) {
        throw new Error('Invalid protection finding');
    }
    const finding = report.findings[key];
    if (rank[status] > rank[finding.status]) finding.status = status;
    finding.evidence.push(evidence);
}

function assess(q,tick,record) {
    const review = q.priorityCandidates;
    if (!review || review.tick !== tick || review.queen !== q.name) return null;
    const currentReign = record && record.home === q.name && record.status === 'active' &&
        record.lastSeen === tick ? record.reign : null;
    const report = {tick,queen:q.name,reign:currentReign,findings:{}};
    for (const key in strengths) {
        report.findings[key] = {strength:strengths[key],status:'unknown',evidence:[]};
    }
    const assessed = viability.assess(q,tick);
    if (assessed) {
        for (const key of ['sovereignty','recovery']) {
            const {status,reasons,details} = assessed[key];
            report.findings[key].details = details;
            note(report,key,status,{source:'hive',reason:reasons[0],reasons});
        }
    }
    const readiness = defensiveReadiness.assess(q,tick);
    if (readiness) {
        const {status,reasons,details} = readiness;
        report.findings.security.details = details;
        note(report,'security',status,{source:'defense',reason:reasons[0],reasons});
    }
    const services = continuity.assess(q,tick);
    if (services) {
        const {status,reasons,details} = services;
        report.findings.continuity.details = details;
        note(report,'continuity',status,{source:'services',reason:reasons[0],reasons});
    }
    report.emergencies = emergency.grounds(assessed,services);
    const finances = solvency.assess(q,tick);
    for (const key in finances) {
        const {status,reasons,details} = finances[key];
        report.findings[key].details = details;
        note(report,key,status,{source:'treasury',reason:reasons[0],reasons});
    }
    for (const p of review.items) {
        const key = signals[p.objective];
        if (!key) continue;
        const covered = services && p.objective === 'preserveEssentialService' &&
            p.subject && p.subject.bee && services.details.coveredReplacement === p.subject.bee;
        const urgent = !covered && (p.urgency === 'critical' || p.urgency === 'high');
        note(report,key,urgent ? 'atRisk' : 'strained',{
            source:'candidate',objective:p.id,reason:p.consequence && p.consequence.basis || p.reasons[0],
            reasons:p.reasons.slice(),deadline:p.deadline
        });
    }
    const costs = q.contention;
    if (costs && costs.tick === tick && costs.queen === q.name) {
        for (const answer of costs.answers) {
            if (answer.status !== 'shortfall' && answer.status !== 'atRisk') continue;
            const key = answer.reason === 'pledgeBackingGap' ? 'imperialFidelity' :
                answer.resource === 'energy' ? 'solvency' :
                answer.resource === 'infrastructure' ? 'security' : 'continuity';
            // A proposed project's extra cost can exceed the limit even when
            // today's obligations are fully covered. Keep that verdict in contention.
            if (key === 'solvency' && answer.extra > 0 &&
                ['protectedStockShortfall','insufficientMovableEnergy','projectedReserveGap'].includes(answer.reason)) continue;
            note(report,key,answer.status === 'shortfall' ? 'atRisk' : 'strained',
                {source:answer.counselor,reason:answer.reason,objectives:answer.objectives.slice()});
        }
    }
    return report;
}

// Only a separate Empress order can satisfy the extraordinary authority
// requirement. Nothing in the priority, legacy orders or season supplies it.
function explicitOrder(report,order,type) {
    return !!order && order.issuer === 'empress' && order.type === type &&
        order.status === 'active' && order.home === report.queen &&
        Number.isSafeInteger(report.reign) && report.reign > 0 && order.reign === report.reign &&
        Number.isSafeInteger(order.issuedAt) && order.issuedAt >= 0 && order.issuedAt <= report.tick &&
        Number.isSafeInteger(order.expiresAt) && report.tick < order.expiresAt;
}

// Future deliberation supplies the projected state of each affected capability.
// Always require explicit evidence about continued control and viable recovery.
function evaluate(report,option,tick,order) {
    const result = (status,reason,affected = []) => ({status,reason,affected});
    if (!report || !option || !Number.isSafeInteger(tick) || report.tick !== tick ||
        option.tick !== tick || option.queen !== report.queen) return result('unknown','missingCurrentEvidence');
    if (option.kind === 'sacrificeHive') {
        return explicitOrder(report,order,'sacrificeHive') ? result('allowed','explicitImperialOrder') :
            result('blocked','explicitImperialOrderRequired');
    }
    if (!['ordinary','limitedRisk','emergency','directive'].includes(option.kind)) return result('unknown','unknownIntent');
    const impacts = option.impacts || {};
    if (impacts.sovereignty === 'lost' || impacts.recovery === 'lost') {
        return result('blocked','inviolableCapabilityLost');
    }
    if (impacts.sovereignty !== 'preserved' || impacts.recovery !== 'preserved') {
        return result('unknown','viabilityUnproven');
    }
    // A directive applies only to its named response. A request or an
    // imperial category cannot substitute for the separate current order.
    if (option.kind === 'directive' && (!explicitOrder(report,order,'directive') ||
        typeof order.id !== 'string' || !order.id.trim() || order.id !== option.directiveId)) {
        return result('blocked','matchingDirectiveRequired');
    }
    // Bee casualties carry no independent veto. The caller projects the
    // resulting loss of capabilities in impacts, just as for any other cost.
    if (option.beeLosses !== undefined && (!Number.isSafeInteger(option.beeLosses) || option.beeLosses < 0)) {
        return result('unknown','invalidBeeLosses');
    }
    const affected = [];
    let conditional = false;
    for (const key of Object.keys(impacts)) {
        const impact = impacts[key];
        if (!own(strengths,key) || !['preserved','exposed','lost'].includes(impact)) {
            return result('unknown','incompleteImpact');
        }
        if (impact === 'preserved') continue;
        affected.push(key);
        if (strengths[key] === 'protected' &&
            (impact === 'lost' || option.kind !== 'limitedRisk' || key === 'imperialFidelity')) conditional = true;
    }
    if (option.kind === 'directive') {
        if (affected.includes('imperialFidelity')) return result('conditional','conflictingImperialObligations',affected);
        return result('allowed','imperialPrecedence',affected);
    }
    if (option.kind === 'emergency') {
        const protectedKeys = affected.filter(key => strengths[key] === 'protected');
        if (!protectedKeys.length) return result('conditional','ordinaryReviewSufficient',affected);
        return {affected,...emergency.evaluate(report,option,protectedKeys)};
    }
    if (conditional) return result('conditional','protectedTradeoffNeedsReview',affected);
    return result('allowed',affected.length ? 'withinQueenDiscretion' : 'capabilitiesPreserved',affected);
}

module.exports = {strengths,assess,evaluate,explicitOrder};
