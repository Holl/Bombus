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
            const storage = queen.storage && Game.rooms[queenName].storage;
            if (!beeFunc.deposit(bee, storage)) beeFunc.deliver(bee, queen);
        }
    }
};
