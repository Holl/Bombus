// Consecutive Architect observations only. Never retain a Census or Game object.
const SHORT = 100, LONG = 1500, MIN_SAMPLES = 10;
let previous = new Map(), current = new Map(), lastTick;
const reports = new WeakMap();

function sample(history, gain) {
    const rates = {};
    for (const size of [SHORT, LONG]) {
        const expired = history.count >= size ? history.ring[(history.count - size) % LONG] : 0;
        history[size] = (history[size] || 0) + gain - expired;
        const samples = Math.min(size, history.count + 1);
        rates[size] = {samples, perTick:history[size] / samples};
    }
    history.ring[history.count++ % LONG] = gain;
    return rates;
}

function builtAt(room, site) {
    if (!site.type || !Number.isInteger(site.x) || !Number.isInteger(site.y)) return false;
    const ids = room.byTile[site.x + ',' + site.y] || [];
    return ids.some(id => room.byId[id].kind === 'built' && room.byId[id].record.type === site.type);
}

function assessRoom(room, tick, old, next) {
    const count = room.totals.sites;
    const r = {sites:count, total:0, progress:0, remaining:0, unknown:0,
        byType:{}, byId:Object.create(null), completed:[], disappeared:[],
        gained:null, rates:null, status:'idle', ticksLeft:null, finishTick:null};
    if (!count && !old) {
        r.ticksLeft = 0;
        return r;
    }
    const sites = Object.create(null);
    let gain = 0, continuous = !!old;
    for (const type in room.byType) {
        const group = room.byType[type];
        if (!group.sites) continue;
        const part = r.byType[type] = {sites:group.sites, remaining:0, unknown:group.sites-group.siteIds.length};
        for (const id of group.siteIds) {
            const site = room.byId[id].record;
            const {progress, total, x, y} = site;
            const item = r.byId[id] = {type, x, y, progress, total, remaining:null, gained:null, lastWorked:null};
            if (!Number.isFinite(progress) || !Number.isFinite(total) || total <= 0 ||
                progress < 0 || progress > total) {
                part.unknown++;
                continue;
            }
            item.remaining = total - progress;
            part.remaining += item.remaining;
            r.total += total;
            r.progress += progress;
            r.remaining += item.remaining;
            const prior = old && old.sites[id];
            if (prior) {
                if (prior.total !== total || prior.type !== type || prior.x !== x || prior.y !== y ||
                    progress < prior.progress) {
                    continuous = false;
                } else {
                    item.gained = progress - prior.progress;
                    gain += item.gained;
                    item.lastWorked = item.gained ? tick - 1 : prior.lastWorked;
                    if (Number.isFinite(item.lastWorked) && !(part.lastWorked >= item.lastWorked)) {
                        part.lastWorked = item.lastWorked;
                    }
                }
            }
            sites[id] = {type, x, y, progress, total, lastWorked:item.lastWorked,
                occupied:prior ? prior.occupied : builtAt(room, site)};
        }
        r.unknown += part.unknown;
    }
    if (old) {
        for (const id in old.sites) {
            if (r.byId[id]) continue;
            const site = old.sites[id];
            if (!site.occupied && builtAt(room, site)) {
                r.completed.push(id);
                gain += site.total - site.progress;
            } else r.disappeared.push(id);
        }
    }
    if (r.unknown) {
        r.status = 'incomplete';
        return r;
    }
    if (continuous) r.gained = gain;
    if (!count) {
        r.ticksLeft = 0;
        return r;
    }
    // New work on an unrelated queue must earn its own forecast.
    const shared = continuous && Object.keys(sites).some(id => old.sites[id]);
    const history = shared ? old.history : {count:0, ring:[]};
    next[room.room] = {sites, history};
    if (shared) r.rates = sample(history, gain);
    const recent = r.rates && r.rates[SHORT];
    if (!recent || recent.samples < MIN_SAMPLES) r.status = 'observing';
    else if (!recent.perTick) r.status = recent.samples === SHORT ? 'stalled' : 'waiting';
    else {
        r.status = 'building';
        r.ticksLeft = Math.ceil(r.remaining / recent.perTick);
        r.finishTick = tick + r.ticksLeft;
    }
    return r;
}

function forecast(infrastructure) {
    const {tick, hive, remotes} = infrastructure;
    if (tick !== lastTick) {
        previous = lastTick === tick - 1 ? current : new Map();
        current = new Map();
        lastTick = tick;
    }
    if (reports.has(infrastructure)) return reports.get(infrastructure);
    // A rebuilt snapshot of the same Queen in one tick starts a new baseline.
    const prior = current.has(hive.room) ? null : previous.get(hive.room);
    const rooms = {};
    const summary = {sites:0, remaining:0, unknown:0, ticksLeft:0, finishTick:null};
    const report = {tick, summary, remotes:{}, complete:infrastructure.summary.complete,
        excludedRooms:infrastructure.summary.excludedRooms.slice()};
    function include(room) {
        const r = assessRoom(room, tick, prior && prior[room.room], rooms);
        summary.sites += r.sites;
        summary.remaining += r.remaining;
        summary.unknown += r.unknown;
        if (r.unknown) report.complete = false;
        // Rooms progress concurrently. Never borrow the Hive's rate for a remote.
        if (r.ticksLeft === null) summary.ticksLeft = null;
        else if (summary.ticksLeft !== null) summary.ticksLeft = Math.max(summary.ticksLeft, r.ticksLeft);
        return r;
    }
    report.hive = include(hive);
    for (const name in remotes) {
        const {status, lastSeen, inventory} = remotes[name];
        report.remotes[name] = {status, lastSeen, work:inventory ? include(inventory) : null};
    }
    if (!report.complete) summary.ticksLeft = null;
    if (summary.sites && summary.ticksLeft !== null) summary.finishTick = tick + summary.ticksLeft;
    current.set(hive.room, rooms);
    reports.set(infrastructure, report);
    return report;
}

module.exports = {forecast};
