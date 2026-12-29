// Workforce advice only. Each scenario is independent and reserves no energy.
const spawner = require('queen.spawner');

function fleet(names, colony, jobs, horizon) {
    let active = 0, carry = 0, pending = 0, pendingCarry = 0, departingCarry = 0;
    let next = null;
    const missing = [];
    for (const name of names) {
        const bee = colony[name];
        const profile = bee.physical;
        if (bee.spawning) {
            pending++;
            const parts = profile && profile.design.parts;
            if (parts && parts[MOVE] && parts[CARRY]) pendingCarry += parts[CARRY] * CARRY_CAPACITY;
            else missing.push(name);
            continue;
        }
        const power = profile && profile.capabilities;
        if (!power || !Number.isFinite(power.carry) || !Number.isFinite(power.fatigueRecovery)) {
            missing.push(name);
            continue;
        }
        if (power.carry <= 0 || power.fatigueRecovery <= 0) continue;
        active++;
        carry += power.carry;
        const job = jobs[name];
        if (!job) {
            missing.push(name);
            continue;
        }
        if (job.ttl <= horizon) departingCarry += power.carry;
        if (!next || job.ttl < next.ttl) {
            next = {name, ttl:job.ttl, carry:power.carry, latestStart:job.latestStart,
                risk:job.risk || null, travelMin:job.travelMin};
        }
    }
    return {assigned:names.length, active, carry, pending, pendingCarry, missing, next,
        departingCarry, horizonCarry:missing.length ? null : carry + pendingCarry - departingCarry};
}

function compareBodies(options, gap, home, departure) {
    return options.map(body => {
        const count = gap === null ? 1 : Math.ceil(gap / body.carry);
        const spawnTicks = count * body.spawnTicks;
        return Object.assign({}, body, {count, totalCarry:count * body.carry,
            energy:count * body.cost, totalSpawnTicks:spawnTicks,
            latestStart:departure ? departure.ttl - spawnTicks - (departure.travelMin || 0) : null,
            affordableNow:body.cost <= home.energyNow});
    }).sort((a,b) => a.energy - b.energy || a.totalSpawnTicks - b.totalSpawnTicks || a.count - b.count);
}

function recommend(snapshot, policy, acceptedRole) {
    const {logistics, lifecycle, colony} = snapshot;
    const {tick, diagnosis, transport, sinks} = logistics;
    const home = snapshot.realm.home;
    if (diagnosis.tick !== tick || transport.tick !== tick || lifecycle.tick !== tick) {
        return {tick, status:'stale', sources:{}, distribution:null};
    }
    const jobs = Object.create(null), recipes = {};
    for (const job of lifecycle.replacements) jobs[job.name] = job;
    const report = {tick, horizon:lifecycle.horizon, sources:{}, distribution:null, counts:{}};

    function advise(names, role, finding, demand) {
        const team = fleet(names, colony, jobs, lifecycle.horizon);
        const {next, pending, active, carry} = team;
        const entry = {role, legacyTarget:policy[role], diagnosis:finding.status, team,
            target:null, requiredCarry:null, nextDecision:'defer'};
        function finish(action, reason) {
            entry.action = action;
            entry.reason = reason;
            report.counts[action] = (report.counts[action] || 0) + 1;
            return entry;
        }
        function plan(action, gap, reason) {
            const options = recipes[role] || (recipes[role] = spawner.haulingOptions(role, home.energyMax));
            entry.options = compareBodies(options, gap, home, action === 'replace' ? next : null);
            if (!entry.options.length) return finish('review','noAffordableDesign');
            const best = entry.options[0];
            entry.target = active + pending + best.count - (action === 'replace' ? 1 : 0);
            entry.deltaFromLegacy = entry.target - entry.legacyTarget;
            return finish(action, reason);
        }

        const status = finding.status;
        if (status === 'movementLimited') return finish('review','inspectRouteAndFatigue');
        if (status === 'pickupLimited' || status === 'productionLimited' || status === 'noMiner') {
            return finish('review','inspectProductionAndPickup');
        }
        if (status === 'destinationClosed' || status === 'demandLimited' ||
            status === 'noRefillDemand' || status === 'depleted' || status === 'emptyStorage') {
            return finish('hold', status);
        }
        if (team.missing.length) return finish('observe','incompleteWorkforce');
        // An accepted intent has a role but no source in the legacy spawn result.
        if (acceptedRole === role) return finish('observe','awaitSpawnConfirmation');
        if (pending) return finish('hold','awaitNewCarrier');
        if (status === 'unserved' || status === 'noMobileDrone') {
            // Restore one service opportunity without extrapolating a fleet from a pile.
            return plan('restore', null, status);
        }
        const due = next && (next.ttl <= lifecycle.horizon || next.latestStart <= 0);
        if (status === 'delivering') {
            // Storage has no per-source production target. Preserve minimum coverage only.
            if (active === 1 && due) {
                entry.nextDecision = 'replace';
                return plan('replace', next.carry, 'lastDistributorExpiring');
            }
            if (!team.horizonCarry && active > 1) return finish('review','overlappingDepartures');
            return finish('hold','distributionActive');
        }
        if (status !== 'haulLimited' && status !== 'keepingUp') {
            return finish('observe', finding.reason || status);
        }

        const recent = demand[100], long = demand[1500];
        if (Math.min(long.samples, long.routeTicks) < 300 || long.trips < 2 ||
            !(long.requiredCarry > 0) || !(long.loadFactor > 0)) {
            return finish('observe','insufficientCycles');
        }
        // Use the larger measured requirement. Account for partial loads on
        // the current route without treating idle time as productive hauling.
        const baseline = long.requiredCarry / long.loadFactor;
        const current = recent.requiredCarry && recent.loadFactor ? recent.requiredCarry / recent.loadFactor : 0;
        const required = Math.ceil(Math.max(baseline, current));
        entry.requiredCarry = required;
        entry.horizonGap = required - team.horizonCarry;
        if (status === 'haulLimited' && required > carry) {
            return plan('add', required - carry, 'confirmedHaulingGap');
        }
        if (!next || required > carry) return finish('observe','conflictingEvidence');
        const remaining = carry - next.carry;
        if (remaining < required) {
            entry.nextDecision = 'replace';
            if (due) return plan('replace', required - remaining, 'departureOpensGap');
            return finish('hold','replacementLater');
        }
        // Only allow one natural retirement at a time, with recent trip evidence.
        if (team.horizonCarry < required) return finish('review','overlappingDepartures');
        if (!recent.trips || !recent.minedPerTick || !recent.loadFactor ||
            finding.evidence.noDemand || finding.evidence.pickupWait) {
            return finish('observe','recheckBeforeRetirement');
        }
        if (!due) return finish('hold','reassessNearDeparture');
        entry.nextDecision = 'skip';
        entry.target = active - 1;
        entry.deltaFromLegacy = entry.target - entry.legacyTarget;
        return finish('letExpire','capacitySurvivesDeparture');
    }

    for (const id in logistics.sources) {
        const source = logistics.sources[id];
        const role = source.room !== home.name ? 'remoteWorker' : sinks.storage ? 'collector' : 'worker';
        report.sources[id] = advise(source.haulers, role, diagnosis.sources[id], transport.sources[id]);
    }
    if (diagnosis.distribution) {
        report.distribution = advise(sinks.drones, 'drone', diagnosis.distribution);
    }
    return report;
}

module.exports = {recommend};
