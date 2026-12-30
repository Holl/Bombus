// The court publishes existing judgments. Only alert transitions survive a reset.
const safeguards = require('empress.safeguards');
const {ranked,compare} = require('queen.priorities');
const {describe,describeHarvester} = require('queen.decisions');
const {explain} = require('queen.explanations');
const {guard} = require('tools.debug');
const label = value => value ? String(value).replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase() : 'unknown';
const number = value => Number.isFinite(value) ? Math.round(value * 100) / 100 : '?';
const current = report => report && report.tick === Game.time ? report : null;
const census = () => current(global.bombus.census);

function record(home) {
    const registry = Memory.bombusGovernance;
    return registry && registry.version === 1 && registry.queens && registry.queens[home];
}

function workOrders(home) {
    const board = census()?.queens[home]?.workOrders;
    if (!board) return 'No current Royal Work Orders for ' + home + '.';
    const lines = ['Royal Work Orders · ' + home + ' · Tick ' + board.tick];
    for (const job of [...board.deliveries,...board.structures]) {
        const crew = job.claims.map(c=>c.name).join(', ');
        const detail = job.kind === 'deliver' ? ' · ' + job.remaining + ' energy unclaimed' :
            job.kind === 'repair' ? ' · goal ' + job.targetHits + ' hits' : '';
        lines.push(job.priority + ' · ' + job.kind + ' ' + job.type + ' ' + job.id +
            ' · ' + label(job.reason) + detail + ' · ' + job.claims.length + '/' + job.slots +
            (crew ? ' ' + crew : ''));
    }
    return lines.join('\n');
}

function journal(r, count) {
    if (!r || !Array.isArray(r.decisions) || !r.decisions.length) return 'No decisions recorded.';
    return r.decisions.slice(-count).reverse().map(d =>
        'Tick ' + d.tick + ' · ' + d.kind + ' · ' + describe(d)).join('\n');
}

function decisions(home, count = 5) {
    return journal(record(home), Number.isInteger(count) && count > 0 ? count : 5);
}

function objective(p) {
    const target = p.subject.source || p.subject.asset || p.subject.bee;
    return label(p.objective) + ' in ' + p.subject.room + (target ? ' (' + target + ')' : '');
}

function consequences(p) {
    const c = p.consequence;
    const details = [label(c.effect),label(c.basis)];
    if (Number.isFinite(c.gap)) details.push(number(c.gap) + ' energy short');
    if (Number.isFinite(c.netDrain)) details.push('net loss ' + number(c.netDrain) + ' energy/tick');
    if (c.projectedGap) details.push(number(c.projectedGap) + ' below target at +' + c.sampleIn + ' ticks');
    if (Number.isFinite(c.unfundedIn)) details.push('funding gap in ' + c.unfundedIn + ' ticks');
    if (c.affects) details.push('affects ' + c.bee + ' replacement in ' + c.replacementIn + ' ticks');
    return '  If delayed · ' + details.join(' · ');
}

const precedenceReasons = {
    preserveHive:'Preserve the Hive first',
    imperialObligation:'Imperial obligations precede local duties and requests',
    negotiableRequest:'Imperial request takes preference and remains negotiable',
    higherLocalResponsibility:'Higher local responsibility',
    equalResponsibility:'Equal responsibility · Compare timing and consequences next',
    conflictingImperialObligations:'Refer conflicting obligations to the Empress',
    unverifiedAuthority:'Authority unverified · No preference established'
};

function lossLine(c) {
    const facts = [];
    for (const [key,description] of [['remainingLife','life left'],['leadTime','minimum replacement time'],
        ['lateBy','scheduled delay'],['coverThrough','cover through'],['productionThrough','other miner life'],['earliestHarvestIn','earliest harvest'],
        ['downgradeIn','downgrade in'],['eventIn','event in'],['lossIn','loss in'],['unfundedIn','unfunded in']]) {
        if (Number.isFinite(c[key])) facts.push(description + ' ' + c[key] + ' ticks');
    }
    if (Number.isFinite(c.replacementEnergy)) facts.push('replacement ' + c.replacementEnergy + ' energy');
    if (Number.isFinite(c.gap)) facts.push('gap ' + c.gap + ' energy');
    if (c.asset) facts.push('asset ' + c.asset);
    if (c.affected) facts.push('affects ' + c.affected);
    return '  If delayed · ' + label(c.effect) + ' · Impact ' + label(c.severity) +
        ' · Recovery ' + label(c.recoverability) + ' · ' + label(c.reason) +
        (facts.length ? ' · ' + facts.join(' · ') : '');
}

