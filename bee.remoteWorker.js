const activity = require('tools.activity');
var beeFunc = require('tools.beeFunctions');
var common = require('tools.commonFunctions');

module.exports = function(queenName, queen) {
    for (const name of queen.bees.remoteWorker || []) {
        const bee = Game.creeps[name];
        if (bee.spawning) continue;
        if (!bee.store.energy) {
            delete bee.memory.deliveryTargetID;
            const assignment = bee.memory.source;
            const source = assignment && Game.getObjectById(assignment.id || assignment);
            if (source) beeFunc.collectEnergy(bee, source);
            else if (bee.memory.remoteRoom && bee.room.name !== bee.memory.remoteRoom) {
                activity.act(bee, 'moveTo', new RoomPosition(25, 25, bee.memory.remoteRoom));
            } else activity.wait(bee, 'missingSource');
        } else if (!beeFunc.deliver(bee, queen)) {
            if (bee.room.name !== queenName) activity.act(bee, 'moveTo', new RoomPosition(25, 25, queenName));
            else if (!beeFunc.buildSite(bee, queen)) common.upgradeController(bee);
        }
    }
};
