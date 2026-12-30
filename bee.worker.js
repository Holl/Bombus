const activity = require('tools.activity');
var beeFunc = require('tools.beeFunctions');
var common = require('tools.commonFunctions');

module.exports = function(queenName, queen) {
    const storage = queen.storage && Game.rooms[queenName].storage;
    const distributing = storage && queen.bees.drone?.some(name => {
        const drone = Game.creeps[name];
        return drone && !drone.spawning && drone.room.name === queenName;
    });
    for (const name of queen.bees.worker || []) {
        const bee = Game.creeps[name];
        if (bee.spawning) continue;
        if (!bee.store.energy) {
            delete bee.memory.deliveryTargetID;
            const assignment = bee.memory.source;
            const source = assignment && Game.getObjectById(assignment.id || assignment);
            beeFunc.collectEnergy(bee, source);
        } else {
            // Finish reserved refills. Until a Drone is ready, Workers also
            // cover new demand. Otherwise their next load seeds Storage.
            if (storage && distributing && !bee.memory.deliveryTargetID && beeFunc.deposit(bee, storage)) continue;
            if (beeFunc.deliver(bee, queen) || beeFunc.deposit(bee, storage)) continue;
            if (bee.room.name !== queenName) activity.act(bee, 'moveTo', new RoomPosition(25, 25, queenName));
            else if (!beeFunc.buildSite(bee, queen)) common.upgradeController(bee);
        }
    }
};