function benefitLine(b) {
    const facts = ['  Strategic benefit · ' + label(b.reason)];
    if (b.kind === 'capacity') {
        for (const key in b.capacity) facts.push('+' + b.capacity[key] + ' ' + label(key));
        if (Number.isFinite(b.breakEvenPerTick)) facts.push('Break-even ' + number(b.breakEvenPerTick) +
            ' energy/tick over ' + b.horizon + ' ticks including upkeep');
        if (b.deliveryGainUnproven) facts.push(label(b.pressure) + ' · Delivery gain unproven');
        facts.push('Payback unknown');
    }
    if (b.avoidedWithinForecast || Number.isFinite(b.delayTicks)) {
        facts.push(label(b.event) + ' · ' + b.asset + ' · With Tower support ' +
            (b.avoidedWithinForecast ? 'avoided within forecast' : 'delay ' + b.delayTicks + ' ticks'));
    }
    if (Number.isFinite(b.recentThroughput)) facts.push('Observed throughput ' +
        number(b.recentThroughput) + ' recent / ' + number(b.longThroughput) + ' longer term energy/tick');
    if (Number.isFinite(b.cycleReductionNeeded)) facts.push('Without replacement, save ' +
        number(b.cycleReductionNeeded) + ' ticks per trip to keep up');
    if (Number.isFinite(b.backingGap)) facts.push('Backing needed ' + number(b.backingGap) + ' energy');
    if (Number.isFinite(b.deficitPerTick)) facts.push('Deficit to close ' + number(b.deficitPerTick) + ' energy/tick');
    return facts.join(' · ');
}

function confidenceLine(evidence) {
    return '  Confidence · ' + Object.entries(evidence).map(([claim,basis]) =>
        label(claim) + ' ' + label(basis)).join(' · ');
}

function preservationLine(p) {
    const facts = ['Resource preservation · ' + label(p.status),label(p.reason)];
    if (p.storage) {
        facts.push('After bills and pledges ' + number(p.remaining), 'Preferred reserve ' + number(p.floor),
            'Local limit ' + number(p.limit), 'Storage ' + label(p.storage.status) +
            (Number.isFinite(p.storage.free) ? ' · ' + number(p.storage.free) + ' free' : ''));
        if (p.storage.ticks) facts.push('Could fill in ' + p.storage.ticks + ' ticks if home growth goes to Storage');
    }
    if (Number.isFinite(p.energyKept)) {
        facts.push('Keep ' + p.energyKept + ' energy', 'If spent · balance ' + number(p.remainingAfter) +
            ' · preferred reserve gap ' + number(p.floorGapAfter));
        if (Number.isFinite(p.offerKept)) facts.push('Imperial offer capacity preserved ' + p.offerKept);
    }
    return facts.join(' · ');
}

function competitionLines(review,lines) {
    if (!review.competition.length) {
        lines.push(review.assessmentComplete ? 'No competing demands identified.' :
            'No overlaps identified in the available evidence.');
        return;
    }
    const items = new Map(review.items.map(item => [item.id,item]));
    for (const group of review.competition) {
        lines.push(label(group.status) + ' · ' + label(group.resource) +
            (group.room ? ' in ' + group.room : '') + ' · ' + label(group.reason) +
            ' · ' + group.objectives.join(' + '));
        if (group.confidence) lines.push(confidenceLine(group.confidence));
        const timing = group.timing;
        if (timing) {
            lines.push('  Timing · ' + label(timing.status) + ' · ' + label(timing.reason));
            for (const plan of timing.plans || []) {
                lines.push('    ' + (plan.fits ? 'Fits' : 'Late') + ' · ' + plan.starts.map(s =>
                    s.bee + ' on ' + s.spawn + ' +' + s.startIn + ' (slack ' + s.slack + ')').join(' → '));
                for (const delay of plan.delays || []) lines.push('      ' + delay.id + ' · ' +
                    delay.lateBy + ' ticks late · ' + (delay.covered ? 'Temporary cover' : delay.partial ? 'Partial production' : 'Coverage unproven'));
            }
        }
        const loss = group.consequence;
        if (loss) lines.push('  Consequence · ' + label(loss.status) + ' · ' + label(loss.reason) +
            (loss.leading.length ? ' · ' + loss.leading.join(' + ') : ''));
        const benefit = group.benefit;
        if (benefit) lines.push('  Strategic comparison · ' + label(benefit.status) + ' · ' + label(benefit.reason) +
            (benefit.leading.length ? ' · ' + benefit.leading.join(' + ') : ''));
        const p = group.precedence;
        if (!p) continue;
        const j = group.judgment;
        if (p.status === 'refer' && j && j.status === 'compatible') {
            lines.push('  Precedence · Both imperial duties can fit the tested schedule');
        } else lines.push('  Precedence · ' + label(p.status) + ' · ' + precedenceReasons[p.reason]);
        for (const id of group.objectives) {
            const item = items.get(id);
            const role = item.authority;
            lines.push('    ' + id + ' · ' + label(role.category) + ' · ' + label(role.basis) +
                ' · ' + label(item.readiness));
            if (item.consequence) lines.push('    ' + lossLine(item.consequence));
            if (item.benefit) lines.push('    ' + benefitLine(item.benefit));
            if (item.preservation && item.preservation.status !== 'outsideScope') lines.push('    ' + preservationLine(item.preservation));
        }
        if (p.leading.length) lines.push('  Leading responsibility · ' + p.leading.join(' + '));
        if (j) lines.push('  Comparative judgment · ' + label(j.status) + ' · ' + label(j.basis) +
            ' · ' + label(j.reason) + (j.leading.length ? ' · ' + j.leading.join(' + ') : '') +
            (j.readiness ? ' · Response ' + label(j.readiness) : ''));
        if (j) for (const line of explain(group,items,label,number)) lines.push('  ' + line);
    }
}

