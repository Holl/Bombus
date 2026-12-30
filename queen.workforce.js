// Physical assessments and lifecycle forecasts are advisory. The Queen retains control of roles and assignments.
const {assess:assessBee, emptyPower} = require('tools.body');

// A primary duty describes the existing role's assignment, never its current action.
const duties = Object.freeze({
    starter: 'bootstrap', harvester: 'harvest', remoteHarvester: 'harvest',
    worker: 'haul', remoteWorker: 'haul', collector: 'haul', drone: 'distribute',
    carpenter: 'maintain', upgrader: 'upgrade', reserver: 'reserve', scout: 'scout',
    captor: 'claim', captorBuilder: 'establish', tank: 'tank', healer: 'heal', rusher: 'attack'
});

function assignedRoom(member, home) {
    switch (member.role) {
        case 'remoteHarvester': case 'remoteWorker': case 'reserver':
            return member.remoteRoom || 'unknown';
        case 'scout': case 'captor': case 'captorBuilder':
        case 'tank': case 'healer': case 'rusher':
            return member.targetRoom || 'unknown';
        default:
            return duties[member.role] ? home : 'unknown';
    }
}

function group() {
    return {
        population: 0, spawned: 0, spawning: 0, damaged: 0, unassessed: 0,
        bodyCost: 0, capabilities: emptyPower(),
        allocated: {harvest: 0, haulCapacity: 0, distributionCapacity: 0, upgrade: 0}
    };
}

function bucket(groups, key) {
    if (!groups[key]) groups[key] = group();
    return groups[key];
}

function include(total, member, duty) {
    total.population++;
    if (member.spawning) total.spawning++;
    else total.spawned++;
    const profile = member.physical;
    if (!profile) {
        total.unassessed++;
        return;
    }
    total.bodyCost += profile.design.cost;
    if (profile.hits < profile.hitsMax) total.damaged++;
    if (member.spawning) return;

    // These are alternative uses of the same body, not simultaneous production.
    const p = profile.capabilities;
    const sum = total.capabilities;
    sum.harvest += p.harvest;
    sum.carry += p.carry;
    sum.build += p.build;
    sum.repair += p.repair;
    sum.upgrade += p.upgrade;
    sum.fatigueRecovery += p.fatigueRecovery;
    sum.dismantle += p.dismantle;
    sum.attack += p.attack;
    sum.rangedAttack += p.rangedAttack;
    sum.heal += p.heal;
    sum.rangedHeal += p.rangedHeal;
    sum.claim += p.claim;

    const assigned = total.allocated;
    if (duty === 'harvest') assigned.harvest += p.harvest;
    if (duty === 'haul') assigned.haulCapacity += p.carry;
    if (duty === 'distribute') assigned.distributionCapacity += p.carry;
    if (duty === 'upgrade') assigned.upgrade += p.upgrade;
}

