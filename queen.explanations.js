// Render on demand from this tick's findings. No new comparison or live reads.
const authority = {
    preserveHive:['Hive survival comes first','the threat to survival or the available recovery path changes'],
    imperialObligation:['A binding imperial duty takes precedence','the Empress revises the duty or Hive survival is threatened'],
    negotiableRequest:['The Empress’s request has priority and remains negotiable','the request changes or local survival is threatened'],
    higherLocalResponsibility:['The higher local responsibility takes precedence','the duties change or another response can cover both']
};
const gaps = {
    unverifiedAuthority:['I cannot verify every competing duty','the orders or pledge balances are verified'],
    delayExceedsCoverWindow:['A tested delay could outlast the available backup','coverage extends through the handoff or a shorter delay is demonstrated'],
    incompleteConsequences:['I cannot establish what each delay would cost','the missing service impacts are known'],
    recoveryUnverified:['The losses look equally serious, but recovery is uncertain','the recovery paths are verified'],
    dutyDurationUnverified:['I cannot tell whether one Bee can cover both duties in time','the duty durations and travel times are known'],
    productionTrendsDisagree:['Recent and longer-term throughput favor different routes','the same route leads in both windows'],
    incompleteBenefits:['I lack evidence of what each response would protect','the missing benefits are established'],
    differentOrUnmeasuredBenefits:['I have no common measure for these benefits','their effects can be compared or the risks diverge']
};
const saving = {
    exceedsLocalLimit:'the cost exceeds my local spending limit',
    drawsOnPreferredReserve:'the cost would draw down my preferred reserve',
    rebuildPreferredReserve:'my preferred reserve needs rebuilding',
    deliveryGainUnproven:'extra deliveries are unproven',
    preserveFlexibility:'keeping the energy preserves flexibility',
    fundingUnderPressure:'future bills or recovery funds are at risk',
    pledgesUnderReview:'imperial pledges need review',
    unfavorableOutlook:'the economic outlook is weak',
    defensiveReadiness:'the Hive faces a serious threat',
    imperialCampaign:'an imperial campaign may need the energy'
};
const recovery = {
    covered:'backup is available within the modeled window',
    temporary:'the effect appears temporary',
    requiresWork:'restoring the service takes work',
    externalHelp:'recovery could require outside help',
    unknown:'recovery is uncertain'
};

function exposure(item,label,delay,first) {
    const c = item.consequence;
    if (delay) {
        const cover = delay.covered ? 'temporary cover lasts through the handoff' :
            delay.partial ? 'another Harvester can maintain some production' : 'coverage through the handoff is unproven';
        return 'If ' + first + ' starts first, ' + item.id + ' would start ' + delay.lateBy + ' ticks late and ' + cover;
    }
    if (c.severity === 'unknown') return 'I cannot yet tell what delaying ' + item.id + ' would cost';
    const risk = {survival:'Hive survival',essential:'an essential service',
        disruption:'service continuity',opportunity:'a development opportunity'};
    let detail = recovery[c.recoverability];
    if (Number.isFinite(c.coverThrough)) detail = 'modeled cover lasts through +' + c.coverThrough + ' ticks';
    if (Number.isFinite(c.downgradeIn)) detail = 'downgrade in ' + c.downgradeIn + ' ticks';
    if (Number.isFinite(c.gap)) detail = c.gap + ' energy short';
    return 'Delaying ' + item.id + ' could affect ' + (risk[c.severity] || label(c.effect)) + ' (' + detail + ')';
}

function explain(group,items,label,number) {
    const j = group.judgment;
    const names = j.leading.join(', ');
    const peers = group.judgmentPeers || group.objectives;
    const lines = [];
    let why, revisit;
    if (j.status === 'compatible') {
        const starts = group.timing.starts;
        why = starts ? 'A queue of ' + starts.map(s => s.bee + ' at +' + s.startIn).join(' then ') +
            ' meets the modeled Spawn deadlines' : 'Both tested orders meet the modeled Spawn deadlines';
        lines.push('No scheduling sacrifice is required in this model. Funding remains a separate question.');
        revisit = 'the queue, travel estimates or deadlines change';
    } else if (j.status === 'refer') {
        why = 'Only the Empress can resolve the competing obligations of ' + names;
        lines.push('The duties remain binding. No pledge has been released or message sent.');
        revisit = 'the Empress revises the obligations or a way to satisfy all of them emerges';
    } else if (j.status === 'retain') {
        why = 'I would keep the energy in reserve';
        for (const id of peers) {
            const p = items.get(id).preservation;
            lines.push('Postponing ' + id + ' keeps ' + p.energyKept + ' energy available · ' +
                (saving[p.reason] || label(p.reason)) + '.');
        }
        revisit = 'the treasury outlook, Storage pressure or demonstrated return changes';
    } else if (j.status === 'unresolved') {
        [why,revisit] = gaps[j.reason] || ['The timing evidence is incomplete (' + label(j.reason) + ')',
            'a current schedule with travel and start windows is available'];
        lines.push('I cannot yet favor one objective.');
    } else if (j.status === 'tied') {
        why = names + ' remain tied after comparing duties, losses and benefits';
        revisit = 'coverage, deadlines or measured benefits distinguish the leaders';
    } else if (j.basis === 'authority') {
        [why,revisit] = authority[j.reason];
        why += '. I favor ' + names;
    } else if (j.basis === 'consequence') {
        why = 'Among equal duties, delaying ' + names + (j.reason === 'harderToRecover' ?
            ' would make recovery harder' : ' would cause the more serious loss');
        revisit = 'a backup becomes available or the expected loss changes';
    } else {
        const production = j.reason === 'higherObservedThroughput';
        why = 'With equal duties and comparable losses, I favor ' + names + (production ?
            ' for leading both throughput windows' : ' to preserve delivery capacity through the departure');
        revisit = production ? 'the two windows cease to agree or coverage changes' :
            'the remaining carriers can absorb the departure';
    }
    if (group.judgmentPeers) lines.push('Final comparison · ' + peers.join(', '));
    if (['higherObservedThroughput','productionTrendsDisagree','equalObservedThroughput'].includes(j.reason)) {
        lines.push('Recent / longer-term energy per tick · ' + peers.map(id => {
            const b = items.get(id).benefit;
            return id + ' ' + number(b.recentThroughput) + ' / ' + number(b.longThroughput);
        }).join(' · '));
    }
    if (j.status === 'preferred') {
        const lead = items.get(j.leading[0]);
        if (j.readiness !== 'ready') lines.push('Response ' + label(j.readiness) + ' · ' +
            (lead.readiness === lead.feasibility.status ? label(lead.feasibility.reason) : 'check prerequisites') + '.');
        // Only a tested pair has a single specific alternative to describe.
        const pair = group.objectives.length === 2 && group.timing.plans &&
            group.timing.plans.find(plan => plan.starts[0] && plan.starts[0].bee === lead.bee);
        for (const id of group.objectives) {
            if (id === lead.id) continue;
            const delay = pair && pair.delays.find(d => d.id === id);
            lines.push('Tradeoff · ' + exposure(items.get(id),label,delay,lead.bee) + '.');
        }
    }
    if (group.confidence.coverage === 'partial') lines.push('This finding covers only the identified conflict.');
    return ['Queen’s reasoning · ' + why + '.',...lines,'Reconsider when ' + revisit + '.'];
}

module.exports = {explain};
