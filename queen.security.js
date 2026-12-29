const engagementStats = require('tools.engagement');
const tactics = require('queen.tactics');
const body = require('tools.body');
const events = require('tools.events');
const exempt = username => username === 'staxwell' || username === 'Huggable_Shark';
const census = require('tools.census');

// Local tower response runs before the full Census, even in recovery.
function defend(queenName) {
    const room = Game.rooms[queenName];
    const target = census.visibleHostiles(room)[0];
    if (!target) return;
    const username = target.owner.username;
    if (exempt(username)) return;
    const towers = room.find(FIND_MY_STRUCTURES, {filter:{structureType:STRUCTURE_TOWER}});
    towers.forEach(tower => tower.attack(target));
}

// Keep only recent observations for active Realms in the runtime heap.
const RETENTION = 150;
const MAX_ABSENT = 50;
let lastTick, previous, current = new Map();

// Observed potential only. Different actions may compete for the same tick.
function capabilities(unit, kind) {
    if (kind === 'invaderCore') {
        return {level:unit.level, ticksToDeploy:unit.ticksToDeploy, spawning:!!unit.spawning};
    }
    if (kind === 'powerCreep') {
        const powers = unit.powers ? {} : null;
        for (const id in unit.powers) {
            const {level, cooldown} = unit.powers[id];
            powers[id] = {level, cooldown};
        }
        return {level:unit.level, powers};
    }
    if (!Array.isArray(unit.body) || !unit.body.length) return null;
    const profile = body.assess(unit);
    const {activeParts, disabled, boosted, effectiveHits, spawning} = profile;
    const {attack, rangedAttack, heal, rangedHeal, dismantle, claim, fatigueRecovery} = profile.capabilities;
    return {layers:profile.layers, activeParts, disabled, boosted, effectiveHits, spawning, fatigue:unit.fatigue,
        attack, rangedAttack, heal, rangedHeal, dismantle, claim, fatigueRecovery};
}

// Different owners may have entirely different objectives. Keep each force separate.
function byOwner(units) {
    const groups = Object.create(null);
    for (const unit of units) {
        if (!unit.owner) continue;
        const group = groups[unit.owner] || (groups[unit.owner] = {
            creeps:0, unassessed:0, powerCreeps:0, cores:0,
            attack:0, rangedAttack:0, heal:0, rangedHeal:0, dismantle:0, claim:0,
            effectiveHits:0
        });
        if (unit.kind === 'powerCreep') { group.powerCreeps++; continue; }
        if (unit.kind === 'invaderCore') { group.cores++; continue; }
        group.creeps++;
        const power = unit.capabilities;
        if (!power) { group.unassessed++; continue; }
        group.attack += power.attack;
        group.rangedAttack += power.rangedAttack;
        group.heal += power.heal;
        group.rangedHeal += power.rangedHeal;
        group.dismantle += power.dismantle;
        group.claim += power.claim;
        group.effectiveHits += power.effectiveHits;
    }
    return groups;
}

function identify(unit, kind) {
    const owner = unit.owner && unit.owner.username || null;
    const {x,y} = unit.pos || unit;
    const npc = owner === 'Invader' || owner === 'Source Keeper' || kind === 'invaderCore';
    return {id:unit.id, kind, owner, name:unit.name || null, x, y,
        hits:unit.hits, hitsMax:unit.hitsMax, capabilities:capabilities(unit,kind),
        affiliation:npc ? 'npc' : exempt(owner) ? 'towerExempt' : owner ? 'foreign' : 'unknown',
        border:x === 0 || x === 49 || y === 0 || y === 49};
}

function contacts(room) {
    const live = Game.rooms[room.name];
    const units = census.visibleHostiles(live).map(c => identify(c,'creep'));
    if (typeof FIND_HOSTILE_POWER_CREEPS !== 'undefined') {
        for (const c of live.find(FIND_HOSTILE_POWER_CREEPS)) units.push(identify(c,'powerCreep'));
    }
    for (const id of room.invaderCores) {
        const core = Game.getObjectById(id);
        if (core) units.push(identify(core,'invaderCore'));
    }
    return units;
}

// Events describe the previous tick. An attack intent alone proves no expenditure.
function engagement(name, prior, tick) {
    const result = {tick:tick-1, status:'unobserved', shots:[], attacks:[], heals:[], destroyed:[], otherHits:[]};
    if (!prior || !prior.visible) return result;
    if (!prior.present.size) {
        result.status = 'noContacts';
        return result;
    }
    const log = events.read(name);
    if (!log) return result;
    result.status = 'observed';
    result.cost = engagementStats.empty();
    for (const entry of log.events) {
        const {event, objectId, data} = entry;
        const target = data && data.targetId;
        const actor = prior.present.has(objectId);
        const tower = prior.towers.has(objectId);
        if (tower) engagementStats.account(result.cost,entry,prior.present.has(target));
        if (event === EVENT_OBJECT_DESTROYED && actor) result.destroyed.push(objectId);
        if (event === EVENT_ATTACK && !tower && prior.present.has(target)) result.otherHits.push(target);
        if (event === EVENT_ATTACK && data) {
            if (tower && prior.present.has(target)) {
                result.shots.push({tower:objectId, target, damage:data.damage});
            }
            if (actor && data.attackType !== EVENT_ATTACK_TYPE_HIT_BACK) {
                result.attacks.push({actor:objectId, target, type:data.attackType});
            }
        } else if (event === EVENT_ATTACK_CONTROLLER && actor) {
            result.attacks.push({actor:objectId, type:'controller'});
        } else if (event === EVENT_HEAL && prior.present.has(target)) {
            result.heals.push({actor:objectId, target, amount:data.amount});
        }
    }
    return result;
}