// Each breakdown partitions the same Colony. No second scan of Game.creeps.
function assessColony(colony, realm) {
    const totals = group();
    const homeServices = {starters:0, controller:0, repair:0, sharedStarters:0};
    const relief = {carpenters:0,upgraders:0};
    const byRole = Object.create(null);
    const byAssignment = Object.create(null);
    const bySource = Object.create(null);
    const byAssignedRoom = Object.create(null);
    const byLocation = Object.create(null);
    const home = realm.home.name;
    // A visible source with no assigned Bees should still show up as uncovered.
    function recordRoom(room) {
        bucket(byAssignedRoom, room.name);
        for (const source of room.sources || []) bucket(bySource, source.id);
    }
    recordRoom(realm.home);
    for (const room in realm.remotes) recordRoom(realm.remotes[room].observation);

    for (const name in colony) {
        const bee = Game.creeps[name];
        const member = colony[name];
        member.physical = bee && bee.body && bee.body.length ? assessBee(bee) : null;
        const room = assignedRoom(member, home);
        let duty = duties[member.role] || 'unknown';
        const needsSource = duty === 'harvest' || duty === 'haul';
        const source = needsSource && typeof member.source === 'string' && member.source;
        if ((needsSource && !source) || room === 'unknown') duty = 'unknown';
        member.assignment = {room, duty, source: source || null};
        // Count only active local Bees whose current roles perform these jobs.
        // A Worker or Starter can cover the controller between deliveries.
        const power = member.physical && member.physical.capabilities;
        if (member.room === home && !member.spawning && power && power.fatigueRecovery > 0) {
            if (duty === 'bootstrap' && power.harvest && power.carry) {
                homeServices.starters++;
                if (power.upgrade) homeServices.sharedStarters++;
            }
            if (!member.accelerated && power.upgrade && (duty === 'upgrade' || duty === 'bootstrap' ||
                (duty === 'haul' && member.role === 'worker'))) homeServices.controller++;
            if (duty === 'maintain' && power.repair) homeServices.repair++;
            // Count cross-trained home Bees in the existing pass. These are
            // possible substitutions, never additional simultaneous capacity.
            if (power.repair && power.upgrade && power.carry && member.ttl > 0) {
                if (duty === 'maintain') relief.carpenters++;
                if (duty === 'upgrade') relief.upgraders++;
            }
        }
        include(totals, member, duty);
        include(bucket(byRole, member.role || 'unknown'), member, duty);
        include(bucket(byAssignment, duty), member, duty);
        include(bucket(bySource, source || 'none'), member, duty);
        include(bucket(byAssignedRoom, room), member, duty);
        include(bucket(byLocation, member.room || 'unknown'), member, duty);
    }
    return {tick:Game.time, homeServices, relief, totals, byRole, byAssignment, bySource, byAssignedRoom, byLocation};
}

// Express room coordinates on one grid so crossing W0/E0 or N0/S0 costs one tile.
function gridPosition(room, pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return null;
    const match = /^([WE])(\d+)([NS])(\d+)$/.exec(room);
    if (!match) return {x: pos.x, y: pos.y, local: room};
    const x = match[1] === 'E' ? +match[2] : -1 - Number(match[2]);
    const y = match[3] === 'S' ? +match[4] : -1 - Number(match[4]);
    return {x: x * 50 + pos.x, y: y * 50 + pos.y};
}

// An optimistic lower bound. One tile for spawn exit, one for source access.
// No path searches or guesses about unseen sources, terrain or future traffic.
function travelFloor(origin, target) {
    if (!origin || !target || origin.local !== target.local) return null;
    return Math.max(0, Math.max(Math.abs(origin.x - target.x), Math.abs(origin.y - target.y)) - 2);
}

function spawnLanes(snapshot) {
    const lanes = [];
    for (const name of snapshot.hive.spawns) {
        const spawn = Game.spawns[name];
        if (!spawn || (spawn.isActive && !spawn.isActive())) continue;
        const wait = spawn.spawning ? spawn.spawning.remainingTime : 0;
        lanes.push({
            name, id:spawn.id, spawning:spawn.spawning && spawn.spawning.name,
            origin: gridPosition(snapshot.name, spawn.pos),
            free: Number.isFinite(wait) ? wait : null
        });
    }
    return lanes;
}

