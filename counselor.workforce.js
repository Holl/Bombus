// Physical potential only. The Queen retains control of roles and assignments.
// Cache by immutable creep ID. Never retain live Game objects or serialize profiles.
let tick;
let previous = new Map();
let current = new Map();

function bodyDesign(body) {
    const parts = {};
    let cost = 0;
    for (const part of body) {
        parts[part.type] = (parts[part.type] || 0) + 1;
        cost += BODYPART_COST[part.type];
    }
    return Object.freeze({
        parts: Object.freeze(parts), cost, spawnTicks: body.length * CREEP_SPAWN_TIME
    });
}

// Boosts can change even when total hits stay the same.
function unchanged(entry, bee) {
    if (entry.profile.hits !== bee.hits || entry.profile.spawning !== !!bee.spawning) return false;
    const body = bee.body;
    if (entry.boosts.length !== body.length) return false;
    for (let i = 0; i < body.length; i++) {
        if (entry.boosts[i] !== body[i].boost || entry.hits[i] !== body[i].hits) return false;
    }
    return true;
}

function emptyPower() {
    return {
        harvest: 0, carry: 0, build: 0, repair: 0, upgrade: 0, fatigueRecovery: 0,
        dismantle: 0, attack: 0, rangedAttack: 0, heal: 0, rangedHeal: 0, claim: 0
    };
}

function inspect(bee, design) {
    const active = {};
    const boosts = [];
    const hits = [];
    const power = emptyPower();
    let disabled = 0;
    let boosted = 0;
    for (const part of bee.body) {
        const type = part.type;
        hits.push(part.hits);
        boosts.push(part.boost);
        if (part.boost) boosted++;
        if (part.hits <= 0) {
            disabled++;
            continue;
        }
        active[type] = (active[type] || 0) + 1;
        if (bee.spawning) continue;
        const bonus = part.boost && BOOSTS[type][part.boost] || {};
        switch (type) {
            case WORK:
                power.harvest += HARVEST_POWER * (bonus.harvest || 1);
                power.build += BUILD_POWER * (bonus.build || 1);
                power.repair += REPAIR_POWER * (bonus.repair || 1);
                power.upgrade += UPGRADE_CONTROLLER_POWER * (bonus.upgradeController || 1);
                power.dismantle += DISMANTLE_POWER * (bonus.dismantle || 1);
                break;
            case CARRY:
                power.carry += CARRY_CAPACITY * (bonus.capacity || 1);
                break;
            case MOVE:
                power.fatigueRecovery += 2 * (bonus.fatigue || 1);
                break;
            case ATTACK:
                power.attack += ATTACK_POWER * (bonus.attack || 1);
                break;
            case RANGED_ATTACK:
                power.rangedAttack += RANGED_ATTACK_POWER * (bonus.rangedAttack || 1);
                break;
            case HEAL:
                power.heal += HEAL_POWER * (bonus.heal || 1);
                power.rangedHeal += RANGED_HEAL_POWER * (bonus.rangedHeal || 1);
                break;
            case CLAIM:
                power.claim++;
                break;
        }
    }
    // A miner can drop energy on the ground. Spending energy requires cargo space.
    if (!power.carry) power.build = power.repair = power.upgrade = 0;
    const profile = Object.freeze({
        design, hits: bee.hits, hitsMax: bee.hitsMax, spawning: !!bee.spawning,
        activeParts: Object.freeze(active), disabled, boosted,
        capabilities: Object.freeze(power)
    });
    return {profile, boosts, hits};
}

function assessBee(bee) {
    if (tick !== Game.time) {
        previous = tick === Game.time - 1 ? current : new Map();
        current = new Map();
        tick = Game.time;
    }
    const cached = bee.id && (current.get(bee.id) || previous.get(bee.id));
    const entry = cached && unchanged(cached, bee)
        ? cached
        : inspect(bee, cached ? cached.profile.design : bodyDesign(bee.body));
    if (bee.id) current.set(bee.id, entry);
    return entry.profile;
}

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
        include(totals, member, duty);
        include(bucket(byRole, member.role || 'unknown'), member, duty);
        include(bucket(byAssignment, duty), member, duty);
        include(bucket(bySource, source || 'none'), member, duty);
        include(bucket(byAssignedRoom, room), member, duty);
        include(bucket(byLocation, member.room || 'unknown'), member, duty);
    }
    return {totals, byRole, byAssignment, bySource, byAssignedRoom, byLocation};
}

module.exports = {assessBee, assessColony};