function competition(home) {
    const c = census();
    const q = c && c.queens[home];
    const review = q && current(q.deliberation);
    if (!review || review.queen !== home) return 'No current deliberation for ' + home + '.';
    const lines = ['Competing priorities · Queen of ' + home + ' · Tick ' + review.tick +
        (review.assessmentComplete ? '' : ' · Partial assessment'),
        'Only confirmed conflicts establish interference. Pressure needs further review.'];
    competitionLines(review,lines);
    return lines.join('\n');
}

function combinedLines(use,lines) {
    lines.push('Combined resource use · ' + label(use.status) + ' · All proposed responses');
    const p = use.projects, r = use.replacements;
    if (p) lines.push('  New projects · ' + number(p.extra) + ' energy · Local headroom after spending ' +
        number(p.limitAfter) + ' · Balance ' + number(p.balanceAfter) + ' · Preferred reserve gap ' + number(p.preferredGap));
    if (r) lines.push('  Replacements · ' + r.count + ' Bees · ' + number(r.spawnTicks) +
        ' Spawn ticks · ' + number(r.replacementCost) + ' energy · Due now ' + number(r.dueNow) +
        ' · Ready ' + number(r.ready) + ' · Immediate gap ' + number(r.refill) +
        ' · Total refill needed ' + number(r.replenishment));
    for (const c of use.checks) {
        lines.push('  ' + label(c.resource) + (c.room ? ' in ' + c.room : '') +
            (c.counselor ? ' · ' + label(c.counselor) : '') + ' · ' + label(c.status) + ' · ' + label(c.reason) +
            (Number.isFinite(c.gap) ? ' · Gap ' + c.gap + ' energy' : '') +
            (Number.isFinite(c.belowTargetAt) ? ' · Below target at +' + c.belowTargetAt : '') +
            (c.objectives.length ? ' · ' + c.objectives.join(' + ') : ''));
    }
}

function alternativeLines(review,lines) {
    if (!review.alternatives || !review.alternatives.length) return;
    lines.push('Alternative responses · Each compared separately against the full set');
    for (const a of review.alternatives) {
        lines.push('  ' + label(a.kind) + ' · ' + label(a.status) + ' · ' + a.objectives.join(' + ') +
            ' · ' + label(a.reason) + ' · Tradeoff · ' + label(a.tradeoff));
        if (a.kind === 'postponeDevelopment') lines.push('    Keep ' + a.energyKept +
            ' energy · Local headroom ' + number(a.limitAfter) + ' · Preferred reserve gap ' + number(a.preferredGap));
        if (a.kind === 'skipReplacement') lines.push('    Avoid ' + a.avoidedCost + ' energy and ' +
            a.spawnTicks + ' Spawn ticks · Immediate refill still needed ' + number(a.refillAfter));
        if (a.from) lines.push('    Borrow one of the ' + a.from + ' · ' + a.remainingCrew + ' left on duty');
        if (a.lateBy) lines.push('    Replacement starts ' + a.lateBy + ' ticks late');
        if (a.plan !== undefined) {
            const plan = review.competition[a.group].timing.plans[a.plan];
            lines.push('    ' + plan.starts.map(s => s.bee + ' at +' + s.startIn).join(' → ') +
                ' · First body energy gap now ' + number(a.firstGap));
            for (const d of plan.delays || []) lines.push('    ' + d.id + ' · ' + d.lateBy +
                ' ticks late · ' + (d.covered ? 'Temporary cover' : 'Partial production'));
        }
        if (a.recheck) lines.push('    Next check · ' + label(a.recheck));
        for (const [title,indices] of [['Changes',a.changed],['Still open',a.remaining]]) {
            if (indices.length) lines.push('    ' + title + ' · ' +
                [...new Set(indices.map(i => label(review.combined.checks[i].reason)))].join(', '));
        }
    }
}

