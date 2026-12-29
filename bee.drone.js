const activity = require('tools.activity');
var beeFunc = require('tools.beeFunctions');

module.exports = function(queenName, queen) {
    const storage = Game.rooms[queenName].storage;
    for (const name of queen.bees.drone || []) {
        const bee = Game.creeps[name];
        if (bee.spawning) continue;
        if (bee.store.energy) beeFunc.deliver(bee, queen);
        else if (!storage || !storage.store.energy) activity.wait(bee, 'noStorageEnergy');
        else if (activity.act(bee, 'withdraw', storage, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) {
            activity.act(bee, 'moveTo', storage);
        }
    }
};
