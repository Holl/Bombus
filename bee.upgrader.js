const activity = require('tools.activity');
var common = require('tools.commonFunctions');
var db = require('tools.debug');
var beeFunc = require('tools.beeFunctions')

module.exports = function(queenName){


    var upgraderArray = Memory.census.queenObject[queenName].bees.upgrader;
    var source = Memory.census.queenObject[queenName].localSources[0]
    for(var bee in upgraderArray){
        var beeName = upgraderArray[bee];
        var bee = Game.creeps[beeName];
        if (bee.spawning) continue;
        if (!bee.store.energy) {
            const storage = bee.room.storage;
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