function deliberation(home) {
    const c = census();
    const q = c && c.queens[home];
    const review = q && current(q.deliberation);
    if (!review || review.queen !== home) return 'No current deliberation for ' + home + '.';
    const lines = ['Deliberations of the Crown · Queen of ' + home + ' · Tick ' + review.tick +
        (review.assessmentComplete ? '' : ' · Partial assessment')];
    if (review.harvester) lines.push('Harvester decision · ' + describeHarvester(review.harvester));
    if (review.combined) combinedLines(review.combined,lines);
    alternativeLines(review,lines);
    if (review.preservation) lines.push(preservationLine(review.preservation));
    if (review.confidence) lines.push(confidenceLine(review.confidence));
    if (!review.items.length) lines.push(review.assessmentComplete ?
        'No new concerns for consideration.' : 'No concerns identified from available evidence.');
    for (const item of review.items) {
        const choice = item.recommendation;
        lines.push(item.id + ' · ' + item.urgency + (item.standing ? ' · Standing priority ' + item.standing : '') +
            (choice ? ' · ' + label(choice.judgment) + ' · ' + choice.reasons.map(label).join(', ') :
                ' · Awaiting judgment'));
        const f = item.feasibility;
        if (f) {
            const figures = Object.entries(f.details).filter(([key,value]) => Number.isFinite(value) && !['ttl','spawnTicks','travelMin'].includes(key))
                .map(([key,value]) => label(key) + ' ' + number(value));
            if (f.details.spawn) figures.unshift('Spawn ' + f.details.spawn);
            if (f.details.service) figures.unshift(label(f.details.service) + ' ' + f.details.subject);
            lines.push('  Feasibility · ' + label(f.status) + ' · ' + label(f.reason) +
                (figures.length ? ' · ' + figures.join(' · ') : ''));
        }
        if (item.consequence) lines.push(lossLine(item.consequence));
        if (item.benefit) lines.push(benefitLine(item.benefit));
        if (item.preservation && item.preservation.status !== 'outsideScope') lines.push('  ' + preservationLine(item.preservation));
        if (item.confidence) lines.push(confidenceLine(item.confidence));
        if (Number.isSafeInteger(item.deadline)) lines.push('  Objective due tick ' + item.deadline);
        if (item.timing && Number.isFinite(item.timing.slack)) {
            lines.push('  Scheduled start · ' + label(item.timing.status) + ' · Slack ' + item.timing.slack + ' ticks');
        } else if (item.timing && Number.isFinite(item.timing.dueIn)) {
            lines.push('  Event in ' + item.timing.dueIn + ' ticks · Safe delay unknown');
        }
        if (item.requires.length) lines.push('  With prerequisites · ' + label(item.readiness) +
            ' · Requires ' + item.requires.map(i => 'D' + (i+1)).join(', '));
        if (item.relatedConditions.length) lines.push('  Related funding · ' +
            item.relatedConditions.map(i => 'D' + (i+1)).join(', '));
        for (const benefit of item.supports) {
            lines.push('  Could also help ' + benefit.id + ' · ' + label(benefit.reason));
        }
        for (const source of item.supportedBy) {
            lines.push('  Possible support from ' + source.id + ' · ' + label(source.readiness));
        }
        if (choice && choice.conditions.length) lines.push('  Requires ' + choice.conditions.map(label).join(', '));
        if (item.questions.length) lines.push('  Open questions ' + item.questions.map(i => i+1).join(', '));
    }
    if (review.competition.length) {
        lines.push('Competing priorities · ' + review.competition.filter(g => g.status === 'confirmed').length +
            ' confirmed · bombus.competition("' + home + '")');
    }
    review.dependencies.forEach((d,i) => lines.push('D' + (i+1) + ' · ' + label(d.requires) +
        ' · ' + label(d.status) + ' · ' + d.objective +
        (Number.isFinite(d.gap) ? ' · Reserve gap ' + number(d.gap) + ' energy' : ' · Gap unknown') +
        (Number.isSafeInteger(d.deadline) ? ' · Funding due tick ' + d.deadline : ' · Deadline unknown')));
    review.questions.forEach((question,i) => lines.push((i+1) + '. ' + label(question.counselor) +
        ' · ' + label(question.question) + ' · ' + label(question.reason)));
    return lines.join('\n');
}

function protectionPreview(home,option) {
    const c = census();
    const q = c && c.queens[home];
    const report = q && current(q.protections);
    if (!report || report.queen !== home) return 'No current protection review for ' + home + '.';
    return safeguards.preview(report,option);
}

