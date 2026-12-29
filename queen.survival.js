// Compare uninterrupted pressure with exclusive tower support for one asset.
// Other scenarios cannot spend those towers at the same time.
const {range, multiplier, output, volley} = require('tools.combat');
const LIMIT = 12;

function pressure(item, owners) {
    const groups = new Map();
    for (const {id,requiresMove,actions} of item.threats) {
        if (requiresMove) continue;
        const owner = owners.get(id);
        const key = owner || id;
        const group = groups.get(key) || {owner, attackers:[], damage:0};
        // ATTACK and WORK compete for the same action. Ranged fire is separate.
        group.damage += Math.max(actions.attack || 0,actions.dismantle || 0) + (actions.rangedAttack || 0);
        group.attackers.push(id);
        groups.set(key,group);
    }
    return groups;
}

function towerSupport(local, position, offset, heal) {
    let total = 0;
    for (const id in local.towers.byId) {
        const t = local.towers.byId[id];
        if (!t.ready || offset >= t.actions) continue;
        const distance = range(t,position);
        if (!Number.isFinite(distance)) return null;
        const factor = multiplier(local.inventory.byId[id].record,offset);
        total += output(heal ? TOWER_POWER_HEAL : TOWER_POWER_REPAIR,distance,factor);
    }
    return total;
}

function simulate(job, supported) {
    const {local, asset, profile, group, shield, pressureOnShield, barrier} = job;
    if (supported && !local.towers.complete) return null;
    let hits = profile.hits, cover = shield && shield.hits;
    let breachIn = null, lostIn = null;
    const start = local.exposure.safeTicks;
    for (let offset=start; offset<local.horizon; offset++) {
        const covered = cover > 0;
        const bee = !covered && job.bee;
        let assistance = supported ? towerSupport(local,asset,offset,bee) : 0;
        if (assistance === null) return null;
        if (supported && job.scenario && offset >= job.scenario.arrivalIn) {
            assistance += bee ? job.scenario.extraHeal : job.scenario.extraRepair;
        }
        const prior = covered ? cover : hits;
        const incoming = covered ? pressureOnShield : group.damage;
        let after;
        if (bee) {
            const {damage,selfHeal} = volley(hits,profile.layers,incoming);
            after = Math.min(profile.hitsMax,hits-damage+(supported ? selfHeal+assistance : 0));
        } else {
            // Conservative ordering: never repair a lethal hit or pre-repair full HP.
            after = prior-incoming;
            const max = covered ? shield.hitsMax : profile.hitsMax;
            if (after > 0 && prior < max) after = Math.min(max,after+assistance);
        }
        if (covered) {
            cover = Math.max(0,after);
            if (!cover) breachIn = offset+1;
            continue; // No spillover to the protected asset on the breach tick.
        }
        hits = Math.max(0,after);
        if (!hits) {
            lostIn = offset+1;
            if (barrier) breachIn = lostIn;
            break;
        }
    }
    return {breachIn,lostIn,remaining:hits,shieldRemaining:shield ? cover : null};
}

function race(deadline, enemy) {
    if (!enemy || enemy.status !== 'projected' || enemy.incompleteSupport) return null;
    const eliminatedIn = enemy.supported.eliminatedIn;
    let result = 'unresolved';
    if (deadline !== null && (eliminatedIn === null || eliminatedIn > deadline)) result = 'assetFirst';
    else if (eliminatedIn !== null) result = eliminatedIn === deadline ? 'sameTick' : 'attackerFirst';
    return {eliminatedIn,result};
}

function forecast(job) {
    const {local,profile,group,shield,pressureOnShield,bee,entry} = job;
    const valid = p => p && p.hits > 0 && p.hitsMax >= p.hits;
    if (!valid(profile) || (bee && !profile.layers) ||
        (job.item.rampart && (!valid(shield) || !pressureOnShield))) {
        entry.status = 'incomplete';
        return;
    }
    entry.status = 'projected';
    entry.unassisted = simulate(job,false);
    entry.supported = simulate(job,true);
    if (!bee) {
        const breachDelay = shield ? Math.ceil(shield.hits/pressureOnShield) : 0;
        entry.staticLossIn = local.exposure.safeTicks + breachDelay + Math.ceil(profile.hits/group.damage);
    }
    // Each sustain estimate assumes all available fire. Never combine those kills.
    if (group.attackers.length === 1 && !job.extraBreachAttackers) {
        const enemy = local.sustain[group.attackers[0]];
        entry.lossRace = race(entry.unassisted.lostIn,enemy);
        if (shield) entry.breachRace = race(entry.unassisted.breachIn,enemy);
    }
}

function room(local, jobs, colony) {
    const result = {bees:Object.create(null),structures:{},safeTicks:local.exposure.safeTicks,
        unassessed:local.exposure.unassessed,unlocated:local.exposure.unlocated};
    const owners = new Map(local.presence.contacts.map(c=>[c.id,c.owner]));
    const structures = local.exposure.structures;
    const groups = new Map();
    for (const id in structures) groups.set(id,pressure(structures[id],owners));
    for (const kind of ['structures','bees']) {
        const bee = kind === 'bees';
        for (const id in local.exposure[kind]) {
            const item = local.exposure[kind][id];
            const asset = bee ? colony[id] : local.inventory.byId[id].record;
            const profile = bee ? asset.physical : asset;
            const shield = item.rampart && local.inventory.byId[item.rampart].record;
            const scenarios = [];
            const byOwner = bee ? pressure(item,owners) : groups.get(id);
            for (const [owner,group] of byOwner) {
                const screen = groups.get(item.rampart);
                const breach = screen && screen.get(owner);
                const entry = {...group,status:'deferred'};
                scenarios.push(entry);
                jobs.push({local,asset,profile,group,shield,bee,item,entry,
                    pressureOnShield:breach && breach.damage,
                    extraBreachAttackers:breach && breach.attackers.length > 1,
                    barrier:item.type === 'rampart' || item.type === 'constructedWall'});
            }
            result[kind][id] = {type:item.type,rampart:item.rampart,scenarios,
                movementRequired:!scenarios.length};
        }
    }
    return result;
}

function assess({security,realm,colony}) {
    const {tick,exposure,defense,sustain} = security;
    const infrastructure = realm.infrastructure;
    if ([exposure,defense,sustain,infrastructure].some(r=>!r || r.tick !== tick)) return null;
    const jobs = [], horizon = sustain.horizon;
    const report = {tick,horizon,remotes:{}};
    report.hive = room({horizon,exposure:exposure.hive,presence:security.hive,
        inventory:infrastructure.hive,towers:defense.hive.towers,sustain:sustain.hive},jobs,colony);
    for (const name in exposure.remotes) {
        const remote = exposure.remotes[name];
        report.remotes[name] = {status:remote.status,lastSeen:remote.lastSeen,
            forecast:remote.exposure ? room({horizon,exposure:remote.exposure,presence:security.remotes[name],
                inventory:infrastructure.remotes[name].inventory,towers:defense.remotes[name].capabilities.towers,
                sustain:sustain.remotes[name].contacts},jobs,colony) : null};
    }
    for (let i=0;i<Math.min(LIMIT,jobs.length);i++) forecast(jobs[(tick*LIMIT+i)%jobs.length]);
    return report;
}

module.exports = {assess,simulate};
