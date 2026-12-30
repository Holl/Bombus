// The Queen weighs Security's independent scenarios. Never add mutually
// exclusive losses or assume the towers can save every asset at once.
const rank = {clear:0, unknown:1, watch:2, serious:3, critical:4};
const higher = (a,b) => rank[a] >= rank[b] ? a : b;

function assess(q, tick) {
    const current = report => report && report.tick === tick ? report : null;
    const security = current(q.security);
    if (!security) return {tick,status:'unknown',complete:false,reasons:['missingSecurity'],rooms:{}};
    const exposure = current(security.exposure);
    const survival = current(security.survival);
    const health = current(q.economicHealth);
    const resilience = current(q.resilience);
    const logistics = current(q.logistics);
    const report = {tick,status:'clear',complete:true,reasons:[],rooms:{},
        horizon:survival ? survival.horizon : null};

    function room(name, presence, exposed, forecast) {
        const home = name === q.name;
        const result = report.rooms[name] = {status:'clear',findings:[],gaps:[]};
        function gap(reason) {
            if (!result.gaps.includes(reason)) result.gaps.push(reason);
            result.status = higher(result.status,'unknown');
            report.complete = false;
        }
        function note(status, reason, details) {
            result.status = higher(result.status,status);
            result.findings.push({status,reason,...details});
        }
        if (!presence || presence.status === 'unknown') {
            gap('unseen');
            return;
        }
        const previous = presence.previousTick;
        if (previous && previous.tick === tick-1 && previous.status === 'observed') {
            for (const attack of previous.attacks) {
                if (attack.type === 'controller') note('serious','controllerAttacked',{actor:attack.actor});
            }
        }
        // Retain recent tactical evidence even between border visits.
        for (const signal of presence.tactics || []) {
            if (signal.type === 'possibleTowerDrain') {
                const economy = health ? health.status : 'unknown';
                if (economy === 'unknown') gap('economicHealth');
                const pressure = economy === 'strained' || economy === 'deficit';
                note(pressure && signal.energy > 0 ? 'serious' : 'watch',signal.type,
                    {id:signal.id,confidence:signal.confidence,energy:signal.energy,economy});
            } else {
                note('serious',signal.type,{id:signal.id,confidence:signal.confidence,target:signal.target});
            }
        }
        if (!presence.contacts.length) return;
        note('watch','presence',{contacts:presence.contacts.length});
        if (!exposed) gap('exposure');
        else {
            if (exposed.unassessed.length || exposed.unlocated.length ||
                Object.values(exposed.missing || {}).some(Boolean)) gap('incompleteExposure');
            if (exposed.controller && exposed.controller.exposed) note('serious','controllerInReach');
            for (const id in exposed.structures) {
                const asset = exposed.structures[id];
                if (asset.exposed && ['spawn','storage','tower'].includes(asset.type)) {
                    note('serious','essentialInReach',{id,type:asset.type});
                }
            }
        }
        if (!forecast) {
            gap('survival');
            return;
        }
        for (const kind of ['structures','bees']) {
            for (const id in forecast[kind]) {
                const asset = forecast[kind][id];
                for (const scenario of asset.scenarios) {
                    if (scenario.status !== 'projected') {
                        gap(scenario.status);
                        continue;
                    }
                    const {unassisted,supported,lossRace,breachRace,owner,attackers} = scenario;
                    const lost = unassisted.lostIn !== null;
                    if (!lost && unassisted.breachIn === null) continue;
                    const race = lost ? lossRace : breachRace;
                    const deadline = lost ? 'lostIn' : 'breachIn';
                    const details = {id,type:asset.type,owner,attackers,inTicks:unassisted[deadline],
                        supportModeled:!!supported,supportedIn:supported ? supported[deadline] : null,
                        race:race ? race.result : null};
                    if (!supported) gap('support');
                    const avoidable = (race && race.result === 'attackerFirst') ||
                        (supported && supported[deadline] === null);
                    const consequence = lost && impact(q,home,name,kind,id,asset.type,logistics,resilience);
                    if (consequence) {
                        details.impact = consequence;
                        if (consequence.status === 'unknown') gap('resilience');
                    }
                    const critical = consequence && consequence.escalates && supported && !avoidable;
                    note(critical ? 'critical' : 'serious',lost ? 'projectedLoss' : 'projectedBreach',details);
                }
            }
        }
    }

    room(q.name,security.hive,exposure && exposure.hive,survival && survival.hive);
    for (const name in security.remotes) {
        const e = exposure && exposure.remotes[name];
        const s = survival && survival.remotes[name];
        room(name,security.remotes[name],e && e.exposure,s && s.forecast);
    }
    for (const name in report.rooms) {
        const local = report.rooms[name];
        report.status = higher(report.status,local.status);
        for (const finding of local.findings) {
            if (!report.reasons.includes(finding.reason)) report.reasons.push(finding.reason);
        }
        for (const gap of local.gaps) if (!report.reasons.includes(gap)) report.reasons.push(gap);
    }
    return report;
}

// A route outage is relevant only when the threatened Bee is the last
// assigned member of its service. A single remote loss is not a room outage.
function impact(q,home,name,kind,id,type,logistics,resilience) {
    if (kind === 'structures' && type === 'spawn' && home && q.hive.spawns.length === 1) {
        return {service:'onlySpawn',status:'exposed',escalates:true};
    }
    if (kind !== 'bees') return null;
    if (!home) {
        if (!['remoteWorker','remoteHarvester'].includes(type) || q.colony[id].remoteRoom !== name) return null;
        const remote = resilience && resilience.remotes && resilience.remotes[name];
        return remote ? {service:'remoteRoom',status:remote.status,contextOnly:true} : null;
    }
    let service, test;
    if (type === 'drone') {
        const power = q.colony[id].physical && q.colony[id].physical.capabilities;
        if (!power || !power.carry || !power.fatigueRecovery) return null;
        service = 'distribution';
        test = resilience && resilience.drone;
        if (test && test.remainingDrones > 0) return null;
    } else if (['worker','collector','harvester'].includes(type)) {
        const source = q.colony[id].source;
        const route = logistics && logistics.sources[source];
        if (!route) return null;
        const assigned = type === 'harvester' ? route.harvesters : route.haulers;
        if (assigned.length !== 1 || assigned[0] !== id) return null;
        service = 'homeRoute';
        test = resilience && resilience.home && resilience.home[source];
    } else return null;
    // Existing insolvency alone cannot make every interruption critical.
    const escalates = !!(test && test.status === 'exposed' && resilience.baseline &&
        (resilience.baseline.firstGapIn === null || test.firstGapIn < resilience.baseline.firstGapIn));
    return {service,status:test ? test.status : 'unknown',firstGapIn:test && test.firstGapIn,escalates};
}

module.exports = {assess};
