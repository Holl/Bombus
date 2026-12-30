const activity = require('tools.activity');
var common = require('tools.commonFunctions');
var db = require('tools.debug');
var beeFunc = require('tools.beeFunctions')

module.exports = function(queenName, queen, allowance){


    var upgraderArray = Memory.census.queenObject[queenName].bees.upgrader;
    const hive = Memory.census.queenObject[queenName];
    const source = hive.harvestedSources[0] || hive.localSources[0];
    for(var bee in upgraderArray){
        var beeName = upgraderArray[bee];
        var bee = Game.creeps[beeName];
        if (bee.spawning) continue;
        if (bee.memory.accelerated === true) {
            // These Bees never compete for source containers or substitute
            // for the maintenance attendant. Pause even with cargo in hand.
            if (!allowance) {
                activity.wait(bee, 'upgradingPaused');
            } else if (bee.store.energy) {
                if (activity.act(bee, 'upgradeController', bee.room.controller) === ERR_NOT_IN_RANGE) {
                    activity.act(bee, 'moveTo', bee.room.controller, {range:3, maxRooms:1});
                }
            } else {
                const storage = Game.rooms[queenName].storage;
                const load = bee.store.getFreeCapacity(RESOURCE_ENERGY);
                if (!bee.pos.isNearTo(storage)) activity.act(bee, 'moveTo', storage);
                else if (allowance.credit < load || !load) activity.wait(bee, 'savingUpgradeEnergy');
                else if (activity.act(bee, 'withdraw', storage, RESOURCE_ENERGY, load) === OK) {
                    allowance.credit -= load;
                }
            }
            continue;
        }
        if (!bee.store.energy) {
            const storage = hive.storage && bee.room.storage;
            if (storage && storage.store.energy) {
                if (activity.act(bee, 'withdraw', storage, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) activity.act(bee, 'moveTo', storage);
            } else {
                beeFunc.collectEnergy(bee, Game.getObjectById(source));
            }
        }
        else{
            common.upgradeController(bee);
            var signer = "Bombus A.I. at work";
            if (!(bee.room.controller.sign) || !(bee.room.controller.sign.text == signer)){
                if(activity.act(bee, 'signController', bee.room.controller, signer) == ERR_NOT_IN_RANGE) {
                    activity.act(bee, 'moveTo', bee.room.controller, {maxRooms: 1});
                }
            }
            
        } 
    }
    
}