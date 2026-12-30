// A project may draw from several Queens. Each donor has one named balance.
// Never infer imperial spending from an unexplained drop in Storage.
const {readLedger} = require('empress.treasury');
const {drawn} = require('tools.activity');
const {ROYAL} = require('queen.contribution');
const own = (object,key) => Object.prototype.hasOwnProperty.call(object,key);
const key = (project,home) => 'project/' + home + '/' + project;
const valid = name => typeof name === 'string' && name.length <= 80 && !!name.trim() && name === name.trim();
const units = amount => Number.isSafeInteger(amount) && amount > 0;

// Apply standing instructions even when the Scheduler skips the economic review.
function prepare(census) {
    const ledger = readLedger(Memory.bombusCommitments,census.tick);
    for (const [home,q] of Object.entries(census.queens)) {
        const donor = ledger.donors.get(home);
        const committed = donor?.committed || 0;
        const stored = q.realm.home.storedEnergy || 0;
        const floor = Memory.bombusGovernance?.queens?.[home]?.pledgeFloor ?? ROYAL;
        const free = committed ? Math.max(0,stored - Math.max(ROYAL,floor) - committed) : Infinity;
        const hold = Memory.bombusCampaign === true || !!ledger.invalid.length ||
            !!donor?.invalid.length || !!donor?.expired.length || !free;
        q.fiscal = {committed,hold,free:hold ? 0 : free};
    }
}

// Keep the most recent cost of essential obligations for pre-review actions.
// A shortfall never erases the original agreement.
function review(q,record) {
    const cap = q.imperialCapacity;
    if (!q.fiscal?.committed) delete record.pledgeFloor;
    else if (cap?.tick === Game.time && Number.isSafeInteger(cap.realmBills)) {
        record.pledgeFloor = cap.floor + cap.realmBills;
    }
}

function current() {
    const census = global.bombus?.census;
    return census?.tick === Game.time ? census : undefined;
}

function available(census,home,donor) {
    const cap = census?.queens[home]?.imperialCapacity;
    const original = census?.treasury?.byQueen[home];
    if (!original || census.treasury.tick !== Game.time || cap?.tick !== Game.time ||
        cap.status !== 'available' || cap.review || !units(cap.offer) || !units(cap.unpledged) ||
        donor?.invalid.length || donor?.expired.length || census.queens[home].spawnAttempts?.some(a=>a.code === OK)) return 0;
    // Subtract new reservations immediately. Releasing or spending one never
    // creates extra authority until the next economic assessment.
    const newlyReserved = (donor?.committed || 0) + (donor?.spent || 0) + (donor?.released || 0)
        - original.committed - original.spent - original.released;
    const outgoing = drawn(Game.rooms?.[home]?.storage);
    return Math.max(0,Math.min(cap.offer,cap.unpledged - outgoing) - Math.max(0,newlyReserved));
}

function commit(project,home,amount) {
    if (!valid(project) || !valid(home) || !units(amount)) return 'Invalid project, Queen or energy amount.';
    const census = current();
    if (!census || !own(census.queens,home)) return 'No current Queen.';
    const ledger = readLedger(Memory.bombusCommitments,Game.time);
    if (ledger.invalid.length) return 'Ledger requires review.';
    const id = key(project,home);
    const entries = Memory.bombusCommitments || {};
    // The requested amount is a lifetime ceiling. Repeating a command is safe.
    const prior = balance(project,home);
    if (own(entries,id) && !prior) return 'Ledger requires review.';
    const increase = amount - (prior?.amount || 0);
    if (increase <= 0) return 'Project already funded to this amount or higher.';
    const limit = available(census,home,ledger.donors.get(home));
    if (!(limit >= increase)) return 'Unavailable. Current offer ' + limit + '.';
    const cap = census.queens[home].imperialCapacity;
    const record = Memory.bombusGovernance?.queens?.[home];
    if (!record || record.status !== 'active') return 'No active reign.';
    if (prior) {
        prior.amount = amount;
        prior.allocated += increase;
    } else entries[id] = {project,queen:home,amount,allocated:amount,spent:0,released:0,created:Game.time};
    Memory.bombusCommitments = entries;
    record.pledgeFloor = cap.floor + cap.realmBills;
    return 'Committed ' + increase + ' from ' + home + ' to ' + project + '.';
}

