const runSwarmBee = require('bee.swarm');

module.exports = function(){
    var liveAttacks = Memory.census.empireObject.liveAttacks;
    if (!liveAttacks.length) return;
    const groups = Memory.census.empireObject.swarmArray;
    for (const group in groups) {
        for (const bee of groups[group]) {
            for (const attack in liveAttacks){
                var targetRoom = Game.creeps[bee].memory.targetRoom;
                if (liveAttacks[attack].room == targetRoom){
                    runSwarmBee(bee, liveAttacks[attack]);
                    if (Game.creeps[bee].ticksToLive == 50){
                        for (const swarm in Memory.census.empireObject.liveAttacks[attack].beesOnDeck){
                            if (Memory.census.empireObject.liveAttacks[attack].beesOnDeck[swarm].swarmName == Game.creeps[bee].memory.swarmName){
                                Memory.census.empireObject.liveAttacks[attack].beesOnDeck[swarm].swarmBees.push(Game.creeps[bee].memory.role)
                            }
                        }
                    }
                }
            }
        }
    }
};
