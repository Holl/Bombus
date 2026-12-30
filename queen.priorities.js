// A priority describes the outcome the Queen wants to protect. Resource tags
// describe possible competition and never reserve energy, Bees or Spawn time.
const categories = Object.freeze(['survival','imperial','continuity','stability','development','prosperity']);
const urgency = ['critical','high','moderate','low'];
const resources = ['energy','spawn','workforce','infrastructure','time'];
const states = ['active','deferred','satisfied','withdrawn'];
const code = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const time = value => Number.isSafeInteger(value) && value >= 0;

function list(values, valid) {
    if (!Array.isArray(values) || !values.length || values.length > 12 || !values.every(valid)) {
        throw new Error('Invalid priority reasons or resources');
    }
    return [...new Set(values)];
}

// Stable identity across escalation, changing deadlines and runtime reloads.
// A source and a structure in the same room must remain separate subjects.
function candidate(proposal) {
    const {objective,category,urgency:level,subject,deadline = null} = proposal;
    if (!code(objective) || !categories.includes(category) || !urgency.includes(level) ||
        !subject || !code(subject.room) || (deadline !== null && !time(deadline))) {
        throw new Error('Invalid priority proposal');
    }
    const target = {room:subject.room};
    let id = objective + '/' + target.room;
    const keys = Object.keys(subject).filter(key => key !== 'room');
    if (keys.length > 1) throw new Error('Ambiguous priority subject');
    if (keys.length) {
        const key = keys[0];
        const valid = key === 'bee' ? typeof subject.bee === 'string' && subject.bee.length > 0 &&
            subject.bee.length <= 100 : ['source','asset'].includes(key) && code(subject[key]);
        if (!valid) {
            throw new Error('Invalid priority subject');
        }
        target[key] = subject[key];
        id += '/' + key + '=' + subject[key];
    }
    return {
        id,objective,subject:target,category,urgency:level,
        reasons:list(proposal.reasons,code),
        resources:list(proposal.resources,value => resources.includes(value)),
        deadline
    };
}

function review(record, proposal, tick) {
    if (!record || record.status !== 'active' || !time(tick) || record.lastSeen !== tick) {
        throw new Error('Priority review requires a current Queen');
    }
    const proposed = candidate(proposal);
    const entries = record.priorities;
    const index = entries.findIndex(p => p && p.id === proposed.id);
    const old = entries[index];
    if (old && (!['active','deferred'].includes(old.status) || old.lastReviewed > tick)) {
        throw new Error('Cannot overwrite closed or newer priority');
    }
    const entry = {
        ...proposed,
        established:old ? old.established : tick,lastReviewed:tick,
        status:old ? old.status : 'active'
    };
    if (index === -1) entries.push(entry);
    else entries[index] = entry;
    return entry;
}

// Presumptive order for display. Category alone never grants authority.
function compare(a,b) {
    const left = categories.indexOf(a.category), right = categories.indexOf(b.category);
    return states.indexOf(a.status) - states.indexOf(b.status) ||
        left - right ||
        urgency.indexOf(a.urgency) - urgency.indexOf(b.urgency) ||
        (a.deadline === null ? Infinity : a.deadline) - (b.deadline === null ? Infinity : b.deadline) ||
        (a.established || 0) - (b.established || 0) || a.id.localeCompare(b.id);
}

function ranked(record) {
    return record.priorities.filter(p => p && states.includes(p.status) &&
        categories.includes(p.category) && urgency.includes(p.urgency) &&
        typeof p.id === 'string' && p.subject && Array.isArray(p.reasons) &&
        Array.isArray(p.resources)).sort(compare);
}

module.exports = {categories,candidate,review,ranked,compare};
