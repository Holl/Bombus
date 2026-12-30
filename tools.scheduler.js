// Intervals in ticks. Null defers routine work until the reserve recovers.
// The last column caps total CPU admitted for optional work, including core costs.
const policy = [
    {mode:'abundant',   floor:9000, empress:1,    economist:1, workforce:1, logistics:1,  lifecycle:1,   season:25,  activity:1,    budget:1.5},
    {mode:'healthy',    floor:7000, empress:10,   economist:1, workforce:1, logistics:1,  lifecycle:5,   season:25,  activity:1,    budget:1},
    {mode:'conserving', floor:4000, empress:50,   economist:1, workforce:1, logistics:1,  lifecycle:25,  season:50,  activity:1,    budget:0.90},
    {mode:'restricted', floor:1000, empress:100,  economist:10, workforce:10, logistics:10, lifecycle:50,  season:100, activity:1,    budget:0.80},
    {mode:'critical',   floor:0,    empress:null, economist:25, workforce:25, logistics:25, lifecycle:100, season:100, activity:null, budget:0.70}
];

const alpha = 0.1; // Newest sample weight in each exponential moving average.
const blend = (old, sample) => Number.isFinite(old) ? old + alpha * (sample - old) : sample;
let state;
let history = new Map();
let averages = {};
let lastTick;

function begin() {
    const cpu = Game.cpu;
    const prior = Memory.bombusStats;
    const continuous = prior && prior.tick === Game.time - 1;
    if (!continuous || lastTick !== Game.time - 1) {
        history = new Map();
        averages = {};
    }
    const limit = cpu.limit > 0 ? cpu.limit : null;
    const tickLimit = cpu.tickLimit > 0 ? cpu.tickLimit : null;
    const bucket = Number.isFinite(cpu.bucket) ? cpu.bucket : null;
    const trend = continuous && bucket !== null && Number.isFinite(prior.bucket)
        ? blend(prior.bucketTrend, bucket - prior.bucket) : null;
    const average = continuous ? prior.averageCpu : null;
    let level = policy.findIndex(row => bucket === null || bucket >= row.floor);
    if (level < 0) level = policy.length - 1;
    // Pressure can slow planning early. Recovery never overrides a low reserve.
    if (limit && (average > limit * 1.05 || trend < -limit * 0.05)) {
        level = Math.min(policy.length - 1, level + 1);
    }
    const row = policy[level];
    const ceiling = Math.min(tickLimit ? tickLimit * 0.9 : Infinity,
        limit ? limit * row.budget : Infinity);
    const report = {
        tick:Game.time, mode:row.mode, limit, tickLimit, bucket, bucketTrend:trend,
        budget:Number.isFinite(ceiling) ? ceiling : null, systems:{}, tasks:{}
    };
    state = {report, row, ceiling, average, pending:[], frame:null, seen:new Set()};
    global.bombus = global.bombus || {};
    global.bombus.scheduler = report;
}

// Exclusive CPU. A nested measurement is subtracted from its parent's time.
function measure(system, action) {
    if (!state) return action();
    const frame = {parent:state.frame, nested:0};
    state.frame = frame;
    const start = Game.cpu.getUsed();
    try {
        return action();
    } finally {
        const elapsed = Math.max(0, Game.cpu.getUsed() - start);
        state.frame = frame.parent;
        if (frame.parent) frame.parent.nested += elapsed;
        const systems = state.report.systems;
        const entry = systems[system] || (systems[system] = {cpu:0, calls:0});
        entry.cpu += Math.max(0, elapsed - frame.nested);
        entry.calls++;
    }
}

// Only queue current-tick closures. Standalone Census callers need no scheduler.
function afterCore(action) {
    if (!state) return action();
    state.pending.push(action);
}

function drain() {
    const pending = state.pending;
    // Rotate the first Queen so a tight budget does not always favor the same room.
    for (let i = 0; i < pending.length; i++) pending[(i + Game.time) % pending.length]();
    pending.length = 0;
}

// Action returns false on a guarded error. Never mark failed work as fresh.
function run(task, owner, action, {urgent = false, ready = true} = {}) {
    if (!state) return ready && action();
    const key = owner ? owner + '/' + task : task;
    // Advisory tasks depend on fresh reports, including retries.
    const interval = ['infrastructure','defensiveCapabilities','readiness','sustain','survival','exposure',
        'maintenance','construction','availability','investments','routes','transport','diagnosis','staffing',
        'forecast','reserve','treasury','independence','economicHealth','resilience','threatSeverity',
        'developmentPotential','imperialCapacity','assessment','concerns','contention','protections','deliberation','capacitySummary'].includes(task) ? 1 : state.row[task];
    if (interval === undefined) throw new Error('Unknown scheduled task ' + task);
    const old = history.get(key) || {};
    const age = old.tick === undefined ? null : Game.time - old.tick;
    const info = {interval, age, urgent};
    state.report.tasks[key] = info;
    state.seen.add(key);
    if (!ready) {
        info.status = 'dependency';
        return false;
    }
    if (!urgent && (interval === null || (age !== null && age < interval))) {
        info.status = interval === null ? 'paused' : 'notDue';
        return false;
    }
    // Imperial orders still precede Queen actions. Protect time for the work to come.
    let reserve = 0;
    if (task === 'empress' && state.report.limit) {
        // System timings are exclusive, so include the Queen's children.
        for (const phase of ['queens','spawning','bees','architect','captain']) {
            reserve += averages[phase] || 0;
        }
        reserve = Math.max(state.report.limit * 0.5, reserve);
    }
    const used = Game.cpu.getUsed();
    const estimate = old.cost || 0;
    info.estimatedCpu = estimate;
    if (used + estimate + reserve >= state.ceiling) {
        info.status = 'budget';
        return false;
    }
    const success = measure(task, action) !== false;
    const cost = Math.max(0, Game.cpu.getUsed() - used);
    history.set(key, {tick:success ? Game.time : old.tick, cost:blend(old.cost, cost)});
    info.cpu = cost;
    info.status = success ? 'ran' : 'failed';
    if (success) info.age = 0;
    return success;
}

function finish() {
    const {report, average, seen} = state;
    state = null;
    lastTick = Game.time;
    for (const key of history.keys()) if (!seen.has(key)) history.delete(key);
    let measured = 0;
    for (const name in report.systems) {
        const entry = report.systems[name];
        measured += entry.cpu;
        entry.average = averages[name] = blend(averages[name], entry.cpu);
    }
    const cpu = Game.cpu.getUsed();
    const averageCpu = blend(average, cpu);
    const {tick, bucket, mode, bucketTrend, limit} = report;
    const ticksUntilEmpty = bucketTrend < 0 ? Math.ceil(bucket / -bucketTrend) : null;
    Object.assign(report, {cpu, averageCpu, ticksUntilEmpty, unprofiled:Math.max(0, cpu - measured)});
    // Only a fixed-size summary crosses runtime resets.
    Memory.bombusStats = {tick, cpu, bucket, mode, limit, averageCpu, bucketTrend, ticksUntilEmpty};
    return report;
}

const lifecycleInterval = () => state ? state.row.lifecycle : policy[0].lifecycle;
const seasonInterval = () => state ? state.row.season : policy[0].season;
module.exports = {begin, measure, run, afterCore, drain, finish, seasonInterval, lifecycleInterval};
