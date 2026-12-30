// The Queen owns the one start per Hive per tick. The body builder only
// prices and submits the selected recipe. Workforce forecasts never book a lane.
const builder = require('queen.spawner');
const allocation = require('queen.allocation');
const handoff = require('queen.handoff');
const projects = require('empress.projects');
const {drawn} = require('tools.activity');

function idle(room) {
    return room.inactiveSpawns.find(name => {
        const lane = Game.spawns[name];
        return lane && lane.my !== false && !lane.spawning && (!lane.isActive || lane.isActive());
    });
}

function recipe(role, budget) {
    for (let level=4; level>0; level--) {
        const quote = builder.quote(role,level);
        if (quote && quote.cost <= budget) return quote;
    }
}

function issue(record,q,room,lane,role,level,assignment,reason,order) {
    if (room.spawnResult || q.spawnAttempts?.length) return false;
    const accepted = builder(lane,role,level,q.name,assignment);
    const attempt = q.spawnAttempts[0];
    attempt.reason = reason;
    if (role === 'harvester') handoff.track(record,q,attempt,Game.time,order);
    return accepted;
}

function assigned(q,role,source) {
    for (const name in q.colony) {
        const bee = q.colony[name];
        if (!bee.accelerated && bee.role === role && (!source || bee.source === source)) return true;
    }
    return false;
}

// Survival runs before optional analysis, even on a depleted CPU bucket.
// A Worker still delivering directly counts while Storage comes online.
function begin(record,q,room) {
    const {storage,localSources,harvestedSources,bees} = room;
    const mined = id => harvestedSources.includes(id);
    const direct = localSources.some(id => mined(id) && assigned(q,'worker',id));
    const collected = localSources.some(id => mined(id) && assigned(q,'collector',id));
    // A nearly empty vault cannot bootstrap both legs after a collapse.
    const stocked = storage && room.storedEnergy > 0 && room.energyNow + room.storedEnergy >=
        (bees.drone?.length ? 0 : builder.minimumCost('drone')) +
        (localSources.some(mined) ? 0 : builder.minimumCost('harvester')) +
        builder.minimumCost('collector') + builder.minimumCost('starter');
    room.recovering = !(direct || (storage ? bees.drone?.length && (stocked || collected) : collected));
    const lane = idle(room);
    if (!lane) return;
    const source = localSources.find(mined);
    const droneGap = storage && !bees.drone?.length && (stocked || collected);
    const carrier = storage ? 'collector' : 'worker';
    // A single affordable repair can restore supply without birthing a Starter.
    const bridge = droneGap ? 'drone' : source && (!storage || bees.drone?.length) ? carrier : null;
    if (room.recovering && !bees.starter?.length && (!bridge || room.energyNow < builder.minimumCost(bridge))) {
        const cost = builder.minimumCost('starter');
        if (room.energyNow < cost) q.starterWait = {role:'starter',cost,energy:room.energyNow};
        else issue(record,q,room,lane,'starter',1,{},'restoreSupply');
        return;
    }
    if (room.recovering) {
        if (droneGap) {
            issue(record,q,room,lane,'drone',1,{},'restoreDistribution');
        } else if (source) {
            issue(record,q,room,lane,carrier,1,{source},'restoreHauling');
        } else if (localSources.length) {
            const id = localSources.find(id => assigned(q,carrier,id)) || localSources[0];
            const body = recipe('harvester',room.energyNow - builder.minimumCost('starter'));
            issue(record,q,room,lane,'harvester',body?.level || 1,{source:id},'unassignedSource');
        }
        return;
    }
    handoff.offer(record,q,room,Game.time);
}

function mission(q,room) {
    for (const attack of Memory.census.empireObject.liveAttacks || []) {
        for (const squad of attack.beesOnDeck || []) {
            const role = squad.swarmBees?.[0];
            if (role) return {role,reason:'imperialAttack',project:'attack:'+attack.room,queue:squad.swarmBees,
                assignment:{targetRoom:attack.room,swarmName:squad.swarmName}};
        }
    }
    const {type,target} = room.imperialOrder;
    if (type === 'expand' && !room.bees.scout?.length) {
        return {role:'scout',reason:'explorationOrder',project:'explore',assignment:{mission:'expand'}};
    }
    if (type === 'capture' && target) {
        const party = Object.values(q.colony).filter(b=>b.targetRoom === target);
        if (!party.some(b=>b.role === 'captor')) return {role:'captor',reason:'captureOrder',project:'capture:'+target,assignment:{targetRoom:target}};
        if (party.filter(b=>b.role === 'captorBuilder').length < 4) {
            return {role:'captorBuilder',reason:'captureOrder',project:'capture:'+target,assignment:{targetRoom:target}};
        }
    }
}