function protections(home,focus) {
    const c = census();
    const q = c && c.queens[home];
    const report = q && current(q.protections);
    const index = current(Memory.census);
    const spawnless = index && index.empireObject && index.empireObject.spawnlessRooms;
    if (!q && spawnless && spawnless.includes(home)) {
        return 'Safeguards of the Crown · ' + home + ' · Tick ' + index.tick +
            '\nController owned · No Spawn · Independent spawning unavailable. Local rebuilding capacity unknown.';
    }
    if (!report || report.queen !== home) return 'No current protection review for ' + home + '.';
    const lines = ['Safeguards of the Crown · Queen of ' + home + ' · Tick ' + report.tick,
        'Advisory · A Hive sacrifice requires an explicit order from the Empress.',
        'Survival first · Imperial duties precede local operations · Bee losses matter through lost capabilities.'];
    if (focus !== undefined && focus !== 'summary' &&
        (typeof focus !== 'string' || !Object.prototype.hasOwnProperty.call(report.findings,focus))) {
        return 'Choose summary or one safeguard · ' + Object.keys(report.findings).join(', ');
    }
    if (!focus || focus === 'summary') lines.push(safeguards.summary(report));
    for (const cause of report.emergencies || []) {
        lines.push('Emergency review · ' + label(cause.reason) + ' · Preserve ' + label(cause.capability) +
            (cause.dueIn === null ? '' : ' · Deadline in ' + cause.dueIn + ' ticks') +
            ' · No exception granted automatically');
    }
    if (focus === 'summary') return lines.join('\n');
    for (const key in report.findings) {
        if (focus && focus !== key) continue;
        const f = report.findings[key];
        lines.push(label(key) + ' · ' + f.strength + ' · ' + label(f.status));
        lines.push('  ' + safeguards.rules[key]);
        if (f.status === 'unknown') lines.push('  Current evidence is insufficient to confirm this safeguard.');
        const d = f.details;
        if (d && key === 'sovereignty') {
            lines.push('  RCL ' + number(d.level) + ' · Downgrade in ' + number(d.downgradeIn) +
                ' ticks · Capable Bees ' + number(d.capable) + ' · Operational Spawns ' + number(d.activeSpawns));
            if (d.upgradeBlocked > 0) lines.push('  Upgrading blocked for ' + d.upgradeBlocked + ' ticks');
            if (Number.isFinite(d.spawnLossIn)) lines.push('  Unassisted Spawn loss in ' + d.spawnLossIn + ' ticks');
        }
        if (d && key === 'solvency') {
            lines.push('  Eligible energy ' + number(d.eligible) + ' · Realm bills ' + number(d.realmBills) +
                ' · Recovery ' + number(d.recovery) + ' · Pledged ' + number(d.committed) +
                ' · Margin ' + number(d.margin));
            lines.push('  Local spending ceiling ' + number(d.localLimit) + ' · Net per tick ' + number(d.net));
            if (d.firstGapIn !== null) lines.push('  Unfunded costs in ' + d.firstGapIn + ' ticks');
            if (d.firstReserveGapIn !== null) lines.push('  Replacement draws on recovery in ' + d.firstReserveGapIn + ' ticks');
        }
        if (d && key === 'imperialFidelity') {
            lines.push('  Outstanding ' + number(d.committed) + ' · Allocated ' + number(d.allocated) +
                ' · Unallocated ' + number(d.unallocated) + ' · Backing gap ' + number(d.backingGap) +
                ' · New offer ceiling ' + number(d.offer));
            if (d.expired.length) lines.push('  Expired pledges still held · ' + d.expired.length);
        }
        if (d && key === 'discretionaryReserve') {
            lines.push('  After bills and pledges ' + number(d.remaining) + ' · Contribution floor ' +
                number(d.floor) + ' · Gap ' + number(d.gap));
        }
        if (d && key === 'security') {
            for (const name in d.rooms) {
                const room = d.rooms[name];
                lines.push('  ' + name + ' · Threat ' + label(room.threat) +
                    ' · Ready Towers ' + number(room.ready) + '/' + number(room.built) +
                    ' · Full volleys ' + number(room.fullVolleyTicks));
                if (room.protectResponse) lines.push('    Preserve defensive response');
                if (room.safeModeTicks > 0) lines.push('    Safe mode · ' + room.safeModeTicks + ' ticks left');
                if (room.restoreEnergy) lines.push('    Empty Towers need ' + room.restoreEnergy + ' energy for one action each');
                if (room.refill) lines.push('    Sustaining ' + room.horizon + ' volleys requires ' + room.refill +
                    ' more energy · First refill in ' + room.firstRefillIn + ' ticks · Stock gap ' + number(room.refillGap));
                if (room.first) {
                    const event = room.first;
                    const supported = !event.supportModeled ? 'unknown' :
                        event.supportedIn === null ? 'avoided within forecast' : '+' + event.supportedIn + ' ticks';
                    lines.push('    ' + label(event.event) + ' · ' + event.id + ' · Unassisted +' +
                        event.inTicks + ' ticks · With support ' + supported);
                }
                if (room.spending) lines.push('    Tower attack energy ' + room.spending.attackEnergy +
                    ' · Observations ' + room.spending.first + '–' + room.spending.last);
                if (room.reviewFire) lines.push('    Review Tower fire for possible draining');
                for (const contact of room.drains || []) {
                    lines.push('    ' + contact.id + ' · ' + contact.returns + ' returns · ' + contact.energy +
                        ' energy fired · Confidence ' + contact.confidence + ' · Focus forecast ' + label(contact.outcome) +
                        (contact.retainedLoss === null ? '' : ' · HP lost across last visit ' + contact.retainedLoss));
                }
            }
        }
        if (d && key === 'continuity') {
            lines.push('  Delivering routes ' + d.routes + ' · Controller coverage ' + d.controllerBees +
                ' · Urgent repairs ' + d.urgentRepairs + ' · Repairers ' + d.repairers);
            if (d.coveredReplacement) lines.push('  Temporary cover for ' + d.coveredReplacement);
            if (Number.isFinite(d.baselineGapIn)) lines.push('  Existing funding gap in ' + d.baselineGapIn + ' ticks');
            if (d.interruptions.length) {
                lines.push('  Interruptions tested separately over ' + d.horizon + ' ticks');
                for (const test of d.interruptions) {
                    lines.push('  ' + label(test.service) + ' ' + test.subject + ' · ' + test.status +
                        ' · ' + label(test.reason) + (test.limit === null ? '' : ' · +' + test.limit + ' ticks'));
                }
            } else lines.push('  Interruption forecast unavailable');
        }
        if (d && key === 'recovery') {
            lines.push('  Delivering routes ' + number(d.delivering) + ' · Active Starters ' + number(d.starters) +
                ' · Reserve gap ' + number(d.reserveGap),
                '  Restart ' + label(d.restart) + ' · Ready energy ' + number(d.ready) + '/' + d.starterCost +
                ' · Spawn free in ' + number(d.freeIn) + ' ticks' +
                (d.starterIn === null ? ' · Starter timing unconfirmed' : ' · Starter in ' + d.starterIn + ' ticks'));
            if (d.harvestIn > 0) lines.push('  Next local source regeneration in ' + d.harvestIn + ' ticks');
        }
        for (const e of f.evidence) {
            const reasons = [...new Set([e.reason,...(e.reasons || [])])];
            const objectives = e.objectives || (e.objective ? [e.objective] : []);
            lines.push('  ' + label(e.source) + ' · ' + reasons.map(label).join(', ') +
                (objectives.length ? ' · Objectives ' + objectives.join(', ') : '') +
                (Number.isFinite(e.deadline) ? ' · Due tick ' + e.deadline : ''));
        }
    }
    return lines.join('\n');
}

