// The Queen budgets only energy actually in active Storage. The treasury
// independently verifies the backing of each pledge across the Realm.
const {ROYAL,IMPERIAL} = require('queen.contribution');
const START = ROYAL + IMPERIAL;
const TARGET = 250000;
const scheduler = require('tools.scheduler');
const builder = require('queen.spawner');
const approvals = new Map();

function suspended(record) {
    return Memory.bombusCampaign === true || Memory.bombusGovernance?.suspendUpgrading === true ||
        record.policies.acceleratedUpgrading === false;
}

function share(stored) {
    if (stored < START) return 0;
    return Math.min(1,0.25 + 0.75 * (stored - START) / (TARGET - START));
}

// Match the Economist's windows. Only add back confirmed discretionary
// upgrades. The ordinary attendant and replacement costs remain expenses.
function surplus(q) {
    const income = q.economicHealth.income;
    const trends = q.flows.trends;
    const long = income.net + trends[1500].perTick.acceleratedSpent;
    const recent = income.recentNet + trends[100].perTick.acceleratedSpent;
    return Math.max(0,Math.min(long,recent));
}

function review(record,q,room,tick) {
    if (q.allocation?.tick === tick) return;
    const stored = room.storage ? room.storedEnergy : 0;
    const previous = approvals.get(q.name);
    const plan = q.allocation = {tick,stored,royal:Math.min(stored,ROYAL),
        imperial:Math.min(IMPERIAL,Math.max(0,stored-ROYAL)),share:share(stored),
        surplus:0,draw:0,rate:0,reason:'buildingReserves'};
    function hold(reason) {
        plan.reason = reason;
        approvals.delete(q.name);
    }
    if (q.fiscal?.hold || suspended(record)) return hold('suspended');
    if (!room.storage || stored < START) return hold('buildingReserves');
    if (room.recovering || room.spawnResult || q.realm.home.hostiles?.length) return hold('recovery');
    // Economic reports run at the lifecycle cadence. A skipped review never
    // extends the previous approval beyond its original expiry.
    const cap = q.imperialCapacity, health = q.economicHealth, c = q.contribution;
    if (![cap,health,c,q.protections,q.flows].every(r=>r?.tick === tick)) {
        if (previous && previous.until > tick) {
            plan.rate = previous.rate;
            plan.reason = 'priorApproval';
        } else plan.reason = 'awaitingReview';
        return;
    }
    const findings = q.protections.findings;
    const funds = findings.solvency.details;
    if (q.protections.emergencies.length || findings.imperialFidelity.status !== 'secure' ||
        cap.backingGap !== 0 || cap.status === 'unknown' || !health.income ||
        cap.reasons?.some(reason=>['threat','exposed','recoveryAtRisk'].includes(reason)) ||
        !q.flows.trends?.[100] || !q.flows.trends[1500] ||
        c.reasons.some(r=>r !== 'unsustainable') || !q.reserve?.supply?.drones ||
        !(funds?.localLimit > 0)) return hold('protectObligations');

    // Pledges consume the imperial band first. Never charge them twice.
    const protectedStock = Math.max(ROYAL,c.reserve) + Math.max(IMPERIAL,c.committed);
    const free = Math.floor(Math.min(stored-protectedStock,c.eligible-cap.realmBills-protectedStock,
        funds.localLimit));
    if (!(free > 0)) return hold('protectObligations');
    plan.surplus = surplus(q);
    if (!Number.isFinite(plan.surplus)) return hold('awaitingReview');
    // Draw down over one Bee lifetime, at most one additional income stream.
    plan.draw = Math.min(plan.surplus,Math.max(0,stored-TARGET) / CREEP_LIFE_TIME);
    const limit = room.level === 8 ? CONTROLLER_MAX_UPGRADE_PER_TICK - 1 : Infinity;
    plan.rate = Math.min(limit,plan.surplus * plan.share + plan.draw);
    if (!(plan.rate > 0)) return hold('noSurplus');
    plan.reason = plan.draw ? 'drawDown' : 'accelerate';
    plan.free = free;
    approvals.set(q.name,{reign:record.reign,storage:room.storage,until:tick+scheduler.lifecycleInterval(),
        ledger:JSON.stringify(Memory.bombusCommitments),floor:stored-free,rate:plan.rate,
        credit:previous?.reign === record.reign && previous.until >= tick ? previous.credit : 0});
}

// Bees act before this tick's economic review. Recheck live constraints before
// using the last approval. Unused credit is bounded to one large Worker load.
function open(record,q,room,tick) {
    const auth = approvals.get(q.name);
    if (!auth) return;
    if (q.fiscal?.hold || !record || record.reign !== auth.reign || tick > auth.until || suspended(record) ||
        room.recovering || room.spawnResult || !room.storage || room.storage !== auth.storage ||
        room.storedEnergy <= auth.floor || q.realm.home.hostiles.length ||
        auth.ledger !== JSON.stringify(Memory.bombusCommitments)) {
        approvals.delete(q.name);
        return;
    }
    if (auth.opened === tick) return auth;
    auth.opened = tick;
    auth.credit = Math.min(350,room.storedEnergy-auth.floor,auth.credit+auth.rate);
    return auth;
}

function hire(q,budget) {
    const previous = approvals.get(q.name);
    const plan = q.allocation;
    if (!plan?.rate || !(plan.free > 0)) return;
    let work = 0;
    for (const bee of Object.values(q.colony)) {
        if (!bee.accelerated || bee.role !== 'upgrader') continue;
        if (bee.spawning || !bee.physical) return;
        work += bee.physical.design.parts[WORK] || 0;
    }
    // Allow a quarter of the cycle for travel and refilling. Prefer the
    // smallest single body covering the gap, otherwise the largest that fits.
    const gap = Math.ceil(plan.rate / 0.75) - work;
    if (gap <= 0) return;
    let choice;
    for (let level=1; level<=4; level++) {
        const body = builder.quote('upgrader',level);
        if (body.cost > Math.min(budget,plan.free,plan.rate*CREEP_LIFE_TIME)) break;
        choice = {role:'upgrader',level,assignment:{accelerated:true},reason:'accelerateController'};
        if (body.work >= gap) break;
    }
    return choice;
}

module.exports = {review,open,hire};
