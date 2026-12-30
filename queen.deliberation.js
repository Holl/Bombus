// One working review per Queen per tick. Candidate evidence stays in the
// Census. Recommendations never change standing priorities or reserve funds.
const feasibility = require('queen.feasibility');
const competition = require('queen.competition');
const precedence = require('queen.precedence');
const timing = require('queen.timing');
const consequences = require('queen.consequences');
const benefit = require('queen.benefit');
const preservation = require('queen.preservation');
const confidence = require('queen.confidence');
const judgment = require('queen.judgment');
const combined = require('queen.combined');
const harvester = require('queen.harvesterDecision');
const alternatives = require('queen.alternatives');
const judgments = Object.freeze(['pursue','conditional','defer','monitor']);

// A funding condition belongs to the replacement. The financial objectives
// reference the same gap, without becoming mandatory predecessors themselves.
function connect(report,items,links) {
    for (const dependency of links.dependencies || []) {
        const item = items.get(dependency.objective);
        if (!item) continue;
        const {requires,gap,deadline} = dependency;
        const known = requires === 'protectReplacementFunding' && Number.isFinite(gap) &&
            gap > 0 && Number.isSafeInteger(deadline) && deadline >= 0;
        const status = known ? 'unmet' : 'unknown';
        const index = report.dependencies.length;
        const condition = {objective:item.id,requires,status,gap,deadline,related:[]};
        report.dependencies.push(condition);
        item.requires.push(index);
        // Keep the original feasibility evidence, including a missed start.
        if (item.readiness === 'ready' || (item.readiness === 'needsPreparation' && !known)) {
            item.readiness = known ? 'needsPreparation' : 'unknown';
        }
        for (const id of dependency.related) {
            const other = items.get(id);
            if (!other || other === item) continue;
            condition.related.push(id);
            other.relatedConditions.push(index);
        }
    }

    // Group direct benefits by response. A possible benefit never satisfies
    // a prerequisite or inherits another objective's benefits transitively.
    for (const link of links.complements || []) {
        const [from,to] = link.objectives;
        const source = items.get(from);
        const target = items.get(to);
        if (!source || !target || source === target) continue;
        source.supports.push({id:to,reason:link.reason});
        target.supportedBy.push({id:from,readiness:source.readiness});
    }
}

function open(q,tick,record,messages = []) {
    const review = q.priorityCandidates;
    const safeguards = q.protections;
    const current = r => r && r.tick === tick && r.queen === q.name;
    if (!current(review) || !current(safeguards) || !record || record.home !== q.name ||
        record.status !== 'active' || record.lastSeen !== tick || !Number.isSafeInteger(record.reign) ||
        record.reign < 1 || record.reign !== safeguards.reign) return null;

    const report = {tick,queen:q.name,reign:record.reign,assessmentComplete:review.complete === true,
        items:[],questions:[],dependencies:[],competition:[],alternatives:[]};
    if (!review.items.length) {
        preservation.assess(q,report);
        confidence.assess(report,[]);
        combined.assess(q,report,[]);
        return decide(q,report);
    }
    const items = new Map();
    for (const candidate of review.items) {
        const {id,objective,category,urgency,deadline} = candidate;
        if (items.has(id)) throw new Error('Duplicate deliberation candidate');
        const item = {id,objective,category,urgency,deadline,standing:null,questions:[],
            feasibility:feasibility.assess(q,candidate,tick),recommendation:null};
        item.room = candidate.subject && candidate.subject.room;
        item.competition = [];
        if (candidate.subject && candidate.subject.bee) item.bee = candidate.subject.bee;
        item.readiness = item.feasibility.status;
        item.requires = [];
        item.relatedConditions = [];
        item.supports = [];
        item.supportedBy = [];
        items.set(id,item);
        report.items.push(item);
    }
    connect(report,items,review.relationships);
    for (const priority of record.priorities) {
        if (!priority || !['active','deferred'].includes(priority.status)) continue;
        const item = items.get(priority.id);
        if (item) item.standing = priority.status;
    }

    // Contention answers follow request order. Verify the full scope before
    // accepting an answer. Store an open question once even if many Bees share it.
    const answers = current(q.contention) && q.contention.answers;
    const verified = [];
    const requests = review.relationships.questions;
    for (let i = 0; i < requests.length; i++) {
        const request = requests[i];
        const answer = answers && answers[i];
        const matches = answer && answer.question === request.question &&
            answer.counselor === request.counselor && answer.room === request.room &&
            answer.resource === request.resource && Array.isArray(answer.objectives) &&
            answer.objectives.length === request.objectives.length &&
            request.objectives.every((id,j) => answer.objectives[j] === id);
        if (matches) verified[i] = answer;
        const unpriced = matches && Array.isArray(answer.unpriced) && answer.unpriced.length > 0;
        if (matches && !answer.partial && !unpriced &&
            ['covered','shortfall','atRisk','shared'].includes(answer.status)) continue;
        const index = report.questions.length;
        report.questions.push({request:i,counselor:request.counselor,question:request.question,
            room:request.room,resource:request.resource,reason:!matches ? 'awaitingAssessment' :
                answer.partial ? 'partialAnswer' : unpriced ? 'unpricedOptions' : answer.reason || 'missingEvidence'});
        for (const id of request.objectives) {
            const item = items.get(id);
            if (item) item.questions.push(index);
        }
    }
    report.competition = competition.identify(review,items,verified);
    precedence.assess(report,items,safeguards,messages);
    timing.assess(q,report,items);
    consequences.assess(q,report,items);
    benefit.assess(q,report,items);
    preservation.assess(q,report);
    confidence.assess(report,verified);
    judgment.assess(report,items);
    combined.assess(q,report,verified);
    alternatives.assess(q,report,items);
    return decide(q,report);
}

function decide(q,report) {
    const choice = report.harvester = harvester.assess(q,report);
    if (!choice) return report;
    const item = report.items.find(i => i.objective === 'preserveEssentialService' && i.bee === choice.bee);
    if (item) recommend(report,{queen:report.queen,tick:report.tick,reign:report.reign,id:item.id,
        judgment:{replace:'pursue',wait:'defer',decline:'monitor'}[choice.decision],reasons:[choice.reason]},report.tick);
    return report;
}

function codes(values) {
    if (!Array.isArray(values) || !values.every(code => typeof code === 'string' && /^[a-zA-Z0-9_-]+$/.test(code))) {
        throw new Error('Invalid deliberation reasons or conditions');
    }
    return [...new Set(values)];
}

// Later passes supply the judgment. Keep its rationale separate from the
// original reasons for raising a concern. No default vote for an unreviewed item.
function recommend(report,proposal,tick) {
    if (!report || !proposal || report.tick !== tick || proposal.tick !== tick ||
        proposal.queen !== report.queen || proposal.reign !== report.reign) {
        throw new Error('Deliberation scope mismatch');
    }
    const item = report.items.find(entry => entry.id === proposal.id);
    if (!item || !judgments.includes(proposal.judgment)) throw new Error('Invalid deliberation proposal');
    const reasons = codes(proposal.reasons);
    const conditions = codes(proposal.conditions === undefined ? [] : proposal.conditions);
    if (!reasons.length || (proposal.judgment === 'conditional') !== (conditions.length > 0)) {
        throw new Error('A recommendation needs reasons and only conditional judgments need conditions');
    }
    item.recommendation = {judgment:proposal.judgment,reasons,conditions};
    return item.recommendation;
}

module.exports = {open,recommend,judgments,authority:precedence.authority};
