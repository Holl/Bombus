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
    // Approximate incoming damage to exhaust remaining hits without healing.
    // Only the hits left on each boosted TOUGH part receive its reduction.
    let effectiveHits = 0;
    // Keep the depth of armor and HEAL parts, including parts healing can restore.
    const layers = [];
    let disabled = 0;
    let boosted = 0;
    for (const part of bee.body) {
        const type = part.type;
        hits.push(part.hits);
        boosts.push(part.boost);
        if (part.boost) boosted++;
        const bonus = part.boost && BOOSTS[type] && BOOSTS[type][part.boost] || {};
        if (bonus.damage || type === 'heal') {
            layers.push(Object.freeze({below:bee.hitsMax - hits.length * 100,
                ratio:bonus.damage || 1, heal:type === 'heal' ? HEAL_POWER * (bonus.heal || 1) : 0}));
        }
        if (part.hits <= 0) {
            disabled++;
            continue;
        }
        active[type] = (active[type] || 0) + 1;
        effectiveHits += part.hits / (bonus.damage || 1);
        if (bee.spawning) continue;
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
        layers:Object.freeze(layers), design, hits: bee.hits, effectiveHits, hitsMax: bee.hitsMax, spawning: !!bee.spawning,
        activeParts: Object.freeze(active), disabled, boosted,
        capabilities: Object.freeze(power)
    });
    return {profile, boosts, hits};
}

function assess(bee) {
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

module.exports = {assess, emptyPower};
