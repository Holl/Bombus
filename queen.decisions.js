// A Queen's journal records the evidence at the time of the decision.
// Render text on demand. Never keep a reference to a Census or Game object.
const LIMIT = 25;

function latest(entries, category, offset = 0) {
    for (let i = entries.length - 1; i >= 0; i--) {
        const item = entries[i];
        if (item && (!category || item.category === category) && offset-- === 0) return item;
    }
}

// A repeated judgment preserves the original evidence. Compare within a
// category so unrelated events do not make an unchanged decision look new.
function record(entries, tick, category, decision, subject, reasons, evidence, kind = 'advisory') {
    const last = latest(entries,category);
    if (last && last.subject === subject && last.decision === decision && last.kind === kind &&
        (category !== 'security' || (last.evidence && last.evidence.asset === evidence.asset)) &&
        Array.isArray(last.reasons) &&
        last.reasons.length === reasons.length && reasons.every((reason,i) => reason === last.reasons[i])) {
        if (last.lastTick < tick) {
            last.lastTick = tick;
            last.count++;
        }
        return;
    }
    const facts = {};
    for (const key in evidence) {
        const value = evidence[key];
        if (Number.isFinite(value) || typeof value === 'boolean' || typeof value === 'string') facts[key] = value;
    }
    entries.push({tick,lastTick:tick,count:1,kind,category,subject,decision,reasons:reasons.slice(),evidence:facts});
    if (entries.length > LIMIT) entries.splice(0,entries.length-LIMIT);
}

// These reasons describe the current spawning rules, not Counselor advice.
const staffing = {
    starter:'restoreSupply', harvester:'unassignedSource', worker:'haulingTarget',
    collector:'collectionTarget', drone:'distributionTarget', upgrader:'upgradingTarget',
    carpenter:'maintenanceTarget', scout:'explorationOrder', captor:'captureOrder',
    captorBuilder:'captureOrder', remoteHarvester:'unassignedRemoteSource',
    remoteWorker:'remoteHaulingTarget', reserver:'remoteReservation'
};

function workforce(entries,tick,q,legacy) {
    for (const attempt of q.spawnAttempts || []) {
        const {role,code,source,target,swarm,name} = attempt;
        const accepted = code === OK;
        const reasons = [attempt.reason || (swarm ? 'imperialAttack' : staffing[role] || 'staffing')];
        const decision = accepted ? 'accepted' : code === ERR_NOT_ENOUGH_ENERGY ? 'deferred' : 'failed';
        if (!accepted) reasons.push(decision === 'deferred' ? 'insufficientEnergy' : 'spawnError');
        // Each accepted intent has a unique Bee name. Repeated shortfalls
        // for one assignment are a single decision, even as energy rises.
        const subject = accepted ? name : [role,source,target,swarm,attempt.level,code].filter(v=>v!=null).join('/');
        record(entries,tick,'workforce',decision,subject,reasons,
            {...attempt,phase:legacy.phase,recovering:legacy.recovering},'operation');
    }
    if (q.starterWait) {
        record(entries,tick,'workforce','deferred','starter',['restoreSupply','insufficientEnergy'],
            q.starterWait,'operation');
    }
}

function security(entries,tick,report) {
    if (!report || report.tick !== tick || report.status === 'unknown') return;
    const prior = latest(entries,'security');
    if (report.status === 'clear') {
        if (prior && prior.decision !== 'clear' && report.complete) {
            record(entries,tick,'security','clear','Realm',['noCurrentWarning'],{previous:prior.decision});
        }
        return;
    }
    // Security's strongest finding gives the room and actual risk, even
    // when a different room lacks coverage.
    for (const name in report.rooms) {
        const room = report.rooms[name];
        if (room.status !== report.status) continue;
        const finding = room.findings.find(f => f.status === report.status && f.reason !== 'presence') ||
            room.findings.find(f => f.status === report.status);
        if (!finding) continue;
        record(entries,tick,'security',report.status,name,[finding.reason],{
            asset:finding.id || finding.target,type:finding.type,contacts:finding.contacts,inTicks:finding.inTicks,
            supportedIn:finding.supportedIn,owner:finding.owner,energy:finding.energy,
            confidence:finding.confidence,economy:finding.economy,complete:report.complete});
        return;
    }
}

