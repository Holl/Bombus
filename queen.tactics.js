// Internal Security evidence. Never infer allegiance, assign severity or issue orders.
const economicRoles = new Set(['starter','worker','collector','drone','harvester','remoteWorker','remoteHarvester']);
const economicStructures = new Set(['storage','terminal','link','factory','extractor']);

// Keep primitive facts for the event log, even if the victim dies this tick.
function targets(room, colony) {
    const index = new Map();
    for (const name in colony) {
        const bee = colony[name];
        if (bee.id && bee.room === room.name && !bee.spawning) {
            index.set(bee.id,{type:bee.role, economic:economicRoles.has(bee.role)});
        }
    }
    for (const asset of room.assets || []) {
        if (asset.my && asset.id) index.set(asset.id,{type:asset.type,economic:economicStructures.has(asset.type)});
    }
    return index;
}

// Count distinct engagement ticks, never distinct hits from a mass attack.
function note(record, type, tick, details) {
    const old = record[type];
    const continuing = old && tick - old.first < 50 && old.partner === details.partner;
    record[type] = {...details,first:continuing ? old.first : tick,last:tick,
        ticks:continuing ? old.ticks + Number(old.last !== tick) : 1};
}

function interpret(prior, action, records, targeted) {
    const {tick} = action;
    const attackers = new Map();
    const byOwner = new Map();
    for (const {actor,target} of action.attacks) {
        const victim = prior.targets.get(target);
        if (!victim) continue;
        const member = records.get(actor);
        if (!member.owner || member.affiliation === 'npc') continue;
        const details = {target,targetType:victim.type};
        if (victim.economic) note(member,'harassment',tick,details);
        attackers.set(actor,details);
        if (!targeted.has(actor)) byOwner.set(member.owner,actor);
    }
    for (const id of targeted) {
        const decoy = records.get(id);
        const partner = byOwner.get(decoy.owner);
        if (partner && !attackers.has(id)) {
            note(decoy,'diversion',tick,{partner,...attackers.get(partner)});
        }
    }
    for (const heal of action.heals) {
        const attacker = records.get(heal.target);
        const healer = records.get(heal.actor);
        if (!attackers.has(heal.target) || !prior.present.has(heal.actor) ||
            heal.actor === heal.target || !(heal.amount > 0) || healer.owner !== attacker.owner) continue;
        note(attacker,'supportedAttack',tick,{partner:heal.actor,...attackers.get(heal.target)});
    }
}

function findings(records, tick) {
    const result = [];
    for (const r of records.values()) {
        if (r.gap || !r.owner || r.affiliation === 'npc') continue;
        if (r.borderReturns >= 2 && tick - r.lastReturn <= 50) {
            result.push({type:'possibleTowerDrain',id:r.id,owner:r.owner,last:r.lastReturn,
                confidence:r.healthierReturns >= 2 ? 'moderate' : 'low',
                returns:r.borderReturns,healthierReturns:r.healthierReturns,
                shots:r.returnShots,energy:r.returnShots*TOWER_ENERGY_COST});
        }
        for (const key of ['diversion','harassment','supportedAttack']) {
            const evidence = r[key];
            if (!evidence || tick - evidence.last > 50) continue;
            if (key === 'harassment' && evidence.ticks < 2) continue;
            result.push({type:key,id:r.id,owner:r.owner,...evidence,
                confidence:evidence.ticks >= 2 ? 'moderate' : 'low'});
        }
    }
    return result;
}

module.exports = {targets, interpret, findings};
