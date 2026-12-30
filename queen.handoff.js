// Only an existing order gets a turn at the Spawn. Keep its identity across
// the review so a new decision cannot spend a different order's opportunity.
const spawn = require('queen.spawner');
const orders = require('queen.orders');
const events = require('tools.events');

function offer(record,q,room,tick) {
    if (!record || record.status !== 'active' || record.lastSeen !== tick || record.home !== q.name ||
        record.policies.harvesterOrders === false || room.recovering || !room.inactiveSpawns.length) return;
    const order = record.orders.find(o => o && o.kind === 'replaceHarvester');
    if (!order || order.queen !== q.name || order.reign !== record.reign || order.issuedAt >= tick ||
        order.expiresAt <= tick || (record.handoffs && record.handoffs[order.source])) return;
    const outgoing = q.colony[order.bee];
    if (!outgoing || outgoing.source !== order.source || outgoing.role !== 'harvester') return;
    q.spawnOpportunity = {order, refresh:order.validatedAt === tick - 1};
}

function report(q,h,state,tick) {
    h.status = state;
    h.updatedAt = tick;
    if (!q.handoffEvents) q.handoffEvents = [];
    q.handoffEvents.push({...h});
}

// The Queen has final authority. This check never submits a second intent.
function authorize(record,q,room,tick) {
    const order = q.spawnOpportunity.order;
    const review = q.deliberation;
    const choice = review && review.harvester;
    const home = q.realm.home;
    if (record.status !== 'active' || record.home !== q.name || record.lastSeen !== tick ||
        record.policies.harvesterOrders === false || !record.orders.includes(order) ||
        order.reign !== record.reign || order.validatedAt !== tick || order.issuedAt >= tick ||
        !choice || choice.tick !== tick || choice.decision !== 'replace' ||
        choice.bee !== order.bee || choice.source !== order.source || choice.queen !== q.name ||
        choice.reign !== record.reign || choice.level !== order.level || choice.cost !== order.cost ||
        choice.spawn !== order.spawn || !home.controllerOwned || home.lastSeen !== tick ||
        room.recovering || room.spawnResult || (q.spawnAttempts || []).length ||
        (record.handoffs && record.handoffs[order.source])) return false;
    const lane = Game.spawns[order.spawn];
    if (!lane || !lane.my || lane.room.name !== q.name || lane.spawning ||
        !room.inactiveSpawns.includes(order.spawn) || (lane.isActive && !lane.isActive()) ||
        !(lane.room.energyAvailable >= order.cost + spawn.minimumCost('starter'))) return false;
    const bee = q.colony[order.bee];
    if (!bee || bee.spawning || bee.role !== 'harvester' || bee.source !== order.source ||
        bee.ttl + tick !== order.expiresAt || (order.beeId && order.beeId !== bee.id)) return false;
    for (const name in q.colony) {
        const other = q.colony[name];
        if (name !== order.bee && other.role === 'harvester' && other.source === order.source) return false;
    }
    return order;
}

function track(record,q,attempt,tick,order) {
    if (!record || !attempt || attempt.role !== 'harvester' || !attempt.source) return;
    if (order) attempt.replaces = order.bee;
    const h = {source:attempt.source,spawn:attempt.spawn,reign:record.reign,
        cost:attempt.code === OK ? attempt.cost : 0,code:attempt.code,startedAt:tick,path:'queen'};
    if (order) Object.assign(h,{bee:order.bee,issuedAt:order.issuedAt,expiresAt:order.expiresAt});
    if (attempt.code !== OK || !attempt.name) {
        if (order) report(q,h,'rejected',tick);
        return;
    }
    if (order) orders.retire(record,tick,'spawnAccepted');
    h.name = attempt.name;
    h.expectedBirth = tick + attempt.parts * CREEP_SPAWN_TIME;
    h.idleTicks = 0;
    h.observedTicks = 0;
    if (!record.handoffs) record.handoffs = {};
    record.handoffs[h.source] = h;
    report(q,h,'accepted',tick);
}

// Read the shared room log for the preceding tick. Arrival or an OK intent
// alone cannot demonstrate that the successor mined this particular source.
function observe(record,q,tick) {
    if (!record || !record.handoffs || record.lastSeen !== tick || record.home !== q.name) return;
    for (const source in record.handoffs) {
        const h = record.handoffs[source];
        if (h.startedAt >= tick || h.lastChecked === tick) continue;
        h.lastChecked = tick;
        const bee = q.colony[h.name];
        const lane = Game.spawns[h.spawn];
        const building = lane && lane.spawning && lane.spawning.name === h.name;
        let outcome;
        if (h.reign !== record.reign || !q.realm.home.controllerOwned) outcome = 'cancelled';
        else if (!bee && !building) outcome = 'missing';
        else if (bee && (bee.role !== 'harvester' || bee.source !== source ||
            (h.beeId && h.beeId !== bee.id))) outcome = 'reassigned';
        else {
            if (bee && bee.id) h.beeId = bee.id;
            const log = events.read(q.name);
            if (log) {
                const harvest = e => e.event === EVENT_HARVEST && e.data && e.data.targetId === source && e.data.amount > 0;
                h.observedTicks++;
                if (!log.events.some(harvest)) h.idleTicks++;
                if (h.beeId && events.byActor(q.name,h.beeId).some(harvest)) outcome = 'harvesting';
            }
            if (building || (bee && bee.spawning)) {
                if (h.status === 'accepted') report(q,h,'spawning',tick);
            } else if (bee) {
                if (!h.bornAt) {
                    h.bornAt = tick;
                    report(q,h,'born',tick);
                }
                const site = q.realm.home.sources.find(s => s.id === source);
                if (!h.arrivedAt && site && bee.room === q.name &&
                    Math.max(Math.abs(bee.x-site.x),Math.abs(bee.y-site.y)) <= 1) {
                    h.arrivedAt = tick;
                    report(q,h,'arrived',tick);
                }
            }
        }
        if (outcome) {
            if (outcome === 'harvesting') h.harvestedAt = tick - 1;
            report(q,h,outcome,tick);
            record.lastHandoff = h;
            delete record.handoffs[source];
        }
    }
    if (!Object.keys(record.handoffs).length) delete record.handoffs;
}

module.exports = {offer,authorize,observe,track};
