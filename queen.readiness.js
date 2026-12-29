// Security projections for a stationary battery. The Queen decides how to use it.
const {range, multiplier, output} = require('tools.combat');
const types = ['spawn','storage','tower','rampart','constructedWall'];
const cache = new Map();

function peak(towers, elapsed) {
    const power = {attack:0, heal:0, repair:0};
    for (const t of towers) {
        const factor = multiplier(t.record,elapsed);
        power.attack += output(TOWER_POWER_ATTACK,0,factor);
        power.heal += output(TOWER_POWER_HEAL,0,factor);
        power.repair += output(TOWER_POWER_REPAIR,0,factor);
    }
    return power;
}

// Only visit depletion times and changes in active tower effects.
function timeline(ready) {
    const cuts = new Set([0]);
    for (const t of ready) {
        cuts.add(t.actions);
        for (const e of t.record.effects || []) {
            if ((e.effect === PWR_OPERATE_TOWER || e.effect === PWR_DISRUPT_TOWER) &&
                e.ticksRemaining > 0 && e.ticksRemaining < t.actions) cuts.add(e.ticksRemaining);
        }
    }
    const offsets = Array.from(cuts).sort((a,b)=>a-b);
    const stages = [];
    for (let i=1; i<offsets.length; i++) {
        const start = offsets[i-1], end = offsets[i];
        const active = ready.filter(t=>t.actions > start);
        stages.push({start,end,active:active.length,energyPerTick:active.length*TOWER_ENERGY_COST,
            peak:peak(active,start)});
    }
    return stages;
}

// Coverage is sampled on built assets, not all 2,500 tiles. Each outage is
// independent. Compute contributions once per asset and subtract one tower.
function coverage(inventory, ready, ids, outages) {
    let weakest = null;
    for (const id of ids) {
        const asset = inventory.byId[id].record;
        if (!Number.isInteger(asset.x) || !Number.isInteger(asset.y)) return null;
        let attack = 0, repair = 0;
        for (const t of ready) {
            const distance = range(t.record,asset);
            if (!Number.isFinite(distance)) return null;
            t.damage = output(TOWER_POWER_ATTACK,distance,t.factor);
            attack += t.damage;
            repair += output(TOWER_POWER_REPAIR,distance,t.factor);
        }
        if (!weakest || attack < weakest.attack) weakest = {id,type:asset.type,attack,repair};
        for (const t of ready) {
            const outage = outages[t.id];
            if (id === t.id) continue;
            const remaining = attack-t.damage;
            if (!outage.weakest || remaining < outage.weakest.attack) {
                outage.weakest = {id,attack:remaining};
            }
        }
    }
    return {sampled:ids.length,weakest};
}

function battery(inventory, towers, tick) {
    if (!towers.complete) return null;
    const ids = [];
    let complete = !inventory.missing.position;
    for (const type of types) {
        const group = inventory.byType[type];
        if (!group) continue;
        if (group.structureIds.length !== group.built) complete = false;
        ids.push(...group.structureIds);
    }
    const ready = [];
    const inactive = [], empty = [];
    let energy = 0, restoreEnergy = 0;
    for (const id in towers.byId) {
        const t = towers.byId[id];
        if (!t.active) { inactive.push(id); continue; }
        energy += t.energy;
        if (!t.ready) {
            empty.push(id);
            restoreEnergy += TOWER_ENERGY_COST - t.energy;
        } else ready.push({id,record:inventory.byId[id].record,actions:t.actions,factor:t.factor});
    }
    // Built structure IDs imply immutable positions. Cache only derived values.
    const key = JSON.stringify([complete,ids,inactive,empty,energy,restoreEnergy,
        ready.map(t=>[t.id,t.record.energy,t.record.x,t.record.y,t.record.effects])]);
    const old = cache.get(inventory.room);
    if (old && old.key === key && tick >= old.tick && tick-old.tick < 100) return old.report;
    const outages = {};
    for (const t of ready) {
        const others = ready.filter(other=>other !== t);
        outages[t.id] = {remaining:others.length,peak:peak(others,0),weakest:null,
            fullVolleyTicks:others.length ? Math.min(...others.map(o=>o.actions)) : 0};
    }
    // Deliveries needed to keep every currently ready tower firing until the
    // best supplied one would otherwise exhaust its own stock.
    const refill = {};
    let total = 0;
    for (const t of ready) {
        const needed = towers.lastTowerTicks*TOWER_ENERGY_COST - t.record.energy;
        if (needed > 0) {
            refill[t.id] = {energy:needed,firstNeededIn:t.actions};
            total += needed;
        }
    }
    const report = {calculated:tick,energy,inactive,empty,restoreEnergy,
        sustain:{ticks:towers.lastTowerTicks,energy:total,refill},
        fullVolleyTicks:towers.fullVolleyTicks,lastTowerTicks:towers.lastTowerTicks,
        stages:timeline(ready),outages,coverage:complete ? coverage(inventory,ready,ids,outages) : null};
    if (!report.coverage) for (const id in outages) outages[id].weakest = null;
    cache.set(inventory.room,{key, tick, report});
    return report;
}

function assess({security,realm}) {
    const {defense,tick} = security;
    const infrastructure = realm.infrastructure;
    if (!defense || defense.tick !== tick || infrastructure.tick !== tick) return null;
    if (tick % 100 === 0) {
        for (const [room,entry] of cache) if (tick-entry.tick >= 100) cache.delete(room);
    }
    function room(inventory,capabilities) {
        const {towers,bees,barriers,safeMode} = capabilities;
        return {battery:battery(inventory,towers,tick),bees,barriers,safeMode};
    }
    const report = {tick,hive:room(infrastructure.hive,defense.hive),remotes:{}};
    for (const name in infrastructure.remotes) {
        const {inventory,status,lastSeen} = infrastructure.remotes[name];
        const remote = defense.remotes[name];
        report.remotes[name] = {status,lastSeen,readiness:inventory && remote && remote.capabilities ?
            room(inventory,remote.capabilities) : null};
    }
    return report;
}

module.exports = {assess};
