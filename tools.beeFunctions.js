var db = require('tools.debug');
var common = require('tools.commonFunctions');

module.exports = {
	starterMining(beeName){
        var bee = Game.creeps[beeName];
        if (bee.spawning) return;
        if (bee.store.getFreeCapacity(RESOURCE_ENERGY)) {
            const sources = bee.room.find(FIND_SOURCES_ACTIVE);
            const source = bee.pos.findClosestByRange(sources);
            if (source && bee.harvest(source) === ERR_NOT_IN_RANGE) bee.moveTo(source);
        } else {
            const target = bee.pos.findClosestByRange(FIND_MY_STRUCTURES, {
                filter: s => (s.structureType === STRUCTURE_SPAWN || s.structureType === STRUCTURE_EXTENSION)
                    && s.store.getFreeCapacity(RESOURCE_ENERGY) > 0
            });
            if (target && bee.transfer(target, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) bee.moveTo(target);
            if (!target) common.upgradeController(bee);
        }
	},
	upgradeController(bee){
	    if(bee.upgradeController(bee.room.controller, {maxRooms: 1}) == ERR_NOT_IN_RANGE) {
	        bee.moveTo(bee.room.controller, {maxRooms: 1});
	    }
	},
    mineSource(bee, source) {
        if (!source || bee.spawning) return;
        const id = common.findContainerIDFromSource(source.id);
        const target = id && Game.getObjectById(id);
        if (target) {
            bee.memory.pickupID = target.id;
            if (!bee.pos.isEqualTo(target.pos)) bee.moveTo(target, {range: 0});
        } else {
            delete bee.memory.pickupID;
            if (!bee.pos.isNearTo(source)) bee.moveTo(source);
            else if (!bee.memory.retryContainer || Game.time >= bee.memory.retryContainer) {
                bee.room.createConstructionSite(bee.pos.x, bee.pos.y, STRUCTURE_CONTAINER);
                bee.memory.retryContainer = Game.time + 10;
            }
        }
        bee.harvest(source);
    },
    collectEnergy(bee, source) {
        if (!source) return;
        let container = bee.memory.pickupID && Game.getObjectById(bee.memory.pickupID);
        if (!container || container.structureType !== STRUCTURE_CONTAINER ||
            !container.store || !container.pos.isNearTo(source) || !container.store.energy) {
            delete bee.memory.pickupID;
            container = source.pos.findInRange(FIND_STRUCTURES, 1, {
                filter: s => s.structureType === STRUCTURE_CONTAINER && s.store.energy > 0
            })[0];
        }
        if (container) {
            bee.memory.pickupID = container.id;
            if (bee.withdraw(container, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) bee.moveTo(container);
            return;
        }
        const drop = source.pos.findInRange(FIND_DROPPED_RESOURCES, 1, {
            filter: r => r.resourceType === RESOURCE_ENERGY && r.amount > 0
        })[0];
        if (drop && bee.pickup(drop) === ERR_NOT_IN_RANGE) bee.moveTo(drop);
    },
    deliver(bee, queen) {
        let target = bee.memory.deliveryTargetID && Game.getObjectById(bee.memory.deliveryTargetID);
        if (!target || !target.my || !target.store ||
            ![STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER].includes(target.structureType) ||
            !target.store.getFreeCapacity(RESOURCE_ENERGY)) {
            delete bee.memory.deliveryTargetID;
            const need = queen.thirstyStructures[0];
            if (!need) return false;
            target = Game.getObjectById(need.id);
            if (!target) return false;
            bee.memory.deliveryTargetID = target.id;
            need.thirst -= bee.store.energy;
            if (need.thirst <= 0) queen.thirstyStructures.shift();
        }
        const result = bee.transfer(target, RESOURCE_ENERGY);
        if (result === ERR_NOT_IN_RANGE) bee.moveTo(target);
        else delete bee.memory.deliveryTargetID;
        return true;
    },
    buildSite(bee, queen) {
        let site = bee.memory.constructionId && Game.getObjectById(bee.memory.constructionId);
        if (!site || !site.progressTotal) {
            delete bee.memory.constructionId;
            site = queen.constructionSites.length && Game.getObjectById(queen.constructionSites[0]);
        }
        if (!site) return false;
        bee.memory.constructionId = site.id;
        const result = bee.build(site);
        if (result === ERR_NOT_IN_RANGE) bee.moveTo(site);
        else if (result !== OK) delete bee.memory.constructionId;
        return true;
    },
    reserveRoom(bee){
        if(bee.room.controller) {
            if(bee.reserveController(bee.room.controller) == ERR_NOT_IN_RANGE) {
                bee.moveTo(bee.room.controller);
            }
            else if(bee.reserveController(bee.room.controller) == ERR_INVALID_TARGET){
                console.log("I'm confused");
            }
        }
    },
    pathAvoidingRooms(bee, targetRoomName){
        var avoidRooms = ['E18N19', 'E15N22'];
        let exits = Game.map.findExit(bee.room.name, targetRoomName);
        let exitPos = bee.pos.findClosestByRange(exits);

        return PathFinder.search(
            bee.pos, 
            { pos: exitPos, range: 0 },  // Target the exact exit position
            {
                plainCost: 2,
                swampCost: 10,
                roomCallback: targetRoomName => {
                    // If the room is in the avoidRooms list, return false to block the room
                    if (avoidRooms.includes(targetRoomName)) {
                        return false;
                    }

                    // Initialize a CostMatrix for the room
                    let costs = new PathFinder.CostMatrix();

                    let room = Game.rooms[targetRoomName];
                    if (room) {
                        room.find(FIND_STRUCTURES).forEach(function(struct) {
                            if (struct.structureType === STRUCTURE_ROAD) {
                                // Assign a moderate cost to roads rather than the lowest possible
                                costs.set(struct.pos.x, struct.pos.y, 3);
                            } else if (struct.structureType !== STRUCTURE_CONTAINER &&
                                    (struct.structureType !== STRUCTURE_RAMPART ||
                                        !struct.my)) {
                                // Can't walk through non-walkable buildings
                                costs.set(struct.pos.x, struct.pos.y, 255);
                            }
                        });
                    }

                    return costs; // Return the CostMatrix for the room
                },
                maxOps: 2000, // Maximum number of operations for pathfinding
                heuristicWeight: 1.2
            }
        ).path;
    }
}