// Simulate the existing one-start-per-Queen-per-tick limit. This is a capacity
// check, not a spawn request. All times here are offsets from the Census tick.
function forecastQueue(jobs, lanes, home, targets) {
    jobs.sort((a,b) => a.latestStart - b.latestStart || a.ttl - b.ttl);
    let nextStart = 0;
    for (const job of jobs) {
        if (job.cost > home.energyMax) {
            job.blocked = 'bodyExceedsCapacity';
            continue;
        }
        let best = null;
        for (const lane of lanes) {
            if (lane.free === null) continue;
            const start = Math.max(nextStart, lane.free);
            const travel = travelFloor(lane.origin, targets[job.source]);
            if (!best || start < best.start ||
                (start === best.start && travel !== null && (best.travel === null || travel < best.travel))) {
                best = {lane, start, travel};
            }
        }
        if (!best) {
            job.blocked = 'noKnownSpawnAvailability';
            continue;
        }
        job.spawn = best.lane.name;
        job.startIn = best.start;
        job.travelMin = best.travel;
        job.latestStart = job.ttl - job.spawnTicks - (best.travel || 0);
        job.slack = job.latestStart - best.start;
        best.lane.free = best.start + job.spawnTicks;
        nextStart = best.start + 1;
    }
}

function forecastLifecycle(snapshot, horizon = 100) {
    const {colony, realm} = snapshot;
    const lanes = spawnLanes(snapshot);
    // Preserve the opening availability before the hypothetical queue uses it.
    const spawnAvailability = lanes.map(({name, free, spawning}) => {
        const lane = {name,free};
        if (spawning && snapshot.colony[spawning] && snapshot.colony[spawning].role === 'starter') {
            lane.starter = true;
        }
        return lane;
    });
    const targets = Object.create(null);
    function indexSources(room) {
        for (const source of room.sources || []) targets[source.id] = gridPosition(room.name, source);
    }
    indexSources(realm.home);
    for (const room in realm.remotes) indexSources(realm.remotes[room].observation);

    const expiring = group();
    const departures = [];
    const replacements = [];
    const spawning = [];
    const unknownLifetime = [];
    const unassessed = [];
    let energyPerTick = 0;
    let spawnTicksPerTick = 0;
    let totalTTL = 0;
    let replacementCost = 0;
    for (const name in colony) {
        const member = colony[name];
        const physical = member.physical;
        const design = physical && physical.design;
        if (!design) unassessed.push(name);
        if (member.spawning) {
            spawning.push(name);
            continue;
        }
        if (design) {
            // A damaged CLAIM part still determines the original lifetime.
            const lifetime = design.parts[CLAIM] ? CREEP_CLAIM_LIFE_TIME : CREEP_LIFE_TIME;
            energyPerTick += design.cost / lifetime;
            spawnTicksPerTick += design.spawnTicks / lifetime;
            replacementCost += design.cost;
        }
        if (!Number.isFinite(member.ttl)) {
            unknownLifetime.push(name);
            continue;
        }
        const ttl = member.ttl;
        totalTTL += ttl;
        const {room, duty, source} = member.assignment;
        if (ttl <= horizon) include(expiring, member, duty);
        departures.push({
            name, role: member.role, room, source, ttl, expiresAt: Game.time + ttl,
            capabilitiesLost: physical ? physical.capabilities : null
        });
        if (!design) continue;
        const target = targets[source];
        // Preserve actual lane availability before simulating replacement demand.
        let opening = null;
        let shortest = Infinity;
        for (const lane of lanes) {
            const travel = travelFloor(lane.origin, target);
            if (travel !== null) shortest = Math.min(shortest, travel);
            if (member.role === 'harvester' && lane.free !== null && travel !== null &&
                (!opening || lane.free < opening.free || (lane.free === opening.free && travel < opening.travelMin))) {
                opening = {spawn:lane.name,free:lane.free,travelMin:travel};
            }
        }
        replacements.push({
            name, role: member.role, room, source, ttl,
            cost: design.cost, spawnTicks: design.spawnTicks, travelMin: null,
            ...(opening ? {opening} : {}),
            latestStart: ttl - design.spawnTicks - (Number.isFinite(shortest) ? shortest : 0),
            affordableNow: design.cost <= realm.home.energyNow
        });
    }
    departures.sort((a,b) => a.ttl - b.ttl);
    forecastQueue(replacements, lanes, realm.home, targets);
    let atRisk = 0;
    let dueNow = 0;
    for (const job of replacements) {
        job.spawnOnly = job.travelMin === null;
        if (job.latestStart <= 0) dueNow++;
        if (job.blocked) job.risk = job.blocked;
        else if (job.slack < 0) job.risk = 'late';
        else if (job.latestStart === 0 && !job.affordableNow) job.risk = 'energyShortfall';
        if (job.risk) atRisk++;
    }
    return {
        tick: Game.time, horizon, spawnAvailability, expiring, departures, replacements, spawning, unknownLifetime, unassessed,
        summary: {
            activeSpawnIds:lanes.map(lane => lane.id),
            averageTTL: departures.length ? totalTTL / departures.length : null,
            replacementCost, energyPerTick, spawnTicksPerTick, activeSpawns: lanes.length,
            spawnLoad: lanes.length ? spawnTicksPerTick / lanes.length : null,
            dueNow, atRisk
        }
    };
}

