// Render current Queen judgments only. Preview uses the same advisory evaluator
// as deliberation and never supplies an imperial order.
const {evaluate,strengths} = require('queen.protections');
const label = key => key.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const rules = {
    sovereignty:'Keep control of the Hive and preserve operational spawning.',
    recovery:'Keep a viable local restart path. A reserve draw alone need not destroy that path.',
    continuity:'Preserve essential services. Check backup coverage before interrupting a route or Spawn.',
    security:'Preserve a credible defensive response in threatened rooms.',
    solvency:'Cover Realm bills and recovery. Check the spending ceiling and upcoming deadlines.',
    imperialFidelity:'Keep existing pledges backed. Exposure requires review even under limited risk.',
    discretionaryReserve:'The contribution floor limits new promises. A shortfall alone does not rule out local work.',
    fullProductivity:'The Queen may reduce output to protect essential services.',
    projectContinuity:'The Queen may pause projects to preserve stronger safeguards.'
};

function summary(report) {
    const groups = {atRisk:[],strained:[],unknown:[],secure:[]};
    for (const [key,f] of Object.entries(report.findings)) {
        if (f.strength === 'preferred' && f.status === 'unknown') continue;
        groups[f.status].push(label(key));
    }
    const parts = [];
    for (const key of ['atRisk','strained','unknown']) {
        if (groups[key].length) parts.push(label(key) + ' · ' + groups[key].join(', '));
    }
    if (!parts.length) parts.push('No warnings among assessed safeguards');
    if (report.emergencies.length) parts.push('Emergency grounds identified · No automatic exception');
    return 'Safeguards · ' + parts.join(' | ');
}

const explanations = {
    missingCurrentEvidence:'Use the current tick and the Queen whose report is being inspected.',
    explicitImperialOrderRequired:'Only an active Empress order for this Hive and reign can authorize sacrifice. Preview carries no order.',
    unknownIntent:'Choose ordinary, limitedRisk, emergency, directive or sacrificeHive.',
    matchingDirectiveRequired:'A matching current Empress directive is required. Preview carries no order.',
    conflictingImperialObligations:'Refer competing imperial obligations to the Empress. Existing pledges remain recorded.',
    imperialPrecedence:'A current directive takes precedence over local operations while survival remains viable.',
    invalidBeeLosses:'Supply a nonnegative whole number of Bee casualties.',
    inviolableCapabilityLost:'The Queen cannot surrender control or sacrifice the ability to recover.',
    viabilityUnproven:'Show that both sovereignty and recovery will be preserved.',
    incompleteImpact:'Each affected safeguard needs a projection of preserved, exposed or lost.',
    protectedTradeoffNeedsReview:'The proposed risk exceeds ordinary discretion. Review protected losses and any exposure of imperial pledges.',
    withinQueenDiscretion:'The declared tradeoff falls within the Queen’s discretion.',
    capabilitiesPreserved:'All declared safeguards remain intact.',
    ordinaryReviewSufficient:'No protected exposure was declared. Review this as an ordinary option.',
    noCurrentEmergencyGrounds:'The stated cause does not match a current emergency finding for this Hive.',
    survivalBenefitUnproven:'Show that the threatened capability would be lost without this response.',
    saferResponseAvailable:'A safer effective response takes precedence.',
    incompleteEmergencyAssessment:'Supply response timing and establish whether a safer alternative exists.',
    invalidLossTiming:'Loss timing must be a nonnegative whole number of ticks.',
    lossTimingUnproven:'Supply a projected loss deadline in ticks.',
    responseTooLate:'The response takes effect after the projected loss.',
    protectedLossNeedsReview:'An emergency exception covers temporary exposure only. A protected loss requires review.',
    pledgeExposureUnverified:'Verify current pledge backing and specify a positive whole amount within the outstanding balance.',
    undeclaredPledgeExposure:'Declare imperial fidelity as exposed when putting pledged energy at risk.',
    emergencyExposureJustified:'The projected response prevents loss in time with no safer effective alternative.'
};

function preview(report,input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return 'Supply a proposed option for review.';
    const option = {queen:report.queen,tick:report.tick,...input};
    const ruling = evaluate(report,option,report.tick);
    const lines = ['Advisory ruling · Queen of ' + report.queen + ' · Tick ' + report.tick +
        ' · ' + ruling.status,explanations[ruling.reason] || label(ruling.reason)];
    if (ruling.reason === 'missingCurrentEvidence') return lines.join('\n');
    if (Number.isSafeInteger(option.beeLosses) && option.beeLosses > 0) {
        lines.push('Projected Bee losses · ' + option.beeLosses + ' · Assess the capabilities lost');
    }
    if (option.kind !== 'sacrificeHive') {
        for (const key in strengths) {
            const impact = option.impacts && option.impacts[key];
            if (impact === undefined && strengths[key] !== 'inviolable') continue;
            const projection = ['preserved','exposed','lost'].includes(impact) ? impact : 'unproven';
            lines.push(label(key) + ' · ' + strengths[key] + ' · Currently ' +
                label(report.findings[key].status) + ' · Projected ' + projection);
        }
    }
    const proof = option.kind === 'emergency' && option.emergency;
    const cause = proof && report.emergencies.find(c => c.reason === proof.reason);
    if (cause) {
        const deadlines = [cause.dueIn,proof.lossIn].filter(n => Number.isSafeInteger(n) && n >= 0);
        lines.push('Emergency · ' + label(cause.reason) + ' · Preserve ' + label(cause.capability) +
            (deadlines.length ? ' · Loss in ' + Math.min(...deadlines) + ' ticks' : ' · Loss timing unknown') +
            (Number.isSafeInteger(proof.effectiveIn) && proof.effectiveIn >= 0 ? ' · Response in ' + proof.effectiveIn + ' ticks' : ''));
    }
    const exception = ruling.exception;
    if (exception) {
        lines.push('Exception for this option and tick only · Exposed ' + exception.exposed.map(label).join(', '));
        if (exception.reviewPledges) lines.push('Review ' + exception.pledgedEnergy + ' pledged energy · At least ' +
            exception.minimumAllocatedExposure + ' allocated to projects · Ledger unchanged');
    }
    lines.push('Based on supplied projections · No action issued');
    return lines.join('\n');
}

module.exports = {summary,rules,preview};
