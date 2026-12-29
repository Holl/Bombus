const activity = require('tools.activity');
var beeFunc = require('tools.beeFunctions');

module.exports = function(queenName, queen) {
    for (const name of queen.bees.collector || []) {
        const bee = Game.creeps[name];
        if (bee.spawning) continue;
        if (!bee.store.energy) {
            delete bee.memory.deliveryTargetID;
            const assignment = bee.memory.source;
            const source = assignment && Game.getObjectById(assignment.id || assignment);
            beeFunc.collectEnergy(bee, source);
        } else {
            const storage = Game.rooms[queenName].storage;
            if (storage && storage.store.getFreeCapacity(RESOURCE_ENERGY)) {
                if (activity.act(bee, 'transfer', storage, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) activity.act(bee, 'moveTo', storage);
            } else beeFunc.deliver(bee, queen);
        }
    }
};
