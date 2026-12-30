// Queen-level safeguards. All observations and independent combat scenarios
// come from Security. This review never selects a target or spends energy.
function assess(q,tick) {
    const current = r => r && r.tick === tick ? r : null;
    const security = current(q.security);
    const threat = current(q.threatSeverity);
    if (!security || !threat || !threat.rooms || !threat.rooms[q.name]) return null;
    const defense = current(security.defense);
    const readiness = current(security.readiness);
    const sustain = current(security.sustain);
    const reserve = current(q.reserve);
    const health = current(q.economicHealth);
    const risks = new Set(), warnings = new Set();
    const details = {rooms:{},complete:threat.complete === true};
    for (const name in threat.rooms) {
        const home = name === q.name;
        const local = threat.rooms[name];
        const presence = home ? security.hive : security.remotes[name];
        const credible = local.status === 'serious' || local.status === 'critical';
        const room = details.rooms[name] = {threat:local.status,protectResponse:false,reviewFire:false};
        if (credible) risks.add(home ? 'hiveUnderThreat' : 'remoteUnderThreat');
        if (!presence || presence.status === 'unknown' || local.status === 'unknown') {
            details.complete = false;
            continue;
        }
        const forces = defense && (home ? defense.hive :
            defense.remotes[name] && defense.remotes[name].capabilities);
        const readinessRoom = readiness && (home ? readiness.hive :
            readiness.remotes[name] && readiness.remotes[name].readiness);
        const towers = forces && forces.towers;
        const battery = readinessRoom && readinessRoom.battery;
        const forecast = sustain && (home ? sustain.hive :
            sustain.remotes[name] && sustain.remotes[name].contacts);
        const armed = forces && (forces.bees.attack > 0 || forces.bees.rangedAttack > 0);
        room.armedBees = forces ? armed : null;
        room.safeModeTicks = forces && forces.safeMode ? forces.safeMode.remaining : null;
        const contacts = presence.contacts;
        // Historical drain signals alone warrant review, not a firing requirement.
        room.protectResponse = credible && local.findings.some(f =>
            f.reason !== 'possibleTowerDrain' && f.reason !== 'presence');
        if (contacts.some(c => !c.capabilities || c.kind === 'powerCreep')) details.complete = false;
        const dangerous = contacts.some(c => c.capabilities && !c.capabilities.spawning &&
            (c.capabilities.attack || c.capabilities.rangedAttack || c.capabilities.dismantle || c.capabilities.claim));
        if (dangerous) {
            room.protectResponse = true;
            if (!credible) warnings.add('armedContact');
        }

        // Count the earliest warning once. Independent forecasts can each
        // assume exclusive use of all available Tower actions.
        let signals, returns;
        if (presence.tactics && presence.tactics.length) {
            signals = new Map();
            for (const signal of presence.tactics) {
                if (signal.type === 'possibleTowerDrain') signals.set(signal.id,signal);
            }
        }
        if (signals && signals.size) {
            returns = new Map();
            for (const collection of [contacts,presence.recent || []]) {
                for (const c of collection) {
                    const last = c.effectiveness && c.effectiveness.lastReturn;
                    if (last && signals.has(c.id) && last.tick === signals.get(c.id).last) returns.set(c.id,last);
                }
            }
        }
        for (const f of local.findings) {
            if ((f.reason === 'projectedLoss' || f.reason === 'projectedBreach') && Number.isFinite(f.inTicks)) {
                if (!room.first || f.inTicks < room.first.inTicks) {
                    room.first = {id:f.id,event:f.reason,inTicks:f.inTicks,
                        supportModeled:f.supportModeled,supportedIn:f.supportedIn};
                }
                if (f.supportModeled && (f.supportedIn === null || f.supportedIn > f.inTicks)) {
                    risks.add('supportDelaysOrPreventsLoss');
                }
            }
            if (f.reason !== 'possibleTowerDrain') continue;
            const signal = signals && signals.get(f.id);
            if (!signal) continue;
            const projection = forecast && forecast[f.id];
            const known = projection && projection.status === 'projected' && !projection.incompleteSupport;
            const last = returns.get(f.id);
            const drain = {id:f.id,confidence:signal.confidence,returns:signal.returns,
                healthierReturns:signal.healthierReturns,energy:signal.energy,
                retainedLoss:last && Number.isFinite(last.retainedLoss) ? last.retainedLoss : null,
                outcome:known ? projection.supported.outcome : 'unknown'};
            if (!room.drains) room.drains = [];
            room.drains.push(drain);
            if (signal.energy > 0) {
                room.reviewFire = true;
                warnings.add('possibleTowerDrain');
                if (drain.retainedLoss !== null && drain.retainedLoss <= 0) warnings.add('noDamageRetainedOnReturn');
                if (health && ['strained','deficit'].includes(health.status)) risks.add('drainUnderEconomicPressure');
            }
        }
        if (room.first) room.protectResponse = true;
        if (presence.engagement && (contacts.length || room.reviewFire)) {
            const e = presence.engagement;
            room.spending = {first:e.first,last:e.last,attackEnergy:e.totals.attackEnergy,
                perElapsedTick:e.perElapsedTick};
        }

        if (!towers || !towers.complete || !battery || forces.bees.unassessed) {
            details.complete = false;
            continue;
        }
        room.ready = towers.ready;
        room.built = towers.built;
        room.fullVolleyTicks = battery.fullVolleyTicks;
        room.lastTowerTicks = battery.lastTowerTicks;
        room.restoreEnergy = battery.restoreEnergy;
        if (home && room.ready && battery.fullVolleyTicks === 1) warnings.add('lastFullVolley');
        if (room.protectResponse && !room.ready && !armed && !(room.safeModeTicks > 0)) {
            risks.add(home ? 'noImmediateHiveResponse' : 'noLocalRemoteResponse');
        }
        if (home && towers.built > towers.ready) warnings.add('towerUnavailable');
        if (home && !towers.built && !armed && !(room.safeModeTicks > 0)) {
            // A young Hive may not have unlocked Towers. No evidence of
            // readiness is different from a demonstrated military emergency.
            details.complete = false;
        }

        // A stress test for continuous actions, only under actual pressure.
        // Price each ready Tower separately. Energy cannot be pooled between them.
        if (room.protectResponse && contacts.length && towers.ready && (!sustain || !Number.isFinite(sustain.horizon))) {
            details.complete = false;
        } else if (room.protectResponse && contacts.length && towers.ready) {
            let required = 0;
            for (const id in towers.byId) {
                const t = towers.byId[id];
                if (t.ready) required += Math.max(0,sustain.horizon * TOWER_ENERGY_COST - t.energy);
            }
            room.horizon = sustain.horizon;
            room.refill = required;
            room.firstRefillIn = required ? battery.fullVolleyTicks : null;
            if (required) {
                warnings.add('fullVolleyNeedsRefill');
                if (home && reserve && Number.isFinite(reserve.movable)) {
                    room.refillGap = Math.max(0,required - reserve.movable);
                    if (room.refillGap > 0) {
                        (credible ? risks : warnings).add('continuousFireExceedsMovableStock');
                    }
                }
            }
        }
    }
    const status = risks.size ? 'atRisk' : warnings.size ? 'strained' : details.complete ? 'secure' : 'unknown';
    const reasons = [...risks,...warnings];
    if (!reasons.length) reasons.push(details.complete ? 'responseAvailable' : 'incompleteDefenseEvidence');
    return {status,reasons,details};
}

module.exports = {assess};
