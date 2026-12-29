const activity = require('tools.activity');
var common = require('tools.commonFunctions');
var db = require('tools.debug');
var beeFunc = require('tools.beeFunctions')

module.exports = function(queenName, queenObj){

    // Carpenter Bees are the main maintence bees.  They have the job of repairing
    // and helping build anything that needs built.

    var carpenterArray = Memory.census.queenObject[queenName].bees.carpenter; 
    var repairArray = Memory.census.queenObject[queenName].repairStructures;
    for (var bee in carpenterArray){
        // For every bee in this carptenter array
        var beeName = carpenterArray[bee];
        var ourBee = Game.creeps[beeName];
        if(ourBee.carry.energy == 0){
            ourBee.memory.repairTarget = '';
            const storage = ourBee.room.storage;
            const target = storage && storage.store.energy ? storage :
                ourBee.pos.findClosestByRange(FIND_STRUCTURES, {
                    filter: s => s.structureType === STRUCTURE_CONTAINER && s.store.energy > 0
                });
            delete ourBee.memory.pickupID;
            if (!target) activity.wait(ourBee, 'noPickupEnergy');
            if (target && activity.act(ourBee, 'withdraw', target, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) {
                activity.act(ourBee, 'moveTo', target);
            }
        }
        else{
            if (ourBee.memory.repairTarget){
                var storedTarget = Game.getObjectById(ourBee.memory.repairTarget);
                if (storedTarget){
                    if (storedTarget.hits < storedTarget.hitsMax){
                        activity.act(ourBee, 'moveTo', storedTarget, {});
                        activity.act(ourBee, 'repair', storedTarget);
                    }
                    else{
                        if (repairArray.length > 0 && repairArray[0]){
                            ourBee.memory.repairTarget = repairArray[0];
                            repairArray.splice(0,1);
                        }  
                        else{
                            ourBee.memory.repairTarget = '';
                        }
                    }
                }
                else{
                    ourBee.memory.repairTarget = '';
                }
            }
            else if (!beeFunc.buildSite(ourBee, queenObj) && repairArray.length) {
                ourBee.memory.repairTarget = repairArray[0];
            }
        }
    }
}