function observe(room, prior, tick, lastSeen, colony) {
    const visible = room.visible;
    const units = visible ? contacts(room) : [];
    const present = new Set(units.map(c => c.id));
    const towers = present.size ? new Set(room.towerIds) : null;
    const action = visible ? engagement(room.name, prior, tick) : null;
    const records = new Map();
    const signals = [];
    const targeted = new Set();
    if (prior) {
        for (const [id,old] of prior.records) {
            if (tick - old.lastSeen <= RETENTION) records.set(id,{...old});
        }
    }
    if (action) {
        const attackers = new Set(action.attacks.map(a => a.actor));
        for (const shot of action.shots) {
            const record = records.get(shot.target);
            record.shots++;
            record.visitShots++;
            targeted.add(shot.target);
        }
        if (action.status === 'observed') tactics.interpret(prior,action,records,targeted);
        for (const id of targeted) {
            if (attackers.size > (attackers.has(id) ? 1 : 0)) {
                signals.push({type:'otherAttackerDuringFire', id, tick:tick-1});
            }
        }
    }
    for (const [id,r] of records) {
        if (!visible || (action.status === 'unobserved' && prior.present.has(id))) {
            r.gap = true;
            r.borderReturns = r.healthierReturns = r.returnShots = 0;
            delete r.diversion;
            delete r.harassment;
            delete r.supportedAttack;
        }
        else if (!present.has(id) && prior.present.has(id) && !r.gap) {
            r.absentSince = tick;
            r.borderWithdrawal = r.border && r.visitShots > 0;
        }
    }
    for (const c of units) {
        const old = records.get(c.id);
        const r = old || {firstSeen:tick, shots:0, visitShots:0, returns:0,
            borderReturns:0, healthierReturns:0};
        if (r.gap || r.absentSince !== undefined) {
            if (!r.gap) {
                r.returns++;
                if (r.borderWithdrawal && c.border) {
                    r.lastReturn = tick;
                    r.returnShots = (r.returnShots || 0) + r.visitShots;
                    r.borderReturns++;
                    if (c.hits > r.hits) r.healthierReturns++;
                    if (r.borderReturns >= 2) {
                        signals.push({type:'possibleTowerDrain', id:c.id, tick,
                            borderReturns:r.borderReturns, healthierReturns:r.healthierReturns});
                    }
                }
            }
            r.visitShots = 0;
            delete r.absentSince;
            delete r.borderWithdrawal;
            delete r.gap;
        }
        records.set(c.id,Object.assign(r,c,{lastSeen:tick}));
    }
    const spending = engagementStats.summarize(action,prior && prior.spending,RETENTION);
    if (spending && (action.status === 'observed' || present.size)) {
        engagementStats.measure(action,prior,records,present,tick);
    } else if (!spending) {
        for (const record of records.values()) if (record.effectiveness) delete record.effectiveness;
    }
    // Never truncate current contacts. Retain the most recent missing ones first.
    const recent = [];
    for (const [id,r] of records) if (!present.has(id)) recent.push(r);
    if (recent.length > MAX_ABSENT) {
        recent.sort((a,b) => b.lastSeen - a.lastSeen);
        for (const r of recent.splice(MAX_ABSENT)) records.delete(r.id);
    }
    const report = {status:!visible ? 'unknown' : present.size ? 'present' : 'clear',
        lastSeen:visible ? tick : lastSeen, contacts:units.map(c => records.get(c.id)),
        engagement:spending, byOwner:visible ? byOwner(units) : null, recent, previousTick:action, signals};
    report.tactics = visible ? tactics.findings(records,tick) : null;
    const targets = present.size ? tactics.targets(room,colony) : null;
    return {visible, present, towers, records, report, targets, spending};
}

function assess(snapshot, tick) {
    if (lastTick !== tick) {
        previous = lastTick === tick-1 ? current : new Map();
        current = new Map();
        lastTick = tick;
    }
    const {name,realm} = snapshot;
    function roomReport(room, seen) {
        const key = name + '/' + room.name;
        const state = observe(room, previous.get(key), tick, seen, snapshot.colony);
        current.set(key,state);
        return state.report;
    }
    const report = {tick, hive:roomReport(realm.home), remotes:{}};
    for (const name in realm.remotes) {
        const remote = realm.remotes[name];
        report.remotes[name] = roomReport(remote.observation, remote.lastSeen);
    }
    return report;
}

module.exports = {defend, assess};
