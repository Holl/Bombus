// Compare responsibilities only where the tested demands actually interfere.
// Authority says nothing about execution order, affordability or permission
// to sacrifice the Hive. Only the separate protection evaluator can rule on that.
const {categories} = require('queen.priorities');
const {explicitOrder} = require('queen.protections');

// Future imperial messages can constrain a response. Neither message type
// supplies the extraordinary order checked separately by queen.protections.
const authority = Object.freeze({
    request:Object.freeze({binding:false,responses:Object.freeze(['accept','partial','delay','decline'])}),
    directive:Object.freeze({binding:true,responses:Object.freeze(['comply','raiseConcern','reportConflict'])})
});

function messagesByObjective(report,messages) {
    const index = new Map();
    for (const message of messages) {
        if (!message || typeof message.type !== 'string' || !Object.prototype.hasOwnProperty.call(authority,message.type) ||
            !explicitOrder(report,message,message.type) ||
            typeof message.id !== 'string' || !message.id.trim() ||
            typeof message.objectiveId !== 'string') continue;
        const prior = index.get(message.objectiveId);
        if (!prior || message.type === 'directive') index.set(message.objectiveId,message);
    }
    return index;
}

// Only a directly related home warning can elevate an ordinary duty. A
// general emergency elsewhere in the Realm cannot elevate every local task.
function survivalGround(item,grounds) {
    if (item.objective === 'restoreLocalSupply') {
        return grounds.find(g => ['noDemonstratedRefillPath','localSupplyInterrupted',
            'distributionInterrupted'].includes(g.reason));
    }
    if (item.objective === 'protectController') {
        return grounds.find(g => g.capability === 'sovereignty');
    }
    if (item.objective === 'protectRealm') {
        return grounds.find(g => ['controllerAttacked','controllerInReach',
            'lastOperationalSpawnThreatened','allOperationalSpawnsThreatened'].includes(g.reason));
    }
}

function responsibility(item,report,safeguards,message) {
    const cause = item.room === report.queen && survivalGround(item,safeguards.emergencies || []);
    if (cause || item.category === 'survival') {
        return {category:'survival',basis:cause ? cause.reason : 'survivalConcern'};
    }
    const fidelity = safeguards.findings && safeguards.findings.imperialFidelity;
    if (item.objective === 'secureImperialPledges' && item.room === report.queen &&
        fidelity && fidelity.details && Number.isSafeInteger(fidelity.details.committed) && fidelity.details.committed > 0) {
        return {category:'imperial',basis:'existingPledge',binding:true};
    }
    if (message) return {category:'imperial',basis:message.type,binding:authority[message.type].binding,id:message.id};
    // A label alone cannot establish an imperial obligation.
    if (item.category === 'imperial' || !categories.includes(item.category)) {
        return {category:null,basis:'unverifiedAuthority'};
    }
    return {category:item.category,basis:'queenResponsibility'};
}

function compare(group,items) {
    let first = null;
    const leading = [], unresolved = [];
    for (const id of group.objectives) {
        const role = items.get(id).authority;
        if (!role.category) {
            unresolved.push(id);
            continue;
        }
        // Keep the ordinary category order. Within imperial matters,
        // obligations precede negotiable requests.
        if (!first || categories.indexOf(role.category) < categories.indexOf(first.category) ||
            (role.category === first.category && role.binding && !first.binding)) {
            leading.length = 0;
            first = role;
        }
        if (role.category === first.category && role.binding === first.binding) leading.push(id);
    }
    if (!first || (unresolved.length && first.category !== 'survival')) {
        return {status:'unknown',reason:'unverifiedAuthority',leading:[],unresolved};
    }
    if (leading.length > 1) {
        return first.binding ? {status:'refer',reason:'conflictingImperialObligations',leading} :
            {status:'tied',reason:'equalResponsibility',leading};
    }
    const reason = first.category === 'survival' ? 'preserveHive' :
        first.category === 'imperial' ? first.binding ? 'imperialObligation' : 'negotiableRequest' :
        'higherLocalResponsibility';
    return {status:'preferred',reason,leading};
}

function assess(report,items,safeguards,messages) {
    // A sole project can also carry a directive when weighed against saving.
    const orders = messages.length ? messagesByObjective(report,messages) : null;
    if (orders) for (const [id,message] of orders) {
        const item = items.get(id);
        if (item) item.authority = responsibility(item,report,safeguards,message);
    }
    for (const group of report.competition) {
        if (group.status !== 'confirmed') continue;
        for (const id of group.objectives) {
            const item = items.get(id);
            if (!item.authority) item.authority = responsibility(item,report,safeguards);
        }
        group.precedence = compare(group,items);
    }
}

module.exports = {assess,authority};
