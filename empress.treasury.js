// All balances stay at the donor Hive. Reports never mutate the ledger.
const contribution = require('queen.contribution');
const horizon = 1500;
const units = n => Number.isSafeInteger(n) && n >= 0;

function account() {
    return {committed:0, allocated:0, spent:0, released:0, outstanding:[], expired:[], invalid:[]};
}

// One record per pledge ID. Allocation partitions the outstanding balance.
// Expiry signals review. Never silently free an unresolved project allocation.
function readLedger(records, tick) {
    const donors = new Map();
    const invalid = [];
    if (records === undefined) return {donors, invalid};
    if (!records || typeof records !== 'object' || Array.isArray(records)) {
        return {donors, invalid:['ledger']};
    }
    for (const [id, entry] of Object.entries(records)) {
        if (!entry || typeof entry.queen !== 'string' || !entry.queen.trim()) {
            invalid.push(id);
            continue;
        }
        const {queen, amount, allocated=0, spent=0, released=0, expiresAt} = entry;
        if (!donors.has(queen)) donors.set(queen, account());
        const donor = donors.get(queen);
        if (![amount, allocated, spent, released].every(units) ||
            allocated + spent + released > amount ||
            (expiresAt !== undefined && !units(expiresAt))) {
            donor.invalid.push(id);
            continue;
        }
        const remaining = amount - spent - released;
        donor.committed += remaining;
        donor.allocated += allocated;
        donor.spent += spent;
        donor.released += released;
        if (remaining) donor.outstanding.push({id, remaining, allocated, expiresAt});
        if (remaining && expiresAt <= tick) donor.expired.push(id);
    }
    return {donors, invalid};
}

function summarize(census, empire, records) {
    const {tick, queens} = census;
    const {donors, invalid} = readLedger(records, tick);
    const names = new Set([...empire.empireObject.queens, ...donors.keys()]);
    const byQueen = Object.create(null);
    const totals = {offer:0, committed:0, allocated:0, unallocated:0, confirmedFree:0,
        spent:0, released:0};
    const review = [];
    const missing = [];
    for (const name of names) {
        const queen = Object.prototype.hasOwnProperty.call(queens, name) ? queens[name] : null;
        const entry = contribution.assess(queen, empire.queenObject[name], donors.get(name) || account(),
            invalid.length > 0, tick, horizon);
        if (queen) queen.contribution = entry;
        byQueen[name] = entry;
        if (entry.review || entry.invalid.length) review.push(name);
        if (entry.local === undefined) missing.push(name);
        for (const key in totals) totals[key] += entry[key];
    }
    return {tick, horizon, totals, byQueen, missing, review, invalid};
}

// Keep the ledger and the final operational assessment distinct. Include
// unresolved donors even when a Queen has disappeared or missed this tick.
function summarizeCapacity({tick,treasury,queens}) {
    if (treasury.tick !== tick) return null;
    const totals = {offer:0,confirmedFree:0,committed:treasury.totals.committed,
        allocated:treasury.totals.allocated,unallocated:treasury.totals.unallocated};
    const byQueen = Object.create(null), missing = [], review = [], spareSpawns = [];
    for (const name in treasury.byQueen) {
        const ledger = treasury.byQueen[name];
        const entry = queens[name] && queens[name].imperialCapacity;
        const current = entry && entry.tick === tick;
        const known = current && entry.status !== 'unknown';
        if (!known) missing.push(name);
        if (ledger.review || ledger.invalid.length || (ledger.committed && !known) ||
            (current && entry.review)) review.push(name);
        byQueen[name] = {status:current ? entry.status : 'missing',committed:ledger.committed,
            localShortfall:current ? entry.localShortfall : null,
            offer:known ? entry.offer : 0,confirmedFree:known ? entry.confirmedFree : 0};
        if (!known) continue;
        totals.offer += entry.offer;
        totals.confirmedFree += entry.confirmedFree;
        if (entry.spareSpawn) spareSpawns.push(name);
    }
    return {tick,totals,byQueen,missing,review,spareSpawns,invalid:treasury.invalid};
}

module.exports = {summarize,summarizeCapacity,readLedger};