// Reuse the scheduled lanes, including other jobs, travel and the Queen's
// one-start-per-tick rule. Never queue the same replacement a second time.
function startCapacity(q,items,current) {
    const life = current(q.lifecycle);
    if (!life) return null;
    const wanted = new Set();
    let unspecified = false;
    for (const p of items) {
        if (p.objective === 'preserveEssentialService') wanted.add(p.subject.bee);
        else unspecified = true;
    }
    const starts = [];
    let late = false, blocked = false, uncertain = false;
    for (const job of life.replacements) {
        if (!wanted.delete(job.name)) continue;
        starts.push({bee:job.name,spawn:job.spawn,startIn:job.startIn,latestStart:job.latestStart,
            spawnTicks:job.spawnTicks,slack:job.slack,blocked:job.blocked,spawnOnly:job.spawnOnly});
        if (job.blocked === 'bodyExceedsCapacity') blocked = true;
        else if (job.slack < 0) late = true;
        else if (!Number.isFinite(job.slack) || job.spawnOnly) uncertain = true;
        if (!wanted.size) break;
    }
    const facts = {starts,unspecified,missing:[...wanted]};
    if (blocked) return {...facts,status:'shortfall',reason:'bodyExceedsCapacity'};
    if (late) return {...facts,status:'shortfall',reason:'queueMissesDeadline'};
    if (unspecified || wanted.size || uncertain || life.unknownLifetime.length || life.unassessed.length) {
        return {...facts,status:'unknown',reason:'incompleteSchedule'};
    }
    return {...facts,status:'covered',reason:'startsFitQueue'};
}

// Minimum simultaneous role coverage, without assuming a reassignment or
// counting one Starter twice. A missing crew today can still be replaced.
function dutyCapacity(q,items,current) {
    const composition = current(q.composition);
    if (!composition || composition.totals.unassessed) return null;
    const service = composition.homeServices;
    const required = new Set(), unpriced = [];
    for (const p of items) {
        if (p.objective === 'protectController') required.add('controller');
        else if (p.objective === 'preserveEssentialInfrastructure') required.add('repair');
        else if (p.objective === 'restoreLocalSupply' && p.reasons.includes('noLocalChain')) required.add('starters');
        else unpriced.push(p.id);
    }
    const missing = [...required].filter(key => service[key] === 0);
    const shared = required.has('starters') && required.has('controller') &&
        service.starters + service.controller - service.sharedStarters < 2;
    const facts = {missing,unpriced,sharedStarter:shared && !missing.length};
    if (missing.length) return {...facts,status:'shortfall',reason:'noAssignedCoverage'};
    if (shared) return {...facts,status:'shortfall',reason:'sameStarterNeededTwice'};
    if (unpriced.length) return {...facts,status:'unknown',reason:'dutiesUnspecified'};
    return {...facts,status:'covered',reason:'distinctRoleCoverage'};
}

module.exports = {assessBee, assessColony, forecastLifecycle, startCapacity, dutyCapacity,
    recommendStaffing:require('queen.staffing').recommend};
