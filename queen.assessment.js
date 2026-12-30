// Current Realm condition only. Missing evidence cannot erase a known concern.
const levels = ['stable','unknown','watch','atRisk','critical'];
const judgments = {
    independence: {independent:'stable', fragile:'atRisk', dependent:'atRisk'},
    economicHealth: {surplus:'stable', balanced:'stable', deficit:'watch', strained:'atRisk'},
    resilience: {resilient:'stable', buffered:'stable', exposed:'watch'},
    threatSeverity: {clear:'stable', watch:'watch', serious:'atRisk', critical:'critical'},
    developmentPotential: {steady:'stable', ready:'stable', underway:'stable', deferred:'stable', review:'stable'},
    imperialCapacity: {available:'stable', noSurplus:'stable', withheld:'stable', review:'watch'}
};

function assess(q, tick) {
    const statuses = {}, gaps = {}, concerns = [];
    let severity = 0;
    function flag(source, level, reason, evidence) {
        severity = Math.max(severity, levels.indexOf(level));
        const concern = {source,level,reason};
        if (evidence && evidence.length) concern.evidence = evidence.slice();
        concerns.push(concern);
    }
    for (const key in judgments) {
        const report = q[key];
        const fresh = report && report.tick === tick;
        const known = fresh && Object.prototype.hasOwnProperty.call(judgments[key],report.status);
        statuses[key] = known ? report.status : 'unknown';
        if (!known) {
            gaps[key] = !report ? 'missing' : !fresh ? 'stale' : 'unknown';
            continue;
        }
        if (report.complete === false) gaps[key] = 'partial';
        const level = judgments[key][report.status];
        if (level !== 'stable') flag(key,level,report.status,report.reasons);
    }

    // A Queen can have no imperial surplus while meeting every local bill.
    // Keep verified shortfalls visible even when other evidence is warming up.
    const capacity = q.imperialCapacity;
    const shortfall = capacity && capacity.tick === tick && Number.isSafeInteger(capacity.localShortfall)
        ? capacity.localShortfall : null;
    if (shortfall > 0) flag('imperialCapacity','atRisk','localShortfall');
    const complete = Object.keys(gaps).length === 0;
    if (!complete && !severity) severity = levels.indexOf('unknown');

    // A possible investment and observed construction are separate facts.
    const development = q.developmentPotential;
    const fresh = development && development.tick === tick;
    const best = fresh && statuses.developmentPotential === 'ready' && development.best;
    const building = fresh && development.underway ?
        development.underway.filter(work => work.status === 'building').map(work => work.room) : null;
    return {tick,queen:q.name,status:levels[severity],complete,judgments:statuses,concerns,gaps,
        localShortfall:shortfall,building,
        opportunity:best ? {room:best.room,type:best.type,energy:best.energy} : null};
}

module.exports = {assess};