function contention(home) {
    const c = census();
    const q = c && c.queens[home];
    const review = q && current(q.priorityCandidates);
    if (!review || review.queen !== home) return 'No current review available for ' + home + '.';
    if (!review.relationships.questions.length) return 'No overlapping demands identified for ' + home + '.';
    const report = current(q.contention);
    if (!report || report.queen !== home) return 'Resource review pending for ' + home + '.';
    const titles = new Map(review.items.map(p => [p.id,objective(p)]));
    const lines = ['Resources of the Crown · Queen of ' + home + ' · Tick ' + report.tick +
        (review.complete ? '' : ' · Partial assessment')];
    for (const a of report.answers) {
        lines.push(a.counselor + ' · ' + a.resource + ' (' + a.room + ') · ' + label(a.status) + ' · ' + label(a.reason),
            '  ' + a.objectives.map(id => titles.get(id)).join(' + '));
        if (Number.isFinite(a.after)) lines.push('  Margin ' + a.margin + ' · New work ' + a.extra +
            ' · Remaining ' + a.after + ' · Stock after obligations ' + a.balance);
        if (a.refill > 0) lines.push('  Spawn needs ' + a.refill + ' more energy now.');
        if (a.backingGap > 0) lines.push('  Pledges short by ' + a.backingGap + ' energy.');
        if (Number.isFinite(a.unfundedIn)) lines.push('  Unfunded in ' + a.unfundedIn + ' ticks.');
        if (Number.isFinite(a.belowTargetIn)) lines.push('  Below reserve in ' + a.belowTargetIn + ' ticks.');
        if (a.belowTargetAt) lines.push('  Below reserve at +' + a.belowTargetAt + ' ticks.');
        if (a.unpriced && a.unpriced.length) lines.push('  Unspecified · ' + a.unpriced.map(id => titles.get(id)).join(', '));
        if (a.missing && a.missing.length) lines.push('  Missing · ' + a.missing.join(', '));
        for (const job of a.starts || []) lines.push('  ' + job.bee + ' · ' +
            (job.blocked ? label(job.blocked) : job.spawn + ' · Start +' + job.startIn + ' · Latest +' +
                job.latestStart + (job.spawnOnly ? ' · Travel unknown' : '')));
        for (const asset of a.shared || []) lines.push('  ' + asset.type + ' ' + asset.id + ' · ' + asset.priority);
        if (Number.isFinite(a.ready)) lines.push('  Ready Towers ' + a.ready + ' · Full volleys ' + number(a.fullVolleyTicks));
        if (a.first) lines.push('  ' + a.first.id + ' · ' + label(a.first.event) + ' ' + a.first.without +
            ' ticks without support · With support ' + (a.first.supported === null ?
                'no event within ' + a.horizon + ' ticks' : a.first.supported + ' ticks'));
    }
    return lines.join('\n');
}

function relationships(home) {
    const c = census();
    const review = c && c.queens[home] && current(c.queens[home].priorityCandidates);
    if (!review || review.queen !== home || !review.relationships) return 'No current review available for ' + home + '.';
    const links = review.relationships;
    const titles = new Map(review.items.map(p => [p.id,objective(p)]));
    const names = ids => ids.map(id => titles.get(id)).join(' + ');
    const lines = ['Matters of the Crown · Queen of ' + home + ' · Tick ' + c.tick +
        (review.complete ? '' : ' · Partial assessment')];
    for (const d of links.dependencies) {
        lines.push('Requires · ' + titles.get(d.objective) + ' · protect replacement funding' +
            (d.gap === null ? '' : ' · ' + number(d.gap) + ' energy below reserve target') +
            (d.deadline === null ? '' : ' by tick ' + d.deadline));
        if (d.related.length) lines.push('  Related · ' + names(d.related));
    }
    for (const pair of links.complements) lines.push('Complementary · ' + names(pair.objectives) + ' · ' + label(pair.reason));
    for (const pair of links.incompatible) lines.push('Incompatible · ' + names(pair.objectives) + ' · ' + label(pair.reason));
    for (const id of links.independent) lines.push('Independent · ' + titles.get(id));
    for (const group of links.overlaps) {
        lines.push('Possible overlap · ' + group.resource + ' (' + group.room + ') · ' + names(group.objectives));
    }
    if (links.questions.length) lines.push('Questions for the court · bombus.contention("' + home + '")');
    for (const q of links.questions) lines.push('  ' + q.counselor + ' (' + q.room + ') · ' + label(q.question) + '?');
    if (lines.length === 1) lines.push('No relationships identified from available evidence.');
    return lines.join('\n');
}