function development(entries,tick,report) {
    if (!report || report.tick !== tick || report.status === 'unknown') return;
    const project = report.best || report.projects[0];
    if (!project) {
        const prior = latest(entries,'development');
        if (prior && prior.decision !== 'closed') {
            record(entries,tick,'development','closed',prior.subject,['noCurrentCandidate'],{status:report.status});
        }
        return;
    }
    const subject = [project.room,project.type,project.source].filter(Boolean).join('/');
    const reasons = [project.benefit,...project.reasons,...report.holds].filter(Boolean);
    record(entries,tick,'development',project.status,subject,reasons,{
        room:project.room,type:project.type,source:project.source,count:project.count,
        energy:project.energy,margin:report.margin,marginAfter:project.marginAfter,workTicks:project.workTicks});
}

function capture(governance,q,legacy,tick) {
    if (!governance || governance.status !== 'active' || governance.home !== q.name ||
        governance.lastSeen !== tick) return;
    const entries = governance.decisions;
    workforce(entries,tick,q,legacy);
    const retirement = q.retirement;
    if (retirement?.tick === tick) {
        record(entries,tick,'retirement',retirement.code === OK ? 'accepted' : 'failed',
            retirement.name,['collectorCoverage'],retirement,'operation');
    }
    for (const h of q.handoffEvents || []) {
        record(entries,tick,'handoff',h.status,h.name || h.bee + '/' + h.source,[h.status],h,'operation');
    }
    const h = q.deliberation && q.deliberation.harvester;
    if (h && h.tick === tick && h.queen === q.name && h.reign === governance.reign) {
        record(entries,tick,'harvester',h.decision,h.bee + '/' + h.source,[h.reason],h,'decision');
    }
    security(entries,tick,q.threatSeverity);
    development(entries,tick,q.developmentPotential);
    const c = q.imperialCapacity;
    if (c && c.tick === tick && c.status !== 'unknown') {
        record(entries,tick,'capacity',c.status,'imperialEnergy',
            c.reasons.length ? c.reasons : ['surplusAvailable'],{
                offer:c.offer,committed:c.committed,floor:c.floor,floorGap:c.floorGap,
                backingGap:c.backingGap,localShortfall:c.localShortfall,realmBills:c.realmBills,
                interruptionLimit:c.limits && c.limits.interruption});
    }
    const s = q.season;
    if (s && s.tick === tick && s.since === tick && s.current) {
        const assessment = q.assessment && q.assessment.tick === tick && q.assessment;
        const judgments = assessment && assessment.judgments || {};
        record(entries,tick,'season',s.current,q.name,[s.enteredBecause],{
            previous:s.previous,room:s.enteredRoom,proposedSince:s.proposedSince,
            requiredTicks:s.requiredTicks,legacyPhase:s.legacyPhase,independence:judgments.independence,
            economy:judgments.economicHealth,threat:judgments.threatSeverity,
            localShortfall:assessment ? assessment.localShortfall : null});
    }
}

