// Claims belong to this tick's board. Only the chosen target ID travels with
// a Bee. Rebuilding from the Census releases dead Bees and completed work.
const activity = require('tools.activity');

function claim(job,name,energy) {
    if (job.claims.length >= job.slots || job.remaining <= 0) return false;
    const amount = job.kind === 'deliver' ? Math.min(energy,job.remaining) : 1;
    if (!amount) return false;
    job.remaining -= amount;
    job.claims.push({name,amount});
    return true;
}

function release(job,name) {
    const i = job.claims.findIndex(c=>c.name === name);
    if (i >= 0) job.remaining += job.claims.splice(i,1)[0].amount;
}

function select(jobs,bee,prior,starter=false) {
    const name = bee.name || bee.id;
    const old = prior && jobs.find(job=>job.id === prior);
    if (old) release(old,name);
    let best, distance = Infinity;
    for (const job of jobs) {
        if (best && best.priority !== job.priority) break;
        if (job.remaining <= 0 || job.claims.length >= job.slots) continue;
        if (starter && job.type === STRUCTURE_TOWER) continue;
        if (job === old) { best = job; break; }
        const range = bee.pos ? Math.max(Math.abs(bee.pos.x-job.x),Math.abs(bee.pos.y-job.y)) : Infinity;
        if (!best || range < distance) {
            best = job;
            distance = range;
        }
    }
    if (best && claim(best,name,bee.store.energy)) return best;
}

function deliver(bee,board,starter) {
    const job = select(board.deliveries,bee,bee.memory.deliveryTargetID,starter);
    delete bee.memory.deliveryTargetID;
    if (!job) {
        activity.wait(bee,'noDeliveryDemand');
        return false;
    }
    const target = Game.getObjectById(job.id);
    if (!target || !target.my || !target.store?.getFreeCapacity(RESOURCE_ENERGY)) {
        release(job,bee.name || bee.id);
        return false;
    }
    const amount = job.claims[job.claims.length-1].amount;
    const code = activity.act(bee,'transfer',target,RESOURCE_ENERGY,amount);
    if (code === ERR_NOT_IN_RANGE) {
        bee.memory.deliveryTargetID = job.id;
        if (activity.act(bee,'moveTo',target) === ERR_NO_PATH) {
            release(job,bee.name || bee.id);
            delete bee.memory.deliveryTargetID;
        }
    } else if (code !== OK) release(job,bee.name || bee.id);
    return true;
}

function work(bee,board) {
    const memory = bee.memory;
    const job = select(board.structures,bee,memory.repairTarget || memory.constructionId);
    delete memory.repairTarget;
    delete memory.constructionId;
    if (!job) return false;
    const target = Game.getObjectById(job.id);
    if (!target || (job.kind === 'repair' && target.hits >= job.targetHits)) {
        release(job,bee.name || bee.id);
        return false;
    }
    const key = job.kind === 'repair' ? 'repairTarget' : 'constructionId';
    if (!bee.store.energy) {
        memory[key] = job.id;
        return job;
    }
    const code = activity.act(bee,job.kind,target);
    if (code === OK || code === ERR_NOT_IN_RANGE) memory[key] = job.id;
    else release(job,bee.name || bee.id);
    if (code === ERR_NOT_IN_RANGE && activity.act(bee,'moveTo',target,{range:3}) === ERR_NO_PATH) {
        release(job,bee.name || bee.id);
        delete memory[key];
    }
    return true;
}

module.exports = {claim,deliver,work};
