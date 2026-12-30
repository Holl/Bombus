// One pending handoff per Queen. A saved order carries intent, never
// permission to spend on a later tick.
const kind = 'replaceHarvester';

function retire(record, tick, reason) {
    const order = record.orders.find(o => o && o.kind === kind);
    if (!order) return;
    record.lastRetiredOrder = {kind, tick, reason, issuedAt:order.issuedAt,
        reign:order.reign, source:order.source, bee:order.bee};
    record.orders = record.orders.filter(o => !o || o.kind !== kind);
}

function currentChoice(record, q, tick) {
    const review = q.deliberation;
    const choice = review && review.harvester;
    if (choice && review.tick === tick && review.queen === record.home && review.reign === record.reign &&
        choice.tick === tick && choice.queen === record.home && choice.reign === record.reign) return choice;
}

// Even between full reviews, retire work contradicted by the current Census
// or by a successful source recovery start after that Census.
function obsolete(order, q, tick) {
    const home = q.realm.home;
    if (!home.sources.some(s => s.id === order.source)) return 'sourceLost';
    if ((q.spawnAttempts || []).some(a => a.role === 'harvester' && a.source === order.source &&
        a.code === OK && a.name)) return 'replacementUnderway';
    for (const name in q.colony) {
        const other = q.colony[name];
        if (other.spawning && other.role === 'harvester' && other.source === order.source) return 'replacementUnderway';
    }
    const bee = q.colony[order.bee];
    if (!bee || (order.beeId && bee.id !== order.beeId) || bee.spawning || bee.role !== 'harvester' || bee.source !== order.source) return 'assignmentEnded';
    if (tick >= order.expiresAt || tick + bee.ttl !== order.expiresAt) return 'lifetimeChanged';
}

function reconcile(record, q, tick) {
    if (!record || record.status !== 'active' || record.home !== q.name || record.lastSeen !== tick) return;
    let order = record.orders.find(o => o && o.kind === kind);
    const choice = currentChoice(record,q,tick);
    if (!order && (!choice || choice.decision !== 'replace')) return;
    if (order && (order.queen !== record.home || order.reign !== record.reign)) {
        retire(record,tick,'reignChanged');
        order = null;
    }
    const home = q.realm && q.realm.home;
    if (!home || home.name !== q.name || !home.visible || home.lastSeen !== tick ||
        !Array.isArray(home.sources) || !q.colony) return;
    if (!home.controllerOwned) return retire(record,tick,'roomLost');
    if (order) {
        const reason = obsolete(order,q,tick);
        if (reason) {
            retire(record,tick,reason);
            order = null;
        }
    }
    const same = order && choice && order.source === choice.source && order.bee === choice.bee;
    if (!choice || choice.decision !== 'replace') {
        if (same && choice.decision === 'decline') return retire(record,tick,choice.reason);
        if (order) {
            order.reason = same ? choice.reason : 'awaitingReview';
            order.checkedAt = tick;
        }
        return;
    }
    const expiresAt = tick + choice.ttl;
    if (!Number.isSafeInteger(expiresAt) || !Number.isSafeInteger(choice.startIn) ||
        ![choice.cost,choice.level,choice.spawnTicks].every(n => Number.isSafeInteger(n) && n > 0) ||
        !q.hive.spawns.includes(choice.spawn) ||
        (same ? expiresAt !== order.expiresAt : obsolete({...choice,expiresAt},q,tick))) return;
    if (order && !same) retire(record,tick,'superseded');
    if (!same) {
        order = {kind,queen:q.name,reign:record.reign,source:choice.source,bee:choice.bee,
            beeId:q.colony[choice.bee].id,issuedAt:tick,expiresAt};
        record.orders.push(order);
    }
    Object.assign(order,{checkedAt:tick,validatedAt:tick,reason:choice.reason,
        spawn:choice.spawn,level:choice.level,cost:choice.cost,spawnTicks:choice.spawnTicks,
        startBy:tick + choice.startIn});
}

module.exports = {reconcile,retire};
