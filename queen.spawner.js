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
    // Later fallback attempts may overwrite spawnResult. Keep each outcome
    // on this tick's snapshot only, without changing the Bee's Memory.
    const census = global.bombus && global.bombus.census;
    const q = census && census.tick === Game.time && census.queens[queenName];
    if (q) {
        const attempts = q.spawnAttempts || (q.spawnAttempts = []);
        attempts.push({spawn:spawnName,role:roleName,level:creepLevel,code:result,cost,
            parts:body && body.length,
            energy:q.realm.home.energyNow,name:result === OK ? name : undefined,
            source:memory.source && (memory.source.id || memory.source),
            target:memory.targetRoom || memory.remoteRoom,swarm:memory.swarmName});
    }
    return result === OK;
};

// Quote an existing recipe without making a staffing decision or game call.
module.exports.quote = function(role, level) {
    const body = getBody(role, level);
    if (!body || !body.length) return null;
    const cost = body.reduce((sum,part) => sum + BODYPART_COST[part],0);
    return {level,cost,spawnTicks:body.length * CREEP_SPAWN_TIME,
        ...(role === 'upgrader' ? {work:body.filter(part=>part === WORK).length} : {})};
};

// Recovery planning and the emergency spawn gate use the actual body recipes.
module.exports.minimumCost = function(role) {
    return getBody(role, 1).reduce((sum, part) => sum + BODYPART_COST[part], 0);
};

module.exports.minimumParts = function(role) {
    return getBody(role, 1).length;
};

// Quote a like-for-like local Harvester without invoking the live spawner.
module.exports.harvesterRecipe = function(design) {
    if (!design || !design.parts) return null;
    for (let level = 1; level <= 4; level++) {
        const body = getBody_Harvester(level);
        const work = body.filter(part => part === WORK).length;
        const moves = body.length - work;
        if (design.parts[WORK] !== work || design.parts[MOVE] !== moves) continue;
        const cost = work * BODYPART_COST[WORK] + moves * BODYPART_COST[MOVE];
        const spawnTicks = body.length * CREEP_SPAWN_TIME;
        if (cost === design.cost && spawnTicks === design.spawnTicks) return {level,cost,spawnTicks,work,moves};
    }
    return null;
};

// Read the same body recipes as the live spawner without issuing an order.
module.exports.haulingOptions = function(role, energyMax) {
    const options = [];
    for (let level = 1; level <= 4; level++) {
        const body = getBody(role, level);
        const cost = body.reduce((sum, part) => sum + BODYPART_COST[part], 0);
        if (cost > energyMax) continue;
        options.push({level, cost, spawnTicks:body.length * CREEP_SPAWN_TIME,
            carry:body.filter(part => part === CARRY).length * CARRY_CAPACITY,
            moves:body.filter(part => part === MOVE).length, parts:body.length});
    }
    return options;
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
