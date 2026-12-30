// One tick of observed stock. Location and custody do not imply availability.
function balance() {
    return {
        spawn:0, storage:0, terminal:0, container:0, tower:0, link:0, other:0,
        dropped:0, tombstone:0, ruin:0, cargo:0, total:0
    };
}

function add(stock, resource, category, amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const row = stock[resource] || (stock[resource] = balance());
    row[category] += amount;
    row.total += amount;
}

function inventory(snapshot, tick) {
    const {home, remotes} = snapshot.realm;
    const resources = {energy:balance()};
    const rooms = {};
    const cargoByRoom = {};
    const excludedRooms = {};
    const missingCargo = [];
    const salvageIds = [];

    function observe(room, local) {
        const stock = {energy:balance()};
        rooms[room.name] = stock;
        function record(resource, category, amount) {
            add(stock, resource, category, amount);
            add(resources, resource, category, amount);
        }
        // The room pool already includes active spawns and extensions.
        if (local) record('energy', 'spawn', room.energyNow);
        for (const asset of room.assets) {
            const type = asset.type;
            if (type === STRUCTURE_SPAWN || type === STRUCTURE_EXTENSION) continue;
            if (!asset.my && type !== STRUCTURE_CONTAINER) continue;
            const category = type === STRUCTURE_CONTAINER ? 'container' :
                type === STRUCTURE_TOWER ? 'tower' :
                ['storage','terminal','link'].includes(type) ? type : 'other';
            record('energy', category, asset.energy);
            for (const key in asset.goods) record(key, category, asset.goods[key]);
        }
        for (const drop of room.drops) record(drop.resource, 'dropped', drop.amount);
        // Salvage scans are only paid for on scheduled ticks in included rooms.
        const live = Game.rooms[room.name];
        for (const [kind, category] of [[FIND_TOMBSTONES,'tombstone'], [FIND_RUINS,'ruin']]) {
            for (const object of live.find(kind)) {
                salvageIds.push(object.id);
                for (const key in object.store) record(key, category, object.store[key]);
            }
        }
    }

    observe(home, true);
    for (const name in remotes) {
        const route = remotes[name];
        if (route.conflict) excludedRooms[name] = 'conflict';
        else if (!route.observation.visible) excludedRooms[name] = 'unseen';
        else if (route.observation.owner) excludedRooms[name] = 'owned';
        else observe(route.observation, false);
    }

    // Cargo follows Colony membership even when a Bee crosses another Realm.
    for (const name in snapshot.colony) {
        const bee = snapshot.colony[name];
        if (!Number.isFinite(bee.energy)) missingCargo.push(name);
        const location = bee.room || 'unknown';
        const cargo = cargoByRoom[location] || (cargoByRoom[location] = {energy:0});
        function carry(key, amount) {
            if (!Number.isFinite(amount) || amount <= 0) return;
            cargo[key] = (cargo[key] || 0) + amount;
            add(resources, key, 'cargo', amount);
        }
        carry('energy', bee.energy);
        for (const key in bee.goods) carry(key, bee.goods[key]);
    }
    const spawn = {available:home.energyNow, capacity:home.energyMax,
        deficit:Math.max(0, home.energyMax - home.energyNow)};
    return {tick, spawn, salvageIds, resources, rooms, cargoByRoom, excludedRooms, missingCargo,
        complete:!missingCargo.length && !Object.keys(excludedRooms).length};
}

