var db = require('tools.debug');
var common = require('tools.commonFunctions');

module.exports = function(){

    // Hear ye, hear ye!
    // The census object is what we're building over this function.
    // It's an object that basically will have all the information we'll need for the 
    // AIs to make decisions:
    //      1) queenObject, an object of objects of all our queens
    //      2) empireObject, anything we might look at outside this scope.

    // We'll start with declaring these variables:

	var previous = Memory.census || {};
    var oldQueens = previous.queenObject || {};
    var oldEmpire = previous.empireObject || {};
    var ownedRooms = Object.keys(Game.rooms).filter(name => {
        var controller = Game.rooms[name].controller;
        return controller && controller.my;
    });

    var queenObject = {};
    var empireObject = {};

	var freeBeeArray = [];
    var deadQueenBees = [];

	for(var spawn in Game.spawns){

        // This loop essentially sets up all our queens.  We're looking for all the rooms
        // which have spawns.
        
        var name = Game.spawns[spawn].room.name;

        // We're grabbing the ROOM name here as it makes the most sense for our Queen ID.
        // QueenBAI 1 used spawn name which runs into a lot of problems when we build more than 1 to a room.
        // Despite Queen=room here, a queen controls MULTIPLE rooms.
        // We just think of it as "N6W24 Queen", as an example.

		if(!queenObject.hasOwnProperty(name)) {
            // This code only runs if the name doesn't exist yet.
            // IE, if a Room has 3 spawns, we only do the queen logic once.

            // We need to find the sources in the room:

            var localSources = Game.rooms[name].find(FIND_SOURCES).map(source => source.id);

            // We need to find all the strucutres in the room:

            var spawnObjArray = Game.spawns[spawn].room.find(FIND_MY_SPAWNS);
            var thirstyStructuers = [];
            for (const structure of Game.rooms[name].find(FIND_MY_STRUCTURES)) {
                if (![STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER].includes(structure.structureType)) continue;
                const thirst = structure.store.getFreeCapacity(RESOURCE_ENERGY);
                if (thirst > 0) thirstyStructuers.push({name: structure.name, id: structure.id, thirst});
            }
            var constructionSites = Game.spawns[spawn].room.find(FIND_CONSTRUCTION_SITES);
            var connstructionSitesIdArray = common.reutrnIDsFromArray(constructionSites);
            
            var repairArray = Game.spawns[spawn].room.find(FIND_STRUCTURES, {
                filter: object => object.hits < object.hitsMax
            });

            repairArray.sort((a, b) => a.hits - b.hits);

            for (var index in repairArray){
                if(repairArray[index].structureType == STRUCTURE_ROAD){
                    if (repairArray[index].hits > repairArray[index].hitsMax * .6){
                        repairArray.splice(index, 1);
                        index--;
                    }
                }
            }

            var reapirIDArray = common.reutrnIDsFromArray(repairArray);

            var spawnNameArrray = [];
            var inactiveSpawnNameArray = [];
            for (var spawnObj in spawnObjArray){
                spawnNameArrray.push(spawnObjArray[spawnObj].name)
                if (!Game.spawns[spawnObjArray[spawnObj].name].spawning){
                    inactiveSpawnNameArray.push(spawnObjArray[spawnObj].name);
                }
            };

            var storageBool = Game.rooms[name].storage ? Game.rooms[name].storage.id : false;
            var prior = oldQueens[name] || {};
            var oldLevel = prior.level || 1;
            var level = Game.spawns[spawn].room.controller.level;
            var levelUpBool = 0;
            if (oldLevel != level){
                db.vLog("Level up!");
                levelUpBool = 1;
            }

            var hostileCreeps = Game.spawns[spawn].room.find(FIND_HOSTILE_CREEPS);
            var hostilePower = 0;
            if (hostileCreeps){
                for (var i=0; i< hostileCreeps.length; i++){
                    hostilePower += getUnitPower(hostileCreeps[i]);
                }
            }
            // Keep strategic decisions, rebuild assignments from this tick's bees.
            var remoteRooms = {};
            for (var room in prior.remoteRooms) {
                remoteRooms[room] = Object.assign({}, prior.remoteRooms[room], {
                    hauledSourceObject: {}, harvestedSources: [], reserverBee: false
                });
            }
            var potentialTerritory = prior.potentialTerritory || [];
            var territoryObject = prior.territoryObject || {};
            var imperialOrder = prior.imperialOrder && prior.imperialOrder.type
                ? prior.imperialOrder : {type: "none"};
            // And add it to the object:
			queenObject[name] = {
                "imperialOrder": imperialOrder,
                "energyNow": Game.spawns[spawn].room.energyAvailable,
                "energyMax": Game.spawns[spawn].room.energyCapacityAvailable,
                "localSources": localSources,
                "harvestedSources": [],
                "hauledSourceObject" : {},
                "spawns": spawnNameArrray,
                "inactiveSpawns": inactiveSpawnNameArray,
                "thirstyStructures": thirstyStructuers,
                "constructionSites": connstructionSitesIdArray,
                "repairStructures" : reapirIDArray,
                "bees":{},
                "level": level,
                "levelSince": prior.level === level && prior.levelSince || Game.time,
                "storedEnergy": storageBool ? Game.rooms[name].storage.store.energy : 0,
                "levelUpBool": levelUpBool,
                "hostilePower": hostilePower,
                "storage": storageBool,
                "remoteRooms": remoteRooms,
                "potentialTerritory" : potentialTerritory,
                "territoryObject" : territoryObject
            };
		}
	};

    // We basically need to organize our bees by which queen they're loyal to.
    // They will be part of their queen's object, eventually.
    // If they don't have a queen, they're a freeBee
    // which shouldn't happen yet.

    for(var i in Memory.creeps) {
        if(!Game.creeps[i]) {
            delete Memory.creeps[i];
        }
    }
    for(var i in Memory.flags) {
        if(!Game.flags[i]) {
            delete Memory.flags[i];
        }
    }

    var swarmArray = {};

	for (var creep in Game.creeps){
        var bee = Game.creeps[creep];
        var beesQueen = Game.creeps[creep].memory.queen;
        var beesRole = Game.creeps[creep].memory.role;

        
        
        if (beesQueen){
            var home = queenObject[beesQueen];
            if (!home) {
                // Only adopt bees already in a surviving hive with local work.
                var local = bee.room && queenObject[bee.room.name];
                if (!local || bee.memory.swarmName ||
                    !['starter', 'worker', 'harvester', 'carpenter', 'upgrader'].includes(beesRole)) {
                    deadQueenBees.push(creep);
                    continue;
                }
                home = local;
                beesQueen = bee.memory.queen = bee.room.name;
                if (beesRole === 'worker' || beesRole === 'harvester') {
                    bee.memory.source = home.localSources[0];
                }
                for (var key of ['pickupID', 'deliveryTargetID', 'constructionId', 'repairTarget', 'container']) {
                    delete bee.memory[key];
                }
            }
            if (!home.bees[beesRole]) home.bees[beesRole] = [];
            home.bees[beesRole].push(creep);

            if (bee.memory.deliveryTargetID && bee.store.energy) {
                var needs = home.thirstyStructures;
                var idx = needs.findIndex(item => item.id === bee.memory.deliveryTargetID);
                if (idx >= 0) {
                    needs[idx].thirst -= bee.store.energy;
                    if (needs[idx].thirst <= 0) needs.splice(idx, 1);
                }
            }
            if (bee.memory.source){
                var localSources = queenObject[beesQueen].localSources;
                var remoteRooms = queenObject[beesQueen].remoteRooms;
                for (var source in localSources){
                    if (bee.memory.source == localSources[source]){
                        if (beesRole == 'harvester'){
                            queenObject[beesQueen].harvestedSources.push(bee.memory.source);
                        }
                        else if (beesRole == 'worker' || beesRole == "collector"){
                            var hauledSourceObject = queenObject[beesQueen].hauledSourceObject;
                            if(!hauledSourceObject[localSources[source]]){
                                queenObject[beesQueen].hauledSourceObject[localSources[source]] = [bee.id];
                            }
                            else{
                                queenObject[beesQueen].hauledSourceObject[localSources[source]].push(bee.id)
                            }
                        }
                    }
                }
                const remote = remoteRooms[bee.memory.remoteRoom];
                const id = bee.memory.source.id;
                if (remote && id && Array.isArray(remote.sources) && remote.sources.some(source => source && source.id === id)) {
                    if (beesRole === 'remoteHarvester') remote.harvestedSources.push(id);
                    if (beesRole === 'remoteWorker') {
                        if (!remote.hauledSourceObject[id]) remote.hauledSourceObject[id] = [];
                        remote.hauledSourceObject[id].push(bee.id);
                    }
                }
            }
            if (beesRole == "reserver" && home.remoteRooms[bee.memory.remoteRoom]){
                queenObject[beesQueen].remoteRooms[bee.memory.remoteRoom].reserverBee = true;
            }
            
		}
		else{

            // This means the Bee has no queen at all.
            // This may be the case for empire bees, but for now
            // it's just a catch all for problematic bees.

			freeBeeArray.push(creep);
		}

        if (Game.creeps[creep].memory.swarmName){
            var id = Game.creeps[creep].memory.swarmName;
            if (swarmArray[id]){
                swarmArray[id].push(creep);
            }
            else{
                swarmArray[id] = [creep];
            }
        }
    };

    // Build and return this object so the empress and queens can take a look.

    empireObject.warTargets = oldEmpire.warTargets || {};
    empireObject.liveAttacks = Array.isArray(oldEmpire.liveAttacks) ? oldEmpire.liveAttacks : [];
    empireObject.dangerousRooms = oldEmpire.dangerousRooms || [];
    empireObject.gcl = Game.gcl;
    empireObject.ownedRooms = ownedRooms;
    empireObject.spawnlessRooms = ownedRooms.filter(name => !queenObject[name]);
    empireObject.orphans = deadQueenBees;
    empireObject.freeBee = freeBeeArray;
    empireObject.swarmArray = swarmArray;
    Memory.census = {version: 1, tick: Game.time, empireObject, queenObject};
}

function getUnitPower(creep){
    
    // Used to assess how powerful a creep is.
    // If it has no attack, it's a scout, and most likely the tower can take care of it,
    // or we just don't care.
    
 	var unitPower = 0;	
    unitPower += creep.getActiveBodyparts(ATTACK) * 80;
    unitPower += creep.getActiveBodyparts(RANGED_ATTACK) * 150;
    unitPower += creep.getActiveBodyparts(TOUGH) * 10;
    unitPower += creep.getActiveBodyparts(MOVE) * 1;
    return unitPower
}

function updateSourceMemory(creep){
    // Used to determine how many creeps are assigned to a particular
    // SOURCE, rather than the room overall.
    if (myCreeps[creep].memory.source){
        if (harvesterTargets[myCreeps[creep].memory.source] >=1){
            harvesterTargets[myCreeps[creep].memory.source]++;
        }
        else{
            harvesterTargets[myCreeps[creep].memory.source] = 1;
        }
    }
}