// A second view of the Economist's expenditure. Never debit energy here.
function empty() {
    return {shots:0, heals:0, repairs:0, attackEnergy:0, healEnergy:0, repairEnergy:0,
        energy:0, nominalDamage:0, unknownDamage:0, unassignedShots:0};
}

function account(cost, event, assigned) {
    if (event.event === EVENT_ATTACK) {
        cost.shots++;
        cost.attackEnergy += TOWER_ENERGY_COST;
        if (!assigned) cost.unassignedShots++;
        const damage = event.data && event.data.damage;
        if (Number.isFinite(damage)) cost.nominalDamage += damage;
        else cost.unknownDamage++;
    } else if (event.event === EVENT_HEAL) {
        cost.heals++;
        cost.healEnergy += TOWER_ENERGY_COST;
    } else if (event.event === EVENT_REPAIR) {
        cost.repairs++;
        const amount = event.data && event.data.energySpent;
        cost.repairEnergy += Number.isFinite(amount) ? amount : TOWER_ENERGY_COST;
    }
    cost.energy = cost.attackEnergy + cost.healEnergy + cost.repairEnergy;
}

function summarize(action, previous, retention) {
    if (!action || action.status === 'unobserved') return null;
    if (action.status === 'noContacts') {
        return previous && action.tick - previous.last < retention ? previous : null;
    }
    const totals = empty();
    for (const key in totals) totals[key] = (previous ? previous.totals[key] : 0) + action.cost[key];
    const observedTicks = (previous ? previous.observedTicks : 0) + 1;
    const first = previous ? previous.first : action.tick;
    return {first,last:action.tick,observedTicks,totals,
        perContactTick:totals.energy/observedTicks,
        perElapsedTick:totals.energy/(action.tick-first+1)};
}

// Use one HP comparison for the entire volley, regardless of tower count.
function measure(action, prior, records, present, tick) {
    const destroyed = new Set(action.destroyed);
    const fired = new Set();
    for (const r of records.values()) {
        if (r.effectiveness) r.effectiveness = {...r.effectiveness};
    }
    for (const shot of action.shots) {
        const id = shot.target;
        const r = records.get(id);
        const before = prior.records.get(id);
        const e = r.effectiveness || (r.effectiveness = {first:action.tick,initialHits:before.hits,
            shots:0,energy:0,nominalDamage:0,unknownDamage:0,volleyTicks:0,
            visitEnergy:0,
            observedHealing:0,otherAttacks:0,returns:0});
        if (!before.visitShots) {
            e.visitInitialHits = before.hits;
            e.visitEnergy = 0;
        }
        if (!fired.has(id)) {
            e.volleyTicks++;
            fired.add(id);
        }
        e.shots++;
        e.energy += TOWER_ENERGY_COST;
        e.visitEnergy += TOWER_ENERGY_COST;
        if (Number.isFinite(shot.damage)) e.nominalDamage += shot.damage;
        else e.unknownDamage++;
        e.lastShot = action.tick;
    }
    for (const heal of action.heals) {
        const e = records.get(heal.target).effectiveness;
        if (e && Number.isFinite(heal.amount)) e.observedHealing += heal.amount;
    }
    for (const id of action.otherHits) {
        const e = records.get(id).effectiveness;
        if (e) e.otherAttacks++;
    }
    for (const [id,r] of records) {
        const e = r.effectiveness;
        if (!e) continue;
        const before = prior.records.get(id);
        if (destroyed.has(id)) e.destroyedAt = action.tick;
        const visible = present.has(id);
        e.status = visible ? 'visible' : e.destroyedAt !== undefined ? 'destroyed' : 'absent';
        const comparable = visible && Number.isFinite(r.hits) && Number.isFinite(e.initialHits);
        e.netLoss = comparable ? e.initialHits-r.hits : null;
        e.lossPerEnergy = comparable ? e.netLoss/e.energy : null;
        if (fired.has(id)) {
            e.lastVolleyLoss = comparable && Number.isFinite(before.hits) ? before.hits-r.hits : null;
        }
        if (visible && !prior.present.has(id) && before.visitShots) {
            e.returns++;
            e.lastReturn = {tick,netLoss:e.netLoss,visitEnergy:e.visitEnergy,
                retainedLoss:comparable && Number.isFinite(e.visitInitialHits) ? e.visitInitialHits-r.hits : null,
                changeSinceLastSeen:comparable && Number.isFinite(before.hits) ? r.hits-before.hits : null};
        }
    }
}

module.exports = {empty,account,summarize,measure};
