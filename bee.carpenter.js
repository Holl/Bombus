const activity = require('tools.activity');
const orders = require('tools.workOrders');

module.exports = function(queenName, hive) {
    for (const name of hive.bees.carpenter || []) {
        const bee = Game.creeps[name];
        if (!bee || bee.spawning) continue;
        const job = hive.workOrders && orders.work(bee,hive.workOrders);
        if (!job) {
            activity.wait(bee,'noWorkOrder');
            continue;
        }
        if (bee.store.energy) continue;
        const storage = hive.storage && bee.room.storage;
        const target = storage && storage.store.energy ? storage :
            bee.pos.findClosestByRange(FIND_STRUCTURES, {
                filter: s => s.structureType === STRUCTURE_CONTAINER && s.store.energy > 0
            });
        delete bee.memory.pickupID;
        if (!target) activity.wait(bee,'noPickupEnergy');
        else {
            const limit = !job.essential && hive.fiscal?.committed;
            const load = limit ? Math.min(bee.store.getFreeCapacity(RESOURCE_ENERGY),
                hive.fiscal.free - activity.drawn(storage),target.store.energy) : undefined;
            if (limit && !(load > 0)) activity.wait(bee,'imperialReserve');
            else if (activity.act(bee,'withdraw',target,RESOURCE_ENERGY,load) === ERR_NOT_IN_RANGE) {
                activity.act(bee,'moveTo',target);
            }
        }
    }
};