// Only maintain assigned, uncontested routes. A scout sighting isn't authority.
function remoteNeed(q,room) {
    for (const [remoteRoom,route] of Object.entries(q.realm.remotes || {})) {
        const remote = room.remoteRooms?.[remoteRoom];
        if (!remote || route.conflict || remote.owner !== false || !remote.sources?.length ||
            q.threatSeverity?.rooms?.[remoteRoom]?.status !== 'clear') continue;
        if (!remote.reserverBee) return {role:'reserver',assignment:{remoteRoom},reason:'reserveRemote'};
        for (const source of remote.sources) {
            const id = source.id || source;
            const assignment = {remoteRoom,source:{id}};
            if (!remote.harvestedSources.includes(id)) return {role:'remoteHarvester',assignment,reason:'unassignedRemoteSource'};
            if (!remote.hauledSourceObject[id]?.length || q.staffing?.sources[id]?.action === 'add') {
                return {role:'remoteWorker',assignment,reason:'remoteHaulingTarget'};
            }
        }
    }
}

// A spawning Bee holds a slot. Once the crew is active, Logistics can
// measure delivery while the Queen staffs the next source.
function staffed(q,id,carrier) {
    const source = q.realm.home.sources.find(s=>s.id === id);
    let mining = false, hauling = false, distributing = carrier === 'worker';
    for (const name in q.colony) {
        const bee = q.colony[name];
        if (bee.spawning || bee.room !== q.name) continue;
        if (bee.role === 'drone') distributing = true;
        if (bee.source !== id) continue;
        if (bee.role === carrier) hauling = true;
        if (bee.role === 'harvester' && source &&
            Math.max(Math.abs(bee.x-source.x),Math.abs(bee.y-source.y)) <= 1) mining = true;
    }
    return mining && hauling && distributing;
}

function haulingNeed(q,room,carrier,tick,budget) {
    if (q.staffing?.tick !== tick) return;
    function need(entry,role,source) {
        if (!entry || entry.team?.pending || (entry.role && entry.role !== role)) return;
        const replacing = entry.action === 'replace';
        if (!replacing && entry.action !== 'add') return;
        const option = entry.options?.find(body=>body.cost <= budget);
        if (entry.options && !option) return;
        if (replacing && option?.latestStart > 1) return;
        return {role,assignment:source ? {source} : {},level:option?.level,
            reason:replacing ? 'preserveHauling' : 'confirmedHaulingGap'};
    }
    if (room.storage) {
        const drone = need(q.staffing.distribution,'drone');
        if (drone) return drone;
    }
    for (const id of room.localSources) {
        const extra = need(q.staffing.sources[id],carrier,id);
        if (extra) return extra;
    }
}

// Compare remaining work with the working lifetime already on the payroll.
// Allow half a life for travel and fetching energy. Repairs use one energy per WORK tick.
function carpenterNeed(q,room) {
    const build = q.workOrders?.construction ?? (q.realm.construction?.hive?.remaining || 0);
    const repair = q.workOrders?.repairEnergy ?? (room.repairStructures?.length ? q.realm.maintenance?.hive?.repairEnergy || 0 : 0);
    if (!build && !repair) return;
    if (!room.storedEnergy && !q.realm.home.assets.some(a=>a.type === STRUCTURE_CONTAINER && a.energy > 0)) return;
    const work = Math.ceil(build / BUILD_POWER) + repair;
    let covered = 0, rate = 0;
    for (const name in q.colony) {
        const bee = q.colony[name];
        if (bee.role !== 'carpenter') continue;
        if (bee.spawning || !bee.physical) return;
        const parts = bee.physical.design.parts[WORK] || 0;
        covered += parts * bee.ttl / 2;
        rate += parts / 2 * (build ? BUILD_POWER : 1);
    }
    if (covered >= work || (rate && !(q.economicHealth?.income?.net > rate))) return;
    return {role:'carpenter',reason:'maintenanceTarget',level:work-covered <= CREEP_LIFE_TIME/2 ? 1 : undefined};
}