const phrases = {
    preserveLocalHarvest:'the source needs a successor before the next review window closes',
    fundedDuringWarmup:'current funds cover the handoff while the income forecast warms up',
    handoffAlreadyLate:'the estimated handoff is already late',
    reviewBeforeHandoff:'there is time for another Workforce review',
    replacementUnderway:'a successor is already being spawned for this source',
    sourceCovered:'another active Harvester can maintain this source',
    verifyOtherHarvester:'another assigned Harvester needs a coverage check',
    missingHandoffEstimate:'the body or travel estimate is incomplete',
    sourceCoverageUnknown:'the source assignment is unverified',
    survivalFirst:'Hive survival takes priority',
    imperialDutyFirst:'a binding imperial duty needs the same resources',
    verifyImperialBacking:'imperial commitments need review',
    preserveStarterEnergy:'the new body would leave too little ready energy for a Starter',
    verifyReplacementFunding:'replacement funding is uncertain or under pressure',
    verifyHiveRecovery:'continued control and recovery need verification',
    spawnUnavailable:'the earliest active Spawn is still busy',
    spawnAlreadyUsed:'the Queen has already started a Bee this tick',
    restoreDistribution:'restore distribution from Storage',
    restoreHauling:'connect a producing source to the Hive',
    preserveHauling:'replace carrying capacity before a departure',
    confirmedHaulingGap:'cover a measured hauling shortfall',
    protectController:'maintain controller coverage',
    accelerateController:'invest surplus energy in controller advancement',
    restoreSupply:'restore the Hive’s energy supply',
    unassignedSource:'cover a source without a Harvester',
    haulingTarget:'meet the Worker target for this source',
    collectionTarget:'meet the Collector target for this source',
    distributionTarget:'meet the Hive’s Drone target',
    upgradingTarget:'meet the controller workforce target',
    maintenanceTarget:'cover construction and repairs beyond the current crew’s capacity',
    explorationOrder:'scout for imperial expansion',
    captureOrder:'support an imperial settlement',
    remoteHaulingTarget:'meet the remote hauling target',
    unassignedRemoteSource:'cover an unstaffed remote source',
    remoteReservation:'maintain a remote reservation',
    legacyStaffing:'meet the standing workforce target',
    criticalThreat:'Security identified a critical threat',
    uncoveredDowngrade:'the controller is close to downgrading without coverage',
    recoveryBlocked:'the Hive cannot spawn a Starter',
    supplyFailure:'local supply failed to recover',
    essentialReplacementShortfall:'an essential replacement is at risk of going unfunded',
    directWorkerSupply:'Workers still supply the Hive directly before Storage',
    storageOnline:'Storage is open and the Colony is shifting to centralized supply',
    storageTransition:'the Collector and Drone routes through Storage are still being established',
    centralizedSupply:'Collectors now supply Storage and Drones distribute its energy',
    computationalEfficiency:'the Hive can sustain its centralized economy and major expansion has settled. The Queen can now focus on reducing CPU use while maintaining production',
    independentMaintenance:'the Hive is independent with no major build in progress',
    establishingSupply:'the Colony is establishing local supply',
    rebuildingSupply:'the Colony is rebuilding local supply',
    imperialCapture:'the Queen is supporting a new settlement',
    imperialAttack:'an imperial military mission takes priority',
    contributionFloor:'the protected contribution floor leaves no additional surplus',
    pledgeShortfall:'existing pledges exceed safe backing',
    surplusAvailable:'local needs and existing pledges are covered',
    funds:'the project exceeds the available budget',
    existingWork:'the room already has construction underway',
    noProvenBuilder:'no local build capacity is confirmed',
    urgentMaintenance:'urgent repairs take precedence',
    economicHealth:'the local economy is under pressure',
    independence:'operational independence is at risk',
    exposed:'the Colony is exposed to a disruption',
    noAdditionalSurplus:'no further energy is available',
    interruptionReserve:'remaining energy protects the Colony during a supply interruption',
    localShortfall:'the Hive cannot cover its own bills and recovery',
    spawnPending:'the Spawn is awaiting confirmation',
    unplannedSite:'the site needs placement review',
    terrainAndBenefit:'terrain costs and transport savings need review',
    placement:'the planned tiles need review',
    quota:'controller limits need review',
    upkeep:'ongoing upkeep exceeds income',
    noCurrentCandidate:'no candidate remains in the current comparison',
    noCurrentWarning:'the observed Realm has no current warning',
    possibleTowerDrain:'repeated border visits may be draining Tower energy',
    projectedLoss:'Security projects an asset loss without assistance',
    projectedBreach:'Security projects a breach without assistance'
};
const words = value => String(value).replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const title = value => value.charAt(0).toUpperCase() + value.slice(1);
const phrase = key => phrases[key] || words(key);

function describeHarvester(h) {
    const action = {replace:'Replace ',wait:'Wait to replace ',decline:'Decline a replacement for '}[h.decision];
    return action + h.bee + ' at source ' + h.source + ' because ' + phrase(h.reason) + '.' +
        (h.reason === 'fundedDuringWarmup' ? ' ' + h.samples + '/100 income samples. ' + h.ready +
            ' ready, ' + (h.ready-h.cost) + ' left after spawning, ' + h.starterCost + ' required for a Starter.' : '') +
        ' Life left ' + h.ttl + ' ticks.' + (Number.isFinite(h.startIn) ?
            ' Level ' + h.level + ' · ' + h.cost + ' energy · ' + h.spawnTicks + ' Spawn ticks · ' +
            h.travel + ' estimated travel ticks · Estimated start tick ' + (h.tick + h.startIn) + '.' : '');
}

