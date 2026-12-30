// Independent options for the Queen. No targeting or orders.
const {range, multiplier, output} = require('tools.combat');

function towers(inventory) {
    const group = inventory.byType.tower;
    const report = {built:group ? group.built : 0, ready:0, byId:{}, complete:!inventory.missing.type,
        actions:0, fullVolleyTicks:0, lastTowerTicks:0, energyPerVolley:0,
        peak:{attack:0,heal:0,repair:0}};
    if (!group) return report;
    if (group.built !== group.structureIds.length) report.complete = false;
    for (const id of group.structureIds) {
        const t = inventory.byId[id].record;
        const known = t.my === true && typeof t.active === 'boolean' && Number.isFinite(t.energy);
        const actions = known ? Math.floor(t.energy / TOWER_ENERGY_COST) : null;
        const entry = report.byId[id] = {x:t.x,y:t.y,energy:t.energy,active:t.active,actions,
            ready:known && t.active && actions > 0};
        if (!known) report.complete = false;
        if (!entry.ready) continue;
        entry.factor = multiplier(t);
        report.fullVolleyTicks = report.ready ? Math.min(report.fullVolleyTicks,actions) : actions;
        report.lastTowerTicks = Math.max(report.lastTowerTicks,actions);
        report.ready++;
        report.actions += actions;
        report.energyPerVolley += TOWER_ENERGY_COST;
        report.peak.attack += output(TOWER_POWER_ATTACK,0,entry.factor);
        report.peak.heal += output(TOWER_POWER_HEAL,0,entry.factor);
        report.peak.repair += output(TOWER_POWER_REPAIR,0,entry.factor);
    }
    return report;
}

function atTile(towers, target, action) {
    if (!towers.complete) return null;
    if (!towers.ready) return 0;
    const base = action === 'attack' ? TOWER_POWER_ATTACK : TOWER_POWER_HEAL;
    let total = 0;
    for (const id in towers.byId) {
        const tower = towers.byId[id];
        if (!tower.ready) continue;
        const distance = range(tower,target);
        if (!Number.isFinite(distance)) return null;
        total += output(base,distance,tower.factor);
    }
    return total;
}

function roomReport(inventory, presence, local, colony, safeMode) {
    const battery = towers(inventory);
    const p = local && local.capabilities;
    const bees = {present:local ? local.spawned : 0, unassessed:local ? local.unassessed : 0,
        attack:p ? p.attack : 0, rangedAttack:p ? p.rangedAttack : 0,
        heal:p ? p.heal : 0, rangedHeal:p ? p.rangedHeal : 0, repair:p ? p.repair : 0};
    const contacts = {}, wounded = {};
    for (const c of presence.contacts) {
        contacts[c.id] = {towerAttack:atTile(battery,c,'attack'), melee:0, ranged:0};
    }
    if (local && (local.damaged || (presence.contacts.length && (p.attack || p.rangedAttack)))) {
        for (const name in colony) {
            const bee = colony[name];
            const profile = bee.physical;
            if (bee.room !== inventory.room || !profile || bee.spawning) continue;
            if (profile.hits < profile.hitsMax) {
                wounded[name] = {missing:profile.hitsMax-profile.hits,towerHeal:atTile(battery,bee,'heal')};
            }
            const power = profile.capabilities;
            if (!power.attack && !power.rangedAttack) continue;
            for (const c of presence.contacts) {
                const distance = range(bee,c);
                if (distance <= 1) contacts[c.id].melee += power.attack;
                if (distance <= 3) contacts[c.id].ranged += power.rangedAttack;
            }
        }
    }
    const barriers = {};
    for (const type of ['rampart','constructedWall']) {
        const group = inventory.byType[type];
        const stats = barriers[type] = {built:group ? group.built : 0, weakestHits:null, unknown:0};
        if (!group) continue;
        stats.unknown = group.built - group.structureIds.length;
        for (const id of group.structureIds) {
            const hits = inventory.byId[id].record.hits;
            if (!Number.isFinite(hits)) stats.unknown++;
            else if (stats.weakestHits === null || hits < stats.weakestHits) stats.weakestHits = hits;
        }
    }
    return {towers:battery, bees, contacts, wounded, barriers, safeMode};
}

function assess({security, realm, composition, colony}) {
    const {tick,hive,remotes} = realm.infrastructure;
    if (security.tick !== tick) return null;
    const local = composition.byLocation;
    const report = {tick, hive:roomReport(hive,security.hive,local[hive.room],colony,realm.home.safeMode),
        remotes:{}};
    for (const name in remotes) {
        const {inventory,status,lastSeen} = remotes[name];
        report.remotes[name] = {status,lastSeen, capabilities:inventory ?
            roomReport(inventory,security.remotes[name],local[name],colony,realm.remotes[name].observation.safeMode) : null};
    }
    return report;
}

// Reuse independent structure forecasts. Withholding all Tower support is
// a stress test, never an assertion that routine work will use every Tower.
function diversionRisk(q,items,current,room) {
    const defense = current(q.security && q.security.defense);
    const survival = current(q.security && q.security.survival);
    const local = defense && (room === q.name ? defense.hive :
        defense.remotes[room] && defense.remotes[room].capabilities);
    const forecast = survival && (room === q.name ? survival.hive :
        survival.remotes[room] && survival.remotes[room].forecast);
    if (!local || !local.towers.complete) return null;
    const {ready,fullVolleyTicks} = local.towers;
    if (!ready) return {status:'unknown',reason:'noReadyTowers',ready};
    if (!forecast) return {status:'unknown',reason:'noSurvivalComparison',ready,fullVolleyTicks};
    let first = null;
    for (const id in forecast.structures) {
        for (const test of forecast.structures[id].scenarios) {
            if (test.status !== 'projected' || !test.supported) continue;
            for (const event of ['breachIn','lostIn']) {
                const without = test.unassisted[event], supported = test.supported[event];
                if (!Number.isFinite(without) || !(supported === null || supported > without)) continue;
                if (!first || without < first.without) first = {id,event,without,supported};
            }
        }
    }
    return {status:first ? 'atRisk' : 'unknown',reason:first ? 'towerSupportDelaysLoss' : 'noProvenSpareActions',
        ready,fullVolleyTicks,horizon:survival.horizon,first};
}

module.exports = {assess,diversionRisk};
