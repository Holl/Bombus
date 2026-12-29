module.exports = function(spawnName, roleName, creepLevel, queenName, metaData){
	var body = getBody(roleName, creepLevel);
    var name = roleName + "_" + queenName + "_" + Game.time;
    var memory = Object.assign({role: roleName, queen: queenName}, metaData);
    var result = ERR_INVALID_ARGS;
    if (body && body.length) {
        var cost = body.reduce((total, part) => total + BODYPART_COST[part], 0);
        result = cost > Game.spawns[spawnName].room.energyAvailable
            ? ERR_NOT_ENOUGH_ENERGY
            : Game.spawns[spawnName].spawnCreep(body, name, {memory});
    }
    Memory.census.queenObject[queenName].spawnResult = {
        role: roleName, level: creepLevel, code: result
    };
    return result === OK;
};

// Recovery planning and the emergency spawn gate use the actual body recipes.
module.exports.minimumCost = function(role) {
    return getBody(role, 1).reduce((sum, part) => sum + BODYPART_COST[part], 0);
};

function getBody(role, level){
    switch (role){
        case "starter": return getBody_Starter(level);
        case "harvester": return getBody_Harvester(level);
        case "worker": return getBody_Worker(level);
        case "carpenter": return getBody_Worker(level);
        case "upgrader": return getBody_Worker(level);
        case "scout": return getBody_Scout(level);
        case "remoteHarvester": return getBody_Harvester(level);
        case "remoteWorker": return getBody_Worker(level);
        case "reserver": return getBody_Reserver(level);
        case "collector": return getBody_Collector(level);
        case "drone": return getBody_Collector(level);
        case "captor": return getBody_Capture(level);
        case "captorBuilder": return getBody_CaptorBuilder(level);
        case "tank": return getBody_Tank(level);
        case "healer": return getBody_Healer(level);
        case "rusher": return getBody_Rusher(level);
    }
}

// Econ Bees:

function getBody_Starter(level){
    switch (level){
        case 1: return [MOVE, 
                        WORK, CARRY];
    }
}

function getBody_Harvester(level){
    switch (level){
        case 1: return [MOVE, 
                        WORK, WORK];
        case 2: return [MOVE, 
                        WORK, WORK, WORK, WORK];
        case 3: return [MOVE, WORK, WORK, WORK, WORK, WORK];
        case 4: return [MOVE, MOVE, MOVE, MOVE, MOVE, 
                        WORK, WORK, WORK, WORK, WORK];
    }
}

function getBody_Worker(level){
    switch (level){
        case 1: return [
                        CARRY, 
                        MOVE, 
                        WORK
                        ]
        case 2: return [
                        CARRY, CARRY, CARRY,
                        WORK, WORK, 
                        MOVE, MOVE, MOVE
                        ];
        case 3: return [
                        CARRY, CARRY, CARRY, CARRY, CARRY,
                        WORK, WORK, WORK, WORK,
                        MOVE, MOVE, MOVE
                        ];
        case 4: return [
                        CARRY, CARRY, CARRY, CARRY, CARRY, CARRY, CARRY,
                        WORK, WORK, WORK, WORK, WORK,
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE
                        ];
    }
}


function getBody_Scout(level){
    switch (level){
        case 1: return [MOVE];
        case 2: return [MOVE, TOUGH];
        case 3: return [MOVE, MOVE, MOVE, TOUGH, TOUGH, TOUGH];
        case 4: return [TOUGH, TOUGH, TOUGH, MOVE, MOVE, MOVE];
    }
}

function getBody_Tank(level){
    switch (level){
        case 4: return [TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, 
                        TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, TOUGH, 
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, 
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE ];
    }
}

function getBody_Healer(level){
    switch (level){
        case 4: return [HEAL, HEAL, HEAL, HEAL, 
                        MOVE, MOVE, MOVE, MOVE];
    }
}

function getBody_Reserver(level){
    switch (level){
        case 3: return [CLAIM, MOVE];
        case 4: return [CLAIM, MOVE];
    }
}

function getBody_Collector(level){
    switch (level){
        case 1: return [CARRY, MOVE]
        case 2: return [CARRY, CARRY, CARRY, CARRY, 
                        MOVE, MOVE, MOVE, MOVE];
        case 3: return [CARRY, CARRY, CARRY, CARRY, CARRY, CARRY,
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE]
        case 4: return [CARRY, CARRY, CARRY, CARRY, CARRY, CARRY, CARRY, CARRY, CARRY, CARRY,
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE]
    }
}

function getBody_Capture(level){
    switch (level){
        case 3: return [CLAIM, MOVE];
        case 4: return [CLAIM, MOVE];
    }
}

function getBody_CaptorBuilder(level){
    switch (level){
        case 3: return [
                        CARRY, CARRY, CARRY,
                        WORK, WORK, WORK,
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE
                        ];
        case 4: return [
                        CARRY, CARRY, CARRY,
                        WORK, WORK, WORK,
                        MOVE, MOVE, MOVE, MOVE, MOVE, MOVE, MOVE
                        ];
    }
}

function getBody_Rusher(level){
    switch (level){
        case 3: return [
                        ATTACK, ATTACK, ATTACK,
                        MOVE, MOVE, MOVE
                        ];
        case 4: return [
                        ATTACK, ATTACK, ATTACK, ATTACK, ATTACK,
                        MOVE, MOVE, MOVE, MOVE, MOVE
                        ];
    }
}