// Use the Architect's net investment margin. It already protects the
// replacement queue, repairs, construction, refills, reserves and pledges.
function fundingCapacity(q,items,current) {
    const plan = current(q.investments);
    const f = plan && plan.funding;
    const capacity = current(q.imperialCapacity);
    const economy = current(q.economicHealth);
    const baseline = current(q.resilience);
    const gapIn = baseline && baseline.baseline && baseline.baseline.firstGapIn;
    const unpriced = [];
    const replacements = new Set();
    let extra = 0;
    for (const p of items) {
        if (p.category === 'development') {
            const d = current(q.developmentPotential);
            const best = d && d.status === 'ready' && d.best;
            if (best && best.room === p.subject.room && (best.source || null) === (p.subject.source || null) &&
                p.reasons.includes(best.type + 'Opportunity') && Number.isSafeInteger(best.energy) && best.energy >= 0) {
                extra += best.energy;
            } else unpriced.push(p.id);
        } else if (p.objective === 'preserveEssentialService') {
            replacements.add(p.subject.bee);
        } else if (!['restoreProtectedReserves','sustainOperatingBudget','secureImperialPledges',
            'preserveEssentialInfrastructure'].includes(p.objective)) {
            // No proposed body, defensive action or controller allocation yet.
            unpriced.push(p.id);
        }
    }
    // Only compare jobs due now with the immediately usable energy pool.
    // Their costs are already part of homeObligations.
    let dueNow = 0;
    const forecast = current(q.forecast);
    if (forecast && replacements.size) {
        for (const job of forecast.deadlines) {
            if (!replacements.delete(job.name)) continue;
            if (job.dueIn === 0) dueNow += job.cost;
            if (!replacements.size) break;
        }
    }
    const inventory = current(q.inventory);
    const ready = inventory && inventory.spawn && inventory.spawn.available;
    const refill = Number.isFinite(ready) ? Math.max(0,dueNow - ready) : null;
    const known = f && Number.isFinite(f.margin) && [f.eligible,f.protectedReserve,f.homeObligations,
        f.committed,f.remoteWork,f.remoteRepairs,f.rampartSurvival].every(Number.isFinite);
    const after = known ? f.margin - extra : null;
    // The investment margin caps movable energy and can floor a deficit at
    // zero. Recover the signed stock balance separately, never sum the gaps.
    const balance = known ? f.eligible - f.protectedReserve - f.homeObligations - f.committed -
        f.remoteWork - f.remoteRepairs - f.rampartSurvival - (f.optionalWork || 0) - extra : null;
    const backing = capacity && capacity.backingGap;
    const funding = economy && economy.funding;
    const projected = funding && funding.projected;
    const windows = [100,500,1500];
    const firstWindow = projected && windows.find(n => Number.isFinite(projected[n]) && projected[n] < extra);
    const facts = {extra,unpriced,after,balance,dueNow,refill,belowTargetAt:firstWindow || null,margin:known ? f.margin : null,
        backingGap:Number.isFinite(backing) ? backing : null,
        unfundedIn:Number.isFinite(gapIn) ? gapIn : null,
        belowTargetIn:funding && Number.isFinite(funding.firstDeadlineGapIn) ? funding.firstDeadlineGapIn : null};
    function answer(status,reason) { return {status,reason,...facts}; }
    if (refill > 0) return answer('shortfall','spawnRefillNeededNow');
    if (facts.unfundedIn !== null) return answer('shortfall','scheduledCostsUnfunded');
    if (backing > 0) return answer('shortfall','pledgeBackingGap');
    if (known && balance < 0) return answer('shortfall','protectedStockShortfall');
    if (known && after < 0) return answer('shortfall','insufficientMovableEnergy');
    if (facts.belowTargetIn !== null) return answer('atRisk','replacementCutsIntoReserve');
    if (firstWindow) return answer('atRisk','projectedReserveGap');
    if (replacements.size || (dueNow > 0 && refill === null) || !known ||
        !projected || !windows.every(n => Number.isFinite(projected[n])) ||
        funding.firstDeadlineGapIn !== null || !baseline || !baseline.baseline || gapIn !== null ||
        (f.committed > 0 && !Number.isFinite(backing))) return answer('unknown','incompleteFunding');
    if (f.holds && f.holds.includes('spawnPending')) return answer('unknown','pendingSpawnCost');
    if (unpriced.length) return answer('unknown','unpricedOptions');
    return answer('covered','withinCurrentMargin');
}

module.exports = {inventory,fundingCapacity};