function finish(record,q,room,tick) {
    if (room.recovering || room.spawnResult || q.spawnAttempts?.length || q.spawnReviewed ||
        record.status !== 'active' || record.lastSeen !== tick || record.home !== q.name ||
        !q.realm.home.controllerOwned || q.realm.home.lastSeen !== tick) return;
    q.spawnReviewed = true;
    const lane = idle(room);
    if (!lane) return;
    const {localSources,storage} = room;
    const start = (role,level,meta,reason) => issue(record,q,room,lane,role,level,meta,reason);
    // A controller with no dedicated attendant needs a small, reliable body.
    if (!assigned(q,'upgrader') && q.realm.home.downgrade <= 100) {
        return start('upgrader',1,{},'protectController');
    }
    const order = q.spawnOpportunity && handoff.authorize(record,q,room,tick);
    if (order) return issue(record,q,room,order.spawn,'harvester',order.level,{source:order.source},'preserveLocalHarvest',order);
    const choice = record.policies.harvesterOrders !== false && q.deliberation?.harvester;
    const pending = record.policies.harvesterOrders !== false && record.orders.some(o=>o?.kind === 'replaceHarvester');
    // Keep the lane and energy clear while a due handoff awaits approval.
    // Missing forecasts may still restore a lost service, never add extras.
    const due = choice && choice.decision !== 'decline' && Number.isFinite(choice.startIn)
        ? choice.startIn : Infinity;
    if (pending || due <= 1) return;
    const carrier = storage ? 'collector' : 'worker';
    const mined = localSources.filter(id=>room.harvestedSources.includes(id));
    const reserve = builder.minimumCost('starter');
    // Small Hives can spend down to their smallest viable body at full capacity.
    function cover(role,source,reason,small = false) {
        const keep = Math.min(reserve, Math.max(0,room.energyMax - builder.minimumCost(role)));
        const body = small ? builder.quote(role,1) : recipe(role,room.energyNow - keep);
        if (!body || body.cost + keep > room.energyNow || body.spawnTicks + 1 >= due) return;
        return start(role,body.level,source ? {source} : {},reason);
    }
    if (storage && !assigned(q,'drone')) return cover('drone',null,'restoreDistribution',!room.storedEnergy);
    for (const id of mined) {
        if (!assigned(q,carrier,id)) return cover(carrier,id,'restoreHauling');
    }
    // Keep one inexpensive controller attendant ahead of discretionary growth.
    if (mined.length && !assigned(q,'upgrader')) return cover('upgrader',null,'protectController',true);
    const vacant = localSources.filter(id=>!mined.includes(id));
    const restore = vacant.find(id=>assigned(q,carrier,id));
    if (restore) return cover('harvester',restore,'unassignedSource');
    const waiting = mined.filter(id=>!staffed(q,id,carrier));
    q.supplyPlan = {carrier,waiting,vacant};
    const reviewed = q.deliberation?.tick === tick && q.lifecycle?.tick === tick &&
        !q.protections?.emergencies?.length;
    const fidelity = q.protections?.findings?.imperialFidelity;
    const safe = reviewed && fidelity?.status === 'secure' && fidelity.details?.backingGap === 0;
    const funds = q.protections?.findings?.solvency?.details;
    let budget = safe ? Math.min(room.energyNow - reserve,funds?.operatingMargin ?? 0,
        funds?.projectedOperatingMargin ?? 0) : 0;
    let need = safe && mission(q,room);
    let pledge = need && projects.balance(need.project,q.name);
    // A depleted project may wait for more funding without monopolizing a lane.
    if (pledge && pledge.allocated < builder.minimumCost(need.role)) {
        need = pledge = undefined;
    }
    const operating = budget;
    if (pledge) budget = Math.min(budget,pledge.allocated);
    else if (q.fiscal?.committed) {
        const free = (funds?.localLimit ?? 0) - drawn(Game.rooms?.[q.name]?.storage);
        budget = Math.max(0,Math.min(budget,free));
    }
    if (!need) {
        if (waiting.length) return;
        if (safe) need = haulingNeed(q,room,carrier,tick,budget);
        if (q.fiscal?.hold && need?.reason !== 'preserveHauling') {
            if (!q.workOrders?.essentialRepairs && !q.workOrders?.essentialConstruction) return;
            need = carpenterNeed(q,room);
            if (!need) return;
            budget = operating;
        }
        if (!need && vacant.length) {
            if (!q.fiscal?.committed) return cover('harvester',vacant[0],'unassignedSource');
            need = {role:'harvester',assignment:{source:vacant[0]},reason:'unassignedSource'};
        }
        if (!need && budget >= builder.minimumCost('carpenter')) need = carpenterNeed(q,room);
        if (!need && safe && storage && q.independence?.status === 'independent') need = remoteNeed(q,room);
        if (!need && safe && q.allocation?.tick === tick) need = allocation.hire(q,budget);
    }
    if (!need) return;
    const body = need.level ? builder.quote(need.role,need.level) : recipe(need.role,budget);
    if (!body || body.cost > budget || due <= body.spawnTicks + 1) return;
    if (start(need.role,body.level,need.assignment,need.reason)) {
        if (pledge) projects.recordSpent(need.project,q.name,pledge.spent + body.cost);
        if (need.queue) need.queue.shift();
    }
}

module.exports = {begin,finish};