function balance(project,home) {
    const entry = Memory.bombusCommitments?.[key(project,home)];
    if (!entry || !units(entry.amount) || entry.project !== project || entry.queen !== home ||
        ![entry.allocated,entry.spent,entry.released].every(n=>Number.isSafeInteger(n) && n >= 0) ||
        entry.allocated + entry.spent + entry.released !== entry.amount) return;
    return entry;
}

function release(project,home,amount) {
    const entry = balance(project,home);
    if (!entry) return 'No matching project balance.';
    if (amount === undefined) amount = entry.allocated;
    if (!units(amount) || amount > entry.allocated) return 'Invalid release.';
    entry.allocated -= amount;
    entry.released += amount;
    return 'Released ' + amount + ' to ' + home + '.';
}

// External executors report cumulative confirmed expenditure, making a
// repeated receipt harmless. This operation does not move any energy.
function recordSpent(project,home,total) {
    const entry = balance(project,home);
    if (!entry || !units(total) || total < entry.spent || total > entry.spent + entry.allocated) {
        return 'Invalid expenditure.';
    }
    entry.allocated -= total - entry.spent;
    entry.spent = total;
    return 'Recorded ' + total + ' spent by ' + home + ' on ' + project + '.';
}

function campaign(active) {
    if (typeof active !== 'boolean') return 'Expected true or false.';
    Memory.bombusCampaign = active;
    return active ? 'Discretionary development suspended.' : 'Discretionary development permitted.';
}

function treasury() {
    const census = current();
    const {donors,invalid} = readLedger(Memory.bombusCommitments,Game.time);
    const names = new Set([...Object.keys(census?.queens || {}),...donors.keys()]);
    const lines = [], projects = [];
    let free = 0, committed = 0, spent = 0, released = 0;
    for (const home of names) {
        const donor = donors.get(home);
        const cap = census?.queens[home]?.imperialCapacity;
        const offer = invalid.length ? 0 : available(census,home,donor);
        const pledged = donor?.committed || 0;
        const stored = census?.queens[home]?.realm.home.storedEnergy;
        const floor = Memory.bombusGovernance?.queens?.[home]?.pledgeFloor ?? ROYAL;
        const gap = Math.max(0,pledged - Math.max(0,(stored || 0) - floor),
            (cap?.backingGap || 0) - Math.max(0,(cap?.committed || 0) - pledged));
        free += offer;
        committed += pledged;
        spent += donor?.spent || 0;
        released += donor?.released || 0;
        lines.push(home + ' · Storage ' + (stored ?? '?') + ' · available ' + offer + ' · committed ' + pledged +
            (gap ? ' · shortfall ' + gap : '') +
            (donor?.invalid.length || donor?.expired.length || cap?.review ? ' · review' :
                !cap || cap.status === 'unknown' ? ' · awaiting assessment' : ''));
        if (cap?.reasons?.length && !offer) lines.push('  ' + cap.reasons.join(', '));
        for (const item of donor?.outstanding || []) {
            const entry = Memory.bombusCommitments[item.id];
            const name = typeof entry.project === 'string' ? entry.project : item.id;
            projects.push(name + ' · ' + home + ' · remaining ' + item.remaining +
                ' · spent ' + (entry.spent || 0) + ' · released ' + (entry.released || 0));
        }
    }
    return ['Imperial Treasury · Tick ' + Game.time + (Memory.bombusCampaign ? ' · campaign hold' : ''),
        'Available ' + free + ' · committed ' + committed + ' · spent ' + spent + ' · released ' + released,
        ...(invalid.length ? ['Invalid ledger · review required'] : []),...lines,...projects].join('\n');
}

module.exports = {prepare,review,balance,recordSpent,commands:{treasury,commit,release,recordSpent,campaign}};
