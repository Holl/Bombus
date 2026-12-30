// One Queen, one review. Group possible contention by resource instead of
// constructing every pair of energy users. These are questions, never orders.
function analyze({items,tick,queen,complete}) {
    const result = {dependencies:[],complements:[],incompatible:[],overlaps:[],independent:[],questions:[]};
    if (!items.length) return result;
    const byId = new Map();
    const home = new Map();
    const groups = new Map();
    const connected = new Set();
    const evacuations = new Map();
    for (const p of items) {
        byId.set(p.id,p);
        if (p.subject.room === queen) home.set(p.objective,p);
        if (p.objective === 'evacuateRoom') evacuations.set(p.subject.room,p);
        for (const resource of p.resources) {
            // A deadline constrains the use of something else. It is not a pool.
            if (resource === 'time') continue;
            const room = resource === 'infrastructure' ? p.subject.room : queen;
            const key = resource + '/' + room;
            if (!groups.has(key)) groups.set(key,{resource,room,objectives:[]});
            groups.get(key).objectives.push(p.id);
        }
    }

    // Direction matters in deliberation. Progress on a may also help b.
    function complement(a,b,reason) {
        if (!a || !b) return;
        result.complements.push({objectives:[a.id,b.id],reason});
        connected.add(a.id);
        connected.add(b.id);
    }
    const budget = home.get('sustainOperatingBudget');
    const reserve = home.get('restoreProtectedReserves');
    const supply = home.get('restoreLocalSupply');
    complement(supply,budget,'productionSupportsIncome');
    complement(supply,reserve,'productionReplenishesReserves');
    complement(budget,reserve,'operatingBalanceProtectsReserves');
    const pledges = home.get('secureImperialPledges');
    if (pledges && pledges.consequence && pledges.consequence.gap > 0) {
        complement(supply,pledges,'productionSupportsPledgeBacking');
    }

    // The gap is measured against protected stock after the replacement.
    // It is one condition even when two financial judgments flag the same Bee.
    for (const p of items) {
        if (p.objective === 'preserveEssentialService' && p.reasons.includes('replacementShortfall')) {
            const {gap,replacementIn} = p.consequence || {};
            const related = [];
            for (const finance of [budget,reserve]) {
                const evidence = finance && finance.consequence;
                if (!evidence || evidence.affects !== p.id || evidence.bee !== p.subject.bee) continue;
                related.push(finance.id);
                connected.add(finance.id);
            }
            result.dependencies.push({objective:p.id,requires:'protectReplacementFunding',related,
                gap:Number.isFinite(gap) && gap > 0 ? gap : null,
                deadline:Number.isSafeInteger(replacementIn) && replacementIn >= 0 ? tick + replacementIn : null});
            connected.add(p.id);
        }
        // Reserved for explicit opposing intentions. Danger alone never
        // implies an evacuation or rules out work elsewhere in the Realm.
        const exit = evacuations.get(p.subject.room);
        if (exit && p.objective === 'expandRemoteOperations') {
            result.incompatible.push({objectives:[exit.id,p.id],reason:'evacuationPrecludesExpansion'});
            connected.add(exit.id);
            connected.add(p.id);
        }
        if (p.objective === 'protectRealm' && p.reasons.includes('possibleTowerDrain')) {
            complement(p,budget,'conservingTowerEnergySupportsBudget');
        }
    }

    for (const group of groups.values()) {
        if (group.objectives.length < 2) continue;
        const {resource,room,objectives} = group;
        result.overlaps.push(group);
        for (const id of objectives) connected.add(id);
        const ask = (counselor,question) => result.questions.push({counselor,question,resource,room,objectives});
        if (resource === 'energy') ask('economist','canFundingCoverOverlappingNeeds');
        if (resource === 'spawn') ask('workforce','canStartsMeetDeadlines');
        if (resource === 'workforce') ask('workforce','canAvailableBeesCoverTheseDuties');
        if (resource === 'infrastructure') {
            ask('architect','whichAssetsWouldBeShared');
            if (objectives.some(id => byId.get(id).objective === 'protectRealm')) {
                ask('security','wouldSharedUseWeakenDefense');
            }
        }
    }
    if (complete) {
        for (const p of items) if (!connected.has(p.id)) result.independent.push(p.id);
    }
    return result;
}

module.exports = {analyze};