function priorities(home) {
    const r = record(home);
    if (!r || !Array.isArray(r.priorities)) return 'No Queen record for ' + home + '.';
    const lines = ['Matters of the Crown · Queen of ' + home + ' · Reign ' + r.reign + ' · ' + r.status];
    const entries = ranked(r);
    const c = global.bombus && global.Game && census();
    const candidates = c && c.queens[home] && current(c.queens[home].priorityCandidates);
    if (!entries.length && !c) lines.push('No priorities assessed yet.');
    for (const p of entries) {
        lines.push(p.status + ' · ' + p.category + ' · ' + p.urgency + ' · ' + objective(p),
            '  ' + p.reasons.map(label).join(', ') + ' · Resources ' + p.resources.join(', '),
            '  Established ' + p.established + ' · Reviewed ' + p.lastReviewed +
            (p.deadline === null ? '' : ' · Due tick ' + p.deadline));
    }
    if (candidates) {
        lines.push('Under consideration · Tick ' + candidates.tick + (candidates.complete ? '' : ' · Partial assessment'));
        if (!candidates.items.length) lines.push('No new concerns identified from available evidence.');
        for (const p of candidates.items.slice().sort(compare)) {
            lines.push(p.category + ' · ' + p.urgency + ' · ' + objective(p) +
                (p.deadline === null ? '' : ' · Due tick ' + p.deadline),
                '  ' + p.reasons.map(label).join(', ') + ' · Resources ' + p.resources.join(', '));
            if (p.consequence) lines.push(consequences(p));
        }
        const links = candidates.relationships;
        if (links && candidates.items.length) {
            lines.push('Dependencies ' + links.dependencies.length + ' · Complementary pairs ' +
                links.complements.length + ' · Possible overlaps ' + links.overlaps.length +
                ' · Incompatible pairs ' + links.incompatible.length + ' · bombus.relationships("' + home + '")');
        }
    } else if (c) lines.push('No current review available.');
    return lines.join('\n');
}

function projects(home) {
    const r = record(home);
    const list = r && r.projects;
    if (!list || !Object.keys(list).length) return 'No projects recorded for ' + home + '.';
    return Object.keys(list).map(id => id + ' · ' + JSON.stringify(list[id])).join('\n');
}

function headline(q) {
    const s = q.season;
    const season = s && s.current ? s.current[0].toUpperCase() + s.current.slice(1) +
        ' for ' + (Game.time - s.since) + ' ticks' : 'Season pending';
    const a = current(q.assessment);
    const threat = current(q.threatSeverity);
    const focus = s && s.objective ? ' · ' + s.objective : '';
    return 'Queen of ' + q.name + ' · ' + season + focus + ' · RCL ' + number(q.realm.home.level) +
        ' · ' + Object.keys(q.colony).length + ' Bees · Realm ' + label(a && a.status) +
        (a && !a.complete ? ' (partial)' : '') + ' · Security ' + label(threat && threat.status);
}

function queen(home, brief = false) {
    const c = census();
    const q = c && c.queens[home];
    if (!q) return 'No current Hive Census for ' + home + '.';
    const lines = ['Dispatch from the Hive · Tick ' + c.tick, headline(q)];
    const local = current(q.independence);
    if (local && local.supply && local.supply.economy) lines.push('Energy distribution · ' + label(local.supply.economy));
    if (brief) return lines.join('\n');
    const plan = current(q.allocation);
    if (plan) lines.push('Energy allocation · Royal ' + number(plan.royal) + ' · Imperial ' +
        number(plan.imperial) + ' · Extra upgrades ' + number(plan.rate) + ' energy/tick · ' +
        label(plan.reason) + (plan.rate ? ' · ' + number(plan.share*100) + '% of surplus' : ''));
    const r = record(home);
    const a = current(q.assessment);
    const income = current(q.economicHealth);
    const reserve = current(q.reserve);
    const capacity = current(q.imperialCapacity);
    const status = key => label((current(q[key]) || {}).status);
    lines.push('Colony ' + status('independence') + ' · Resilience ' + status('resilience') +
        ' · Economy ' + status('economicHealth') + ' · Net ' +
        number(income && income.income && income.income.net) + ' energy/tick',
        'Hive storage ' + number(q.realm.home.storedEnergy) + ' · Eligible ' + number(reserve && reserve.eligible) +
        ' · Reserve target ' + number(reserve && reserve.target) + ' · Pledged ' +
        number(capacity && capacity.committed) + ' · New offer ' +
        number(capacity && capacity.status !== 'unknown' ? capacity.offer : null));
    const protection = current(q.protections);
    if (protection && protection.queen === home) lines.push(safeguards.summary(protection));
    const order = r && Array.isArray(r.orders) && r.orders.find(o => o && o.kind === 'replaceHarvester');
    if (order) {
        const state = order.validatedAt === c.tick ? 'validated' :
            order.checkedAt === c.tick ? label(order.reason) : 'awaiting review';
        lines.push('Pending order · Replace ' + order.bee + ' at source ' + order.source +
            ' · ' + order.cost + ' energy · start by tick ' + order.startBy + ' · ' + state + (r.policies && r.policies.harvesterOrders === false ? ' (disabled)' : ''));
    }
    if (r && r.handoffs) for (const h of Object.values(r.handoffs)) {
        lines.push('Harvester handoff · ' + (h.bee ? h.bee + ' → ' : 'source coverage · ') + h.name + ' · source ' + h.source + ' · ' + label(h.status));
    }
    if (r && r.lastHandoff) {
        const h = r.lastHandoff;
        lines.push('Last handoff · ' + h.path + ' · ' + h.name + ' · source ' + h.source + ' · ' + label(h.status) +
            ' · tick ' + (h.harvestedAt || h.updatedAt));
    }
    if (r && r.dispatch && r.dispatch.mission) lines.push('Imperial order · ' + r.dispatch.mission);
    if (r && r.priorities.length) {
        const active = ranked(r).filter(p => p.status === 'active');
        if (active.length) lines.push('Priorities · ' + active.slice(0,3).map(objective).join(', '));
    }
    if (r && Object.keys(r.projects).length) lines.push('Projects · ' + Object.keys(r.projects).join(', '));
    if (a && a.building && a.building.length) lines.push('Building in ' + a.building.join(', '));
    if (a && a.opportunity) lines.push('For consideration · ' + label(a.opportunity.type) + ' in ' +
        a.opportunity.room + ' · ' + number(a.opportunity.energy) + ' energy');
    const concerns = a && a.concerns.map(item => label(item.reason));
    lines.push('Outlook · ' + (concerns && concerns.length ? concerns.join(', ') :
        a && a.complete ? 'The Hive is steady.' : 'Awaiting fuller reports from the court.'),
        'Royal journal', journal(r, 3));
    return lines.join('\n');
}

