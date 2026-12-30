// The Queen sets priorities and crew limits. Bees choose among open slots.
// This runs before optional analysis and uses only this Hive's observations.
const {condition} = require('queen.maintenance');
const {claim} = require('tools.workOrders');
const rank = {critical:0,high:1,normal:2,low:3,discretionary:4};
const compare = (a,b) => rank[a.priority] - rank[b.priority];

function order(kind,item,priority,reason,slots) {
    return {kind,id:item.id,type:item.type,x:item.x,y:item.y,priority,reason,slots,
        remaining:kind === 'deliver' ? item.thirst : slots,claims:[]};
}

function publish(q,room,record,tick) {
    const home = q.realm.home;
    const security = q.security?.tick === tick && q.security.hive;
    const attack = security ? security.contacts?.some(c=>{
        const p = c.capabilities;
        return c.affiliation !== 'towerExempt' && p && (p.attack || p.rangedAttack || p.dismantle || p.claim);
    }) || !!security.previousTick?.attacks?.length : !!home.hostiles?.length;
    const drain = security?.tactics?.some(t=>t.type === 'possibleTowerDrain');
    const recovery = room.recovering || record?.orders?.some(o=>o?.kind === 'replaceHarvester');
    const board = {tick,queen:q.name,deliveries:[],structures:[],repairEnergy:0,construction:0,essentialRepairs:0,essentialConstruction:0};
    const refills = new Map(), projects = new Map();
    for (const need of home.demand || []) {
        const tower = need.type === STRUCTURE_TOWER;
        let priority = recovery ? 'critical' : 'high';
        let reason = recovery ? 'restoreSpawnEnergy' : 'refillSpawnPool';
        if (tower) {
            const low = need.energy < (need.energy + need.thirst) / 4;
            priority = attack ? (low ? 'critical' : 'high') : drain ? 'discretionary' : low ? 'high' : 'normal';
            reason = attack ? 'defendHive' : drain ? 'possibleTowerDrain' : 'towerReadiness';
        }
        const job = order('deliver',need,priority,reason,Math.ceil(need.thirst / CARRY_CAPACITY));
        board.deliveries.push(job);
        refills.set(job.id,job);
    }

    const assets = home.assets || [];
    const boxes = assets.filter(a=>a.type === STRUCTURE_CONTAINER);
    const sole = new Set();
    for (const source of home.sources || []) {
        const near = boxes.filter(b=>Math.max(Math.abs(b.x-source.x),Math.abs(b.y-source.y)) === 1);
        if (near.length === 1) sole.add(near[0].id);
    }
    for (const asset of assets) {
        if (asset.my === false || !(asset.hits > 0 && asset.hits < asset.hitsMax)) continue;
        const state = condition(asset,true,sole.has(asset.id));
        if (asset.type === STRUCTURE_ROAD && state.priority === 'routine') continue;
        // Keep ramparts alive through the next decay. Walls have no automatic
        // maximum-strength order. A Queen may set a finite fortification goal.
        let target = asset.hitsMax;
        if (state.fortification) {
            const goal = record?.policies?.fortificationHits;
            const floor = state.decay ? state.decay.amount + 1 : 0;
            target = Math.min(target,Math.max(floor,Number.isSafeInteger(goal) ? goal : 0));
        }
        if (asset.hits >= target) continue;
        const urgent = state.priority === 'urgent';
        const priority = urgent && (state.essential || state.reason === 'imminentDecay') ? 'critical' :
            urgent || state.survivalEnergy || (state.essential && state.priority === 'soon') ? 'high' :
            state.fortification ? 'discretionary' : 'low';
        const slots = priority === 'critical' && target-asset.hits >= 1000 ? 2 : 1;
        const job = order('repair',asset,priority,state.reason === 'noDefenseTarget' ? 'fortificationGoal' : state.reason,slots);
        job.targetHits = target;
        // Only survival repairs outrank imperial projects. Rampart survival
        // is accounted for separately by the Architect across the Realm.
        job.essential = priority === 'critical' || !!state.survivalEnergy ||
            (state.essential && state.priority === 'soon');
        if (state.fortification && job.essential && q.fiscal?.hold) job.targetHits = state.decay.amount + 1;
        if (asset.hits >= job.targetHits) continue;
        const cost = Math.ceil((job.targetHits-asset.hits)*REPAIR_COST);
        if (job.essential && !state.fortification) board.essentialRepairs += cost;
        if (!job.essential && q.fiscal?.hold) continue;
        board.repairEnergy += cost;
        board.structures.push(job);
        projects.set(job.id,job);
    }
    for (const site of home.sites || []) {
        if (site.my === false || !(site.total > site.progress)) continue;
        const major = site.type === STRUCTURE_SPAWN || site.type === 'storage' ||
            site.type === STRUCTURE_CONTAINER || (attack && site.type === STRUCTURE_TOWER);
        const priority = major ? 'high' : site.type === STRUCTURE_ROAD ? 'low' : 'normal';
        const remaining = site.total-site.progress;
        const job = order('build',site,priority,major ? 'essentialConstruction' : 'plannedConstruction',
            remaining >= 1000 ? 2 : 1);
        job.essential = site.type === STRUCTURE_SPAWN && !assets.some(a=>a.type === STRUCTURE_SPAWN && a.my);
        if (job.essential) board.essentialConstruction += remaining;
        if (!job.essential && q.fiscal?.hold) continue;
        board.construction += remaining;
        board.structures.push(job);
        projects.set(job.id,job);
    }
    board.deliveries.sort(compare);
    board.structures.sort(compare);
    // Honor existing journeys before a newly available Bee chooses a job.
    const accepting = home.storage && assets.some(a=>a.id === home.storage && a.free);
    for (const name in q.colony) {
        const bee = q.colony[name];
        if (bee.spawning || (bee.role === 'collector' && accepting)) continue;
        const job = bee.role === 'carpenter' ? projects.get(bee.workTarget) : refills.get(bee.deliveryTarget);
        if (job) claim(job,name,bee.energy);
    }
    return board;
}

module.exports = {publish};
