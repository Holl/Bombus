// Independent focused-fire scenarios. Security never selects a target.
const {range, multiplier, output, project} = require('tools.combat');
const HORIZON = 25;
const LIMIT = 8;

function hasContacts(security) {
    if (security.hive.contacts.length) return true;
    for (const name in security.remotes) if (security.remotes[name].contacts.length) return true;
    return false;
}

function supportFor(target, contacts) {
    let adjacent = 0, ranged = 0;
    const helpers = [];
    for (const other of contacts) {
        if (other.id === target.id || !target.owner || other.owner !== target.owner ||
            other.kind !== 'creep' || !other.capabilities || !other.capabilities.heal) continue;
        const d = range(target,other);
        if (d <= 1) adjacent += other.capabilities.heal;
        else if (d <= 3) ranged += other.capabilities.rangedHeal;
        else continue;
        helpers.push(other.id);
    }
    return {adjacent,ranged,helpers};
}

function forecast(target, presence, defense, inventory, battery, scenario) {
    const {horizon=HORIZON,holdFire=0,extraDamage=0,arrivalIn=0} = scenario || {};
    const power = target.capabilities;
    if (target.kind !== 'creep' || !power || power.spawning || !power.layers ||
        !(target.hits > 0 && target.hits <= target.hitsMax)) return {status:'unassessed'};
    const tile = inventory.byTile[target.x+','+target.y] || [];
    if (tile.some(id=>inventory.byId[id].kind === 'built' && inventory.byId[id].record.type === 'rampart')) {
        return {status:'rampart'};
    }
    const local = defense.contacts[target.id];
    if (!battery || !local || local.towerAttack === null || defense.bees.unassessed ||
        !Number.isInteger(target.x) || !Number.isInteger(target.y)) return {status:'incomplete'};
    const support = supportFor(target,presence.contacts);
    const safe = defense.safeMode ? defense.safeMode.remaining : 0;
    const cuts = new Set([0,horizon,holdFire,arrivalIn]);
    // Holding tower fire preserves ammunition but does not pause power effects.
    if (holdFire) {
        for (const id in defense.towers.byId) {
            const t = defense.towers.byId[id];
            if (!t.ready) continue;
            cuts.add(holdFire+t.actions);
            for (const e of inventory.byId[id].record.effects || []) {
                if (e.ticksRemaining > 0) cuts.add(e.ticksRemaining);
            }
        }
    }
    if (safe > 0 && safe < horizon) cuts.add(safe);
    for (const stage of battery.stages) if (stage.end < horizon) cuts.add(stage.end);
    const times = Array.from(cuts).filter(t=>t<=horizon).sort((a,b)=>a-b);
    const stages = [];
    for (let i=1;i<times.length;i++) {
        const start = times[i-1];
        let raw = local.melee + local.ranged + (start >= arrivalIn ? extraDamage : 0);
        for (const id in defense.towers.byId) {
            const t = defense.towers.byId[id];
            if (!t.ready || start < holdFire || t.actions <= start-holdFire) continue;
            const factor = multiplier(inventory.byId[id].record,start);
            raw += output(TOWER_POWER_ATTACK,range(t,target),factor);
        }
        stages.push({end:times[i],raw,healingBlocked:start < safe});
    }
    const noHealing = project(target,stages,0,false);
    const supported = project(target,stages,support.adjacent+support.ranged,true);
    const incompleteSupport = !target.owner || presence.contacts.some(c=>c.owner === target.owner &&
        c.kind === 'creep' && (!c.capabilities || !Number.isFinite(range(target,c))));
    return {status:'projected',incompleteSupport,support,healingBlockedTicks:Math.min(safe,horizon),
        noHealing,supported};
}

function assess({security,realm}) {
    const {tick,readiness,defense} = security;
    const infrastructure = realm.infrastructure;
    if (!readiness || !defense || [readiness,defense,infrastructure].some(r=>r.tick !== tick)) return null;
    const report = {tick,horizon:HORIZON,assumptions:['fixedPositions','independentFocus',
        'noRefills','unchangedOtherBodies','visibleSameOwnerSupport'],hive:{},remotes:{}};
    const jobs = [];
    function enqueue(presence,local,inventory,battery,results) {
        for (const c of presence.contacts) {
            results[c.id] = {status:'deferred'};
            jobs.push({c,presence,local,inventory,battery,results});
        }
    }
    enqueue(security.hive,defense.hive,infrastructure.hive,readiness.hive.battery,report.hive);
    for (const name in infrastructure.remotes) {
        const {inventory,status,lastSeen} = infrastructure.remotes[name];
        const remote = report.remotes[name] = {status,lastSeen,contacts:inventory ? {} : null};
        if (inventory) enqueue(security.remotes[name],defense.remotes[name].capabilities,
            inventory,readiness.remotes[name].readiness.battery,remote.contacts);
    }
    // Rotate across the whole Realm so large encounters cannot monopolize the tick.
    for (let i=0; i<Math.min(LIMIT,jobs.length); i++) {
        const j = jobs[(tick*LIMIT+i)%jobs.length];
        j.results[j.c.id] = forecast(j.c,j.presence,j.local,j.inventory,j.battery);
    }
    return report;
}

module.exports = {assess,hasContacts,forecast};
