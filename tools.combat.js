function range(a,b) {
    return Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y));
}

function multiplier(tower, elapsed = 0) {
    let factor = 1;
    for (const e of tower.effects || []) {
        if (e.ticksRemaining <= elapsed || (e.effect !== PWR_OPERATE_TOWER && e.effect !== PWR_DISRUPT_TOWER)) continue;
        factor *= POWER_INFO[e.effect].effect[e.level-1];
    }
    return factor;
}

// Apply range loss and active effects before rounding each tower separately.
function output(base, distance, factor) {
    const beyond = Math.max(0, Math.min(distance,TOWER_FALLOFF_RANGE) - TOWER_OPTIMAL_RANGE);
    const loss = base * TOWER_FALLOFF * beyond / (TOWER_FALLOFF_RANGE - TOWER_OPTIMAL_RANGE);
    return Math.floor((base-loss)*factor);
}

// Damage is pooled before armor. Each layer stores the HP below it in body order.
// Unlisted parts take normal damage. Round mitigation once for the whole volley.
function volley(hits, layers, raw) {
    let remaining = raw, cursor = hits, reduction = 0, selfHeal = 0;
    for (const part of layers) {
        if (hits <= part.below) continue;
        selfHeal += part.heal;
        if (remaining <= 0 || part.ratio === 1) continue;
        const top = Math.min(hits,part.below+100);
        remaining -= cursor-top;
        if (remaining <= 0) continue;
        const absorbed = Math.min(remaining,(top-part.below)/part.ratio);
        reduction += absorbed*(1-part.ratio);
        remaining -= absorbed;
        cursor = part.below;
    }
    return {damage:raw-Math.round(reduction),selfHeal};
}

function project(target, stages, support, allowHealing) {
    let hits = target.hits;
    let first = null, elapsed = 0;
    for (const stage of stages) {
        while (elapsed < stage.end) {
            const {damage,selfHeal} = volley(hits,target.capabilities.layers,stage.raw);
            const healing = allowHealing && !stage.healingBlocked ? support+selfHeal : 0;
            const after = Math.max(0,Math.min(target.hitsMax,hits-damage+healing));
            if (!first) first = {raw:stage.raw,damage,healing,loss:hits-after};
            elapsed++;
            if (!after) return {first,outcome:'eliminated',eliminatedIn:elapsed,remaining:0};
            // No change until the next depletion, effect expiry or policy boundary.
            if (after === hits) elapsed = stage.end;
            hits = after;
        }
    }
    const outcome = hits < target.hits ? 'losingHits' : hits > target.hits ? 'recovering' : 'holding';
    return {first,outcome,eliminatedIn:null,remaining:hits};
}

module.exports = {range, multiplier, output, volley, project};
