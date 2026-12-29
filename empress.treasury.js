// A read-only energy report. All amounts remain at their Queen of origin.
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

module.exports = {summarize};