function describe(item) {
    const {category,decision,subject,reasons,evidence:e} = item;
    const why = reasons.map(phrase).join(', ');
    switch (category) {
        case 'retirement':
            return decision === 'accepted' ? 'The Queen retired ' + subject + ' at source ' + e.source +
                '. Dedicated Collectors can haul an estimated ' + e.rate.toFixed(1) +
                ' energy/tick against ' + e.required.toFixed(1) + ' needed.' :
                'Retirement of ' + subject + ' failed (code ' + e.code + ').';
        case 'harvester': return describeHarvester(e);
        case 'handoff': {
            const who = (e.name || 'The successor') + (e.bee ? ' for ' + e.bee : ' (source coverage)') + ' at source ' + e.source;
            if (decision === 'rejected') return 'The Spawn rejected the replacement for ' + e.bee +
                ' at source ' + e.source + ' (code ' + e.code + '). The Queen can reconsider.';
            if (decision === 'harvesting') return who + ' harvested on tick ' + e.harvestedAt +
                '. No harvest on ' + e.idleTicks + ' of ' + e.observedTicks + ' observed source ticks.';
            const stages = {accepted:'was accepted by ' + e.spawn + ' for ' + e.cost + ' energy',
                spawning:'is spawning',born:'has emerged from the Spawn',arrived:'has reached harvesting range',
                missing:'is missing from the Census',reassigned:'no longer matches the assignment',
                cancelled:'lost the original Queen’s authority'};
            return who + ' ' + stages[decision] + '.';
        }
        case 'workforce': {
            const aim = e.swarm ? 'serve the imperial swarm' : phrase(reasons[0]);
            const outcome = decision === 'accepted' ? 'The Spawn accepted ' + e.name :
                decision === 'deferred' ? 'The Queen deferred a ' + title(e.role) :
                'The Spawn request for a ' + title(e.role) + ' failed (code ' + e.code + ')';
            const cost = Number.isFinite(e.cost) && Number.isFinite(e.energy) ?
                ' The Hive had ' + e.energy + ' energy for a body costing ' + e.cost + '.' : '';
            return outcome + ' to ' + aim + '.' + cost;
        }
        case 'season': {
            const change = e.previous ? 'The Queen moved from ' + title(e.previous) + ' to ' :
                'The Queen first assessed the Realm as ';
            const reason = decision === 'summer' && !['centralizedSupply','storageOnline'].includes(reasons[0]) ? 'the Colony is working on ' + why : why;
            return change + title(decision) + ' because ' + reason + (e.room ? ' in ' + e.room : '') + '.';
        }
        case 'security':
            return title(words(decision)) + ' in ' + subject + '. ' + title(why) +
                (e.type ? ' (' + e.type + ')' : '') + (e.inTicks ? ' in ' + e.inTicks + ' ticks' : '') + '.';
        case 'development': {
            if (decision === 'closed') return subject + ' left the comparison. ' + title(why) + '.';
            const outcome = decision === 'ready' ? 'ready for consideration' :
                decision === 'review' ? 'in need of review' : 'deferred';
            return title(words(e.type)) + ' in ' + e.room + ' was ' + outcome + '.' +
                ' Benefit — ' + words(reasons[0]) + '.' +
                (reasons.length > 1 ? ' ' + title(reasons.slice(1).map(phrase).join(', ')) + '.' : '') +
                (Number.isFinite(e.energy) ? ' Estimated cost was ' + e.energy + ' energy.' : '') +
                (Number.isFinite(e.margin) ? ' The Realm had ' + e.margin + ' available.' : '');
        }
        case 'capacity':
            return 'The Queen assessed ' + e.offer + ' energy for new imperial pledges (' +
                words(decision) + '). ' + title(why) + '.' +
                (e.floorGap > 0 ? ' The Hive was ' + e.floorGap + ' short of the ' + e.floor + ' floor.' : '');
        default: return subject + ' — ' + words(decision) + ' (' + why + ').';
    }
}

// The latest entry is selected by original decision time, not by repeat time.
function explain(home, category, offset = 0) {
    const registry = Memory.bombusGovernance;
    const queen = registry && registry.version === 1 && registry.queens && registry.queens[home];
    const item = queen && Array.isArray(queen.decisions) && latest(queen.decisions,category,offset);
    if (!item || !item.evidence || !item.kind || !Array.isArray(item.reasons)) {
        return 'No matching decision recorded for ' + home + '.';
    }
    const repeat = item.count > 1 ? ' Recorded ' + item.count + ' times through tick ' + item.lastTick + '.' : '';
    return 'Queen of ' + home + ' · Reign ' + queen.reign + ' · Tick ' + item.tick +
        ' · ' + title(item.kind) + '\n' + describe(item) + repeat;
}

module.exports = {capture,explain,describe,describeHarvester};
