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

module.exports = {range, multiplier, output};
