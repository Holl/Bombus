// The Queen commissions only the questions raised by this Realm's current
// review. Counselors see the same snapshot and never call one another.
const economist = require('queen.economist');
const workforce = require('queen.workforce');
const architect = require('queen.maintenance');
const security = require('queen.defense');
const inquiries = {
    canFundingCoverOverlappingNeeds: economist.fundingCapacity,
    canStartsMeetDeadlines: workforce.startCapacity,
    canAvailableBeesCoverTheseDuties: workforce.dutyCapacity,
    whichAssetsWouldBeShared: architect.sharedAssets,
    wouldSharedUseWeakenDefense: security.diversionRisk
};

function assess(q,tick) {
    const review = q.priorityCandidates;
    if (!review || review.tick !== tick || review.queen !== q.name) return null;
    const answers = [];
    const report = {tick,queen:q.name,answers};
    if (!review.relationships.questions.length) return report;
    const index = new Map(review.items.map(item => [item.id,item]));
    const current = r => r && r.tick === tick ? r : null;
    for (const request of review.relationships.questions) {
        const ask = inquiries[request.question];
        const items = request.objectives.map(id => index.get(id));
        const answer = ask && items.every(Boolean) ? ask(q,items,current,request.room) : null;
        answers.push({...request,...(answer || {status:'unknown',reason:'missingEvidence'})});
    }
    return report;
}

module.exports = {assess};
