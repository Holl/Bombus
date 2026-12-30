// Compare objectives within one demonstrated conflict. A preference describes
// what to protect, never permission to start a job or spend its budget.
const {compareLosses} = require('queen.consequences');
const benefit = require('queen.benefit');

function compare(group,items) {
    const {precedence,timing,confidence,objectives} = group;
    // Keep the actual comparison set when earlier criteria narrowed the field.
    // The full group's evidence can have a different leader.
    let compared = objectives;
    const result = (status,basis,reason,leading = []) => {
        if (compared.length < objectives.length) group.judgmentPeers = compared;
        const finding = {status,basis,reason,leading};
        if (status === 'preferred') finding.readiness = items.get(leading[0]).readiness;
        return finding;
    };

    // The queue can sometimes satisfy even two binding duties. This answers
    // the Spawn question alone. A separate energy question stays separate.
    if (timing.status === 'sequence' || timing.status === 'flexible') {
        return result('compatible','timing',timing.reason);
    }
    if (precedence.status === 'refer') return result('refer','authority',precedence.reason,precedence.leading);
    if (confidence.authority === 'unknown') return result('unresolved','authority',precedence.reason);

    const tier = precedence.leading;
    // Saving is a real alternative only if every competing response is
    // discretionary. Requiring affirmative evidence avoids treating an
    // unpriced option as free, or withholding a binding duty.
    if (objectives.every(id => items.get(id).preservation.status === 'retain')) {
        return result('retain','preservation','savingFavoredAcrossOptions');
    }
    if (precedence.status === 'preferred') return result('preferred','authority',precedence.reason,tier);

    // Never project temporary coverage past its tested duration, including
    // when the overall comparison contains several responsibility tiers.
    if (group.consequence.reason === 'delayExceedsCoverWindow') {
        return result('unresolved','consequence',group.consequence.reason);
    }
    compared = tier;
    const loss = tier.length === objectives.length ? group.consequence : compareLosses(tier,items);
    if (loss.status === 'unknown') return result('unresolved','consequence',loss.reason);
    if (loss.status === 'greaterLoss') return result('preferred','consequence',loss.reason,loss.leading);

    // Only comparable, equally exposed peers can compete on positive value.
    // Comparing a subset prevents a lower duty's throughput from deciding it.
    const peers = loss.leading;
    compared = peers;
    if (confidence.timing === 'unknown') return result('unresolved','timing',timing.reason);
    const value = peers.length === objectives.length ? group.benefit : benefit.compare({objectives:peers},items);
    if (value.status === 'unknown' || value.status === 'incomparable') {
        return result('unresolved','benefit',value.reason);
    }
    if (value.status === 'tied') return result('tied','benefit',value.reason,peers);
    if (value.leading.length > 1) return result('tied','benefit','multipleBenefitLeaders',value.leading);
    return result('preferred','benefit',value.reason,value.leading);
}

function assess(report,items) {
    for (const group of report.competition) {
        if (group.status === 'confirmed') group.judgment = compare(group,items);
    }
}

module.exports = {assess};