function report() {
    const c = census();
    if (!c) return 'Awaiting the Imperial Census.';
    const lines = ['The Imperial Court · Tick ' + c.tick];
    for (const name in c.queens) lines.push(headline(c.queens[name]));
    const capacity = current(c.imperialCapacity);
    if (capacity) {
        lines.push('Energy pledged ' + capacity.totals.committed + ' · Confirmed new offers ' + capacity.totals.offer);
        if (capacity.missing.length) lines.push('Capacity unknown · ' + capacity.missing.join(', '));
        if (capacity.review.length) lines.push('For imperial review · ' + capacity.review.join(', '));
    } else lines.push('Imperial capacity pending.');
    return lines.join('\n');
}

// Stable room slots spread the cost across ticks, including after a global reset.
function due(interval, fallback, home = '') {
    const period = Number.isSafeInteger(interval) && interval >= 0 ? interval : fallback;
    if (!period) return false;
    let slot = 0;
    for (let i = 0; i < home.length; i++) slot = (slot * 31 + home.charCodeAt(i)) % period;
    return Game.time % period === slot;
}

function events(r, legacy, q, enabled) {
    const first = !r.dispatch;
    const state = r.dispatch || (r.dispatch = {});
    const messages = [];
    const threat = current(q.threatSeverity);
    // A long incident can outlive its first journal entry.
    if (state.alert && threat && threat.complete && threat.status === 'clear') {
        if (enabled) messages.push('All clear. Security has checked the entire Realm.');
        delete state.alert;
    }
    for (let i = r.decisions.length - 1; i >= 0; i--) {
        const d = r.decisions[i];
        if (d.tick !== Game.time) break;
        if (enabled && d.category === 'retirement') messages.push(describe(d));
        if (d.category === 'season' && (d.evidence.previous || d.decision === 'winter')) {
            if (enabled) messages.push(describe(d));
        }
        if (d.category === 'security' && d.decision !== 'clear') {
            const urgent = d.decision === 'serious' || d.decision === 'critical';
            if (enabled && state.alert !== d.decision && (urgent || state.alert)) messages.push(describe(d));
            if (urgent || (state.alert && d.decision === 'watch')) state.alert = d.decision;
            else delete state.alert;
        }
    }
    const capacity = current(q.imperialCapacity);
    if (capacity && Number.isFinite(capacity.backingGap)) {
        const gap = capacity.backingGap;
        if (enabled && gap && !state.short) messages.push('Imperial pledges lack ' + gap + ' energy in backing.');
        if (enabled && !gap && state.short) messages.push('The imperial pledge shortfall has ended.');
        if (gap) state.short = true;
        else delete state.short;
    }
    const order = legacy.imperialOrder || {};
    const mission = order.type === 'capture' && order.target ? 'capture ' + order.target :
        order.type === 'expand' ? 'scout for expansion' : null;
    if (enabled && !first && mission && state.mission !== mission) messages.push('The Empress bids us ' + mission + '.');
    if (mission) state.mission = mission;
    else delete state.mission;
    if (typeof legacy.recovering === 'boolean') {
        if (enabled && state.recovering !== undefined && state.recovering !== legacy.recovering) {
            messages.push(legacy.recovering ? 'The Colony has entered emergency recovery.' :
                'The Colony has left emergency recovery.');
        }
        state.recovering = legacy.recovering;
    }
    if (messages.length && state.sent !== Game.time) {
        console.log('Royal dispatch · Queen of ' + r.home + ' · Tick ' + Game.time + '\n' + messages.join('\n'));
        state.sent = Game.time;
    }
}

function publish(records) {
    const config = Memory.bombusDispatches || {};
    for (const home in records) {
        guard(home + '/dispatch', () => {
            events(records[home], Memory.census.queenObject[home], census().queens[home], config.events !== false);
            if (due(config.queenInterval,500,home)) console.log(queen(home,config.verbosity === 'brief'));
        });
    }
    if (due(config.empireInterval,2500)) console.log(report());
}

module.exports = {publish,commands:{workOrders,queen,report,decisions,projects,priorities,relationships,contention,protections,protectionPreview,deliberation,competition}};
