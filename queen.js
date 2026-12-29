var noHaulers = 2;
var noCollector = 1;
var noDrones = 2;
var noUpgraders = 1;

var noHealers = 4;
var noTanks = 4;

var creepCreator = require('queen.spawner');
var db = require('tools.debug');
const census = require('tools.census');
const bottlenecks = require('tools.bottlenecks');
const transport = require('tools.transport');
const routes = require('tools.routes');
const logistics = require('tools.logistics');
const scheduler = require('tools.scheduler');
const reserves = require('queen.reserves');
const economics = require('queen.forecast');
const flows = require('queen.flows');
const economist = require('queen.economist');
const investments = require('queen.investments');
const workforce = require('queen.workforce');
var common = require('tools.commonFunctions');

var runarchitect = require('queen.architect');

const roles = {
    starter: require('bee.starter'),
    harvester: require('bee.harvester'),
    worker: require('bee.worker'),
    carpenter: require('bee.carpenter'),
    upgrader: require('bee.upgrader'),
    scout: require('bee.scout'),
    remoteHarvester: require('bee.remoteHarvester'),
    remoteWorker: require('bee.remoteWorker'),
    reserver: require('bee.reserver'),
    collector: require('bee.collector'),
    drone: require('bee.drone'),
    captor: require('bee.captor'),
    captorBuilder: require('bee.captorWorker')
};

module.exports = function(queenName){
    db.vLog("~~~~~~~~| Queen:" + queenName + " |~~~~~~~~");
    var queenObj = Memory.census.queenObject[queenName]
    db.vLog("Level "+queenObj['level']+".")
    db.vLog("Hostile power is currently " + queenObj['hostilePower'] +".");
    db.vLog("Currently "+queenObj["energyNow"]+" out of a possible "+queenObj["energyMax"]+ " energy.")
    scheduler.measure('spawning', () =>
        db.guard(queenName + '/spawn', () => planSpawns(queenName, queenObj)));
    scheduler.measure('bees', () => {
        for (const role in roles) {
            if (!queenObj.bees[role]) continue;
            db.guard(queenName + '/' + role, () => roles[role](queenName, queenObj));
        }
    });
    // Level-up construction is a one-tick trigger and must never be throttled.
    scheduler.measure('architect', () => db.guard(queenName + '/architect', () => {
        if (queenObj.levelUpBool) runarchitect(queenName, queenObj.level);
    }));
};
const security = require('queen.security');
const defense = require('queen.defense');
const readiness = require('queen.readiness');
const sustain = require('queen.sustain');
const survival = require('queen.survival');
const exposure = require('queen.exposure');
module.exports.defend = security.defend;

// The Queen commissions one read-only comparison. No standing requests.
const scenarios = require('queen.scenarios');
const inquiries = new WeakMap();
module.exports.assessScenario = function(name, request) {
    const state = global.bombus;
    const census = state && state.census;
    const q = census && Object.prototype.hasOwnProperty.call(census.queens,name) && census.queens[name];
    if (!q || census.tick !== Game.time) return {status:'noCurrentQueen'};
    const budget = state.scheduler;
    const count = inquiries.get(q) || 0;
    if (count >= 4 || !budget || budget.tick !== Game.time || budget.mode === 'critical' ||
        (Number.isFinite(budget.budget) && Game.cpu.getUsed() >= budget.budget)) {
        return {status:'deferred'};
    }
    inquiries.set(q,count+1);
    return scheduler.measure('scenarios', () => scenarios.assess(q, request, Game.time));
};

module.exports.observe = function(name, index) {
    const snapshot = scheduler.measure('queenCensus', () => census.queenCensus(name, index));
    scheduler.measure('security', () => db.guard(name + '/security', () => {
        snapshot.security = security.assess(snapshot, index.tick);
    }));
    scheduler.afterCore(() => {
        if (index.queens[name] !== snapshot) return;
        const economicReady = scheduler.run('economist', name, () => db.guard(name + '/economist', () => {
            snapshot.inventory = economist.inventory(snapshot, index.tick);
            snapshot.flows = flows.observe(snapshot);
        }));
        const ready = scheduler.run('workforce', name, () => db.guard(name + '/workforce', () => {
            snapshot.composition = workforce.assessColony(snapshot.colony, snapshot.realm);
        }));
        const mapped = scheduler.run('logistics', name, () => db.guard(name + '/logistics', () => {
            snapshot.logistics = logistics.mapSupply(snapshot, index.tick);
        }));
        const lifecycleReady = scheduler.run('lifecycle', name, () => db.guard(name + '/lifecycle', () => {
            snapshot.lifecycle = workforce.forecastLifecycle(snapshot);
        }), {ready});
        const forecastReady = scheduler.run('forecast', name, () => db.guard(name + '/forecast', () => {
            snapshot.forecast = economics.forecast(snapshot);
        }), {ready:economicReady && lifecycleReady});
        scheduler.run('reserve', name, () => db.guard(name + '/reserve', () => {
            snapshot.reserve = reserves.assess(snapshot);
        }), {ready:forecastReady && mapped});
        const measured = scheduler.run('routes', name, () => db.guard(name + '/routes', () => {
            snapshot.logistics.performance = routes.measure(snapshot);
        }), {ready:mapped && ready && !!snapshot.activity});
        const assessed = scheduler.run('transport', name, () => db.guard(name + '/transport', () => {
            snapshot.logistics.transport = transport.assess(snapshot);
        }), {ready:measured && economicReady});
        const diagnosed = scheduler.run('diagnosis', name, () => db.guard(name + '/diagnosis', () => {
            snapshot.logistics.diagnosis = bottlenecks.diagnose(snapshot);
        }), {ready:assessed});
        scheduler.run('staffing', name, () => db.guard(name + '/staffing', () => {
            const result = index.queenObject[name].spawnResult;
            snapshot.staffing = workforce.recommendStaffing(snapshot, {
                worker:noHaulers, remoteWorker:noHaulers, collector:noCollector, drone:noDrones
            }, result && result.code === OK ? result.role : null);
        }), {ready:diagnosed && lifecycleReady});
        const indexed = scheduler.run('infrastructure', name, () => db.guard(name + '/infrastructure', () => {
            const report = runarchitect.realmInventory(snapshot);
            snapshot.realm.infrastructure = report;
            snapshot.hive.infrastructure = report.hive;
        }), {ready:mapped});
        scheduler.run('defensiveCapabilities', name, () => db.guard(name + '/defensiveCapabilities', () => {
            snapshot.security.defense = defense.assess(snapshot);
        }), {ready:indexed && ready && !!snapshot.security});
        scheduler.run('readiness', name, () => db.guard(name + '/readiness', () => {
            snapshot.security.readiness = readiness.assess(snapshot);
        }), {ready:!!(snapshot.security && snapshot.security.defense)});
        scheduler.run('exposure', name, () => db.guard(name + '/exposure', () => {
            snapshot.security.exposure = exposure.assess(snapshot);
        }), {ready:indexed && !!snapshot.security});
        if (snapshot.security && sustain.hasContacts(snapshot.security)) {
            scheduler.run('sustain', name, () => db.guard(name + '/sustain', () => {
                snapshot.security.sustain = sustain.assess(snapshot);
            }), {ready:!!snapshot.security.readiness});
            scheduler.run('survival', name, () => db.guard(name + '/survival', () => {
                snapshot.security.survival = survival.assess(snapshot);
            }), {ready:!!(snapshot.security.exposure && snapshot.security.sustain)});
        }
        scheduler.run('maintenance', name, () => db.guard(name + '/maintenance', () => {
            snapshot.realm.maintenance = runarchitect.maintenance(snapshot.realm.infrastructure);
        }), {ready:indexed});
        scheduler.run('construction', name, () => db.guard(name + '/construction', () => {
            snapshot.realm.construction = runarchitect.construction(snapshot.realm.infrastructure);
        }), {ready:indexed});
        scheduler.run('availability', name, () => db.guard(name + '/availability', () => {
            snapshot.realm.availability = runarchitect.availability(snapshot.realm.infrastructure);
        }), {ready:indexed});
    });
    return snapshot;
};

// Compare investments only after the treasury has reconciled commitments.
module.exports.assessInvestments = function(snapshot) {
    const {name, realm, contribution} = snapshot;
    const ready = !!(realm.availability && realm.construction && realm.maintenance &&
        snapshot.composition && contribution && contribution.local !== undefined);
    scheduler.run('investments', name, () => db.guard(name + '/investments', () => {
        const report = investments.assess(snapshot);
        if (report) snapshot.investments = report;
    }), {ready});
};

function planSpawns(queenName, queenObj) {
    var phase = determineQueenPhase(queenName);
    queenObj.phase = phase;
    var inactiveSpawns = queenObj.inactiveSpawns;
    var energyMax = queenObj.energyMax;
    var order = queenObj.imperialOrder.type;
    var bees = queenObj.bees;
    var supplied = queenObj.harvestedSources.some(id => queenObj.hauledSourceObject[id]);
    var stocked = queenObj.storage && Game.getObjectById(queenObj.storage).store.energy > 0;
    queenObj.recovering = !(supplied && (!queenObj.storage || bees.drone)) &&
        !(stocked && bees.drone);
    if (queenObj.recovering && !bees.starter) {
        // Save enough energy for a self-sufficient starter, even with idle specialists.
        if (inactiveSpawns.length && queenObj.energyNow >= creepCreator.minimumCost('starter')) {
            creepCreator(inactiveSpawns[0], 'starter', 1, queenName);
        }
        return;
    }

    if(inactiveSpawns.length > 0){

        var beeLevel = queenObj.recovering ? 1 : calculateLevel(energyMax, queenName);
        db.vLog("Bee level is " + beeLevel);

        var spawnCheck = false;
        var imperialAttack = false;
        if (Memory.census.empireObject.liveAttacks){
            if (Memory.census.empireObject.liveAttacks.length>0){
                imperialAttack = true;
            }
        }
        spawnCheck = normalEconomySpawning(queenName, beeLevel, phase);
        // Save for an essential body instead of spending on discretionary roles.
        if (queenObj.recovering || (queenObj.spawnResult &&
            queenObj.spawnResult.code === ERR_NOT_ENOUGH_ENERGY)) return;
        if (!spawnCheck && imperialAttack){
            spawnCheck = imperialAttackSpawning(queenName, beeLevel, phase);
        }
        if (!spawnCheck){
            spawnCheck = maintenanceSpawning(queenName, beeLevel, phase);
        }
        if (!spawnCheck && phase == "summer" && order == "expand"){
            spawnCheck = scoutSpawning(queenName, beeLevel, phase);
        }
        if (!spawnCheck && (phase == "summer" || phase == "fall") && order == "capture"){
            spawnCheck = captureSpawning(queenName, beeLevel, phase);
        }
        if (!spawnCheck && phase == "summer"){
            spawnCheck  = remoteEconomySpawning(queenName, beeLevel, phase);
        }

    }
    else{
        db.vLog("There are no inactive spawns.")
    }

}

function normalEconomySpawning(queenName, beeLevel, phase){

    var queenObject = Memory.census.queenObject[queenName];
    var bees = queenObject.bees;
    var inactiveSpawn = queenObject.inactiveSpawns[0];
    var droneArray = bees.drone;
    var upgraderArray = bees.upgrader;

    var hauledSourceObject = queenObject.hauledSourceObject;
    var storage = queenObject.storage;
    var localSources = queenObject.localSources;
    var unharvestedSourceArray = localSources.filter(id => !queenObject.harvestedSources.includes(id));

    if (storage && droneArray == undefined){
        return creepCreator(inactiveSpawn,
            'drone',
            1,
            queenName
        );
    }
    // Which should give us everyting we need.
    // So, for all our local sources:
    for (var source in localSources){
        // If we there are no harvesters assinged to this source...
        if (unharvestedSourceArray.includes(localSources[source])){
            // Create a harvester bee and set it loose on the source.
            // Return cuz we're done.
            var container = common.findContainerIDFromSource(localSources[source]);

            var assignment = {source: localSources[source]};
            if (container) assignment.pickupID = container;
            return creepCreator(inactiveSpawn, 'harvester', beeLevel, queenName, assignment);
        }
        // If we HAVE a real storage, we can be more specialized, and therefore, CPU efficent.
        // else if (storage) was here, but this all seems crazy.
        else if (storage){
            if(!hauledSourceObject[localSources[source]] || hauledSourceObject[localSources[source]].length < noCollector){
                return creepCreator(inactiveSpawn,
                                    'collector',
                                    beeLevel,
                                    queenName,
                                    {'source':localSources[source],
                                    'storage': storage}
                                );
            }
        }
        // If not, haulers do basically everything.
        else if (!hauledSourceObject[localSources[source]] || hauledSourceObject[localSources[source]].length < noHaulers){
            // Otherwise, if hauledSourceObject doesn't have a value withe the key
            // of source, we know that source doesn't have haulers.
            // If it does, but he count is below our const, we still need more.
            return creepCreator(inactiveSpawn,
                'worker',
                beeLevel,
                queenName,
                {'source':localSources[source]}
            );
        }
    }
    noUpgraders = 1;
    if (storage){
        var storEng = Game.getObjectById(storage).store.energy;
        if (storEng > 250000){
            noUpgraders++;
        }
        if (storEng > 500000){
            noUpgraders++;
        }
        if (storEng > 750000){
            noUpgraders++;
        }
    }
    if (upgraderArray == undefined){
        return creepCreator(inactiveSpawn,
                            'upgrader',
                            1,
                            queenName
                        );
    }
    if (droneArray == undefined && queenObject["energyNow"] < 301 && storage){
        return creepCreator(inactiveSpawn,
                            'drone',
                            1,
                            queenName
                        );
    }
    else if ((droneArray == undefined || droneArray.length < noDrones) && storage){
        return creepCreator(inactiveSpawn,
                            'drone',
                            beeLevel,
                            queenName
                        );
    }
    else if (upgraderArray.length < noUpgraders){
        return creepCreator(inactiveSpawn,
                            'upgrader',
                            beeLevel,
                            queenName
                        );
    }
    return false;
};

function maintenanceSpawning(queenName, beeLevel, phase){

    var carpenterArray = Memory.census.queenObject[queenName].bees.carpenter;
    var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
    var level = Memory.census.queenObject[queenName].level;
    var noCarpenters = 1;
    if (phase == "summer"){
        noCarpenters++;
    }

    if (level > 1){
        if (carpenterArray && carpenterArray.length < noCarpenters || (!carpenterArray && noCarpenters > 0)){
            return creepCreator(           inactiveSpawn,
                                    'carpenter',
                                    beeLevel,
                                    queenName
                                );
        }
    }
    return false;
}

function imperialAttackSpawning(queenName, beeLevel, phase){
    var liveAttacks = Memory.census.empireObject.liveAttacks;
    for (attack in liveAttacks){
        var attackRoom = Memory.census.empireObject.liveAttacks[attack].room;
        var deckBees = Memory.census.empireObject.liveAttacks[attack].beesOnDeck;
        for (swarm in deckBees){
            var swarmBees = deckBees[swarm].swarmBees;
            if (swarmBees[0]){
                var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
                var created = creepCreator(           inactiveSpawn,
                                        deckBees[swarm].swarmBees[0],
                                        beeLevel,
                                        queenName,
                                        {
                                            "targetRoom": attackRoom,
                                            "swarmName": deckBees[swarm].swarmName
                                        }
                );
                if (created){
                    swarmBees.shift();
                }
                return created;
            }
        }
    }
    return false;
}

function scoutSpawning(queenName, beeLevel, phase){
    var scoutArray = Memory.census.queenObject[queenName].bees.scout;
    var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
    if (Memory.census.queenObject[queenName].imperialOrder.type == "expand"){
        var noScouts = 1;
        if (scoutArray && scoutArray.length < noScouts || (!scoutArray && noScouts > 0)){

            return creepCreator(           inactiveSpawn,
                                    'scout',
                                    beeLevel,
                                    queenName,
                                    {'mission':'expand'}
                                );

        }
    }
    return false;
    // var scoutArray = Memory.census.queenObject[queenName].bees.scout;
    // var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
    // var remoteRooms = Memory.census.queenObject[queenName].remoteRooms;

    // var exits = Game.map.describeExits(queenName);
    // var incompleteBool = 0;

    // for (var exit in exits){
    //     if (!remoteRooms[exits[exit]]){
    //         incompleteBool = 1;
    //     }
    //     else if (!remoteRooms[exits[exit]].armComplete){
    //         incompleteBool = 1;
    //     }
    // }

    // var noScouts = 1;

    // if (incompleteBool){
    //     if (scoutArray && scoutArray.length < noScouts || (!scoutArray && noScouts > 0)){
    //         creepCreator(           inactiveSpawn,
    //                                 'scout',
    //                                 1,
    //                                 queenName,
    //                                 {'mission':'remote'}
    //                             );
    //         return true;
    //     }
    // }
    // return false;
}

function captureSpawning(queenName, beeLevel, phase){
    var territoryObject = Memory.census.queenObject[queenName].territoryObject;
    var target = Memory.census.queenObject[queenName].imperialOrder.target;

    var captureArray = Memory.census.queenObject[queenName].bees.captor;
    var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
    if(typeof captureArray == 'undefined'){
        return creepCreator(inactiveSpawn,
                                    'captor',
                                    beeLevel,
                                    queenName,
                                    {'targetRoom':target}
                                );
    }
    var captorBuilderArray = Memory.census.queenObject[queenName].bees.captorBuilder;
    if (typeof captorBuilderArray == 'undefined' ||
    captorBuilderArray.length < 4){
        return creepCreator(inactiveSpawn,
                                    'captorBuilder',
                                    beeLevel,
                                    queenName,
                                    {'targetRoom':target}
                                );
    }
}

function remoteEconomySpawning(queenName, beeLevel, phase){
    var remoteRooms = Memory.census.queenObject[queenName].remoteRooms;
    var inactiveSpawn = Memory.census.queenObject[queenName].inactiveSpawns[0];
    for (var room in remoteRooms){
        if (remoteRooms[room].owner == false && remoteRooms[room].sources.length > 0){
            if (remoteRooms[room].reserverBee){
                var sources = remoteRooms[room].sources;
                var harvestedSourceArray = [];
                harvestedSourceArray = remoteRooms[room].harvestedSources;
                var hauledSourceObject = remoteRooms[room].hauledSourceObject;
                if (!hauledSourceObject){
                    hauledSourceObject = {};
                }
                for (var source in sources){
                    if (!harvestedSourceArray || !harvestedSourceArray.includes(sources[source].id)){
                        return creepCreator(inactiveSpawn,
                            'remoteHarvester',
                            beeLevel,
                            queenName,
                            {'source':sources[source],
                            'remoteRoom': room
                            }
                        );
                    }
                    else if (!hauledSourceObject[sources[source].id] || hauledSourceObject[sources[source].id].length < noHaulers){
                        return creepCreator(inactiveSpawn,
                            'remoteWorker',
                            beeLevel,
                            queenName,
                            {'source':sources[source],
                            'remoteRoom': room
                            }
                        );
                    }
                }
            }
            else {
                return creepCreator(inactiveSpawn,
                    'reserver',
                    beeLevel,
                    queenName,
                    {'remoteRoom': room}
                );
            }
        }
    }
    return false;
}

// A simple check, based on our max energy storage, on how advanced we want our creeps to be.
function calculateLevel(energyMax, queenName){
    if (energyMax < 550 || Game.rooms[queenName].find(FIND_MY_CREEPS).length <= 2){
        return 1;
    }
    else if (550 <=  energyMax && energyMax < 800){
        return 2;
    }
    else if (800 <= energyMax && energyMax < 1300){
        return 3;
    }
    else if (1300 <= energyMax){
        return 4;
    }
};

function determineQueenPhase(queenName){

    // A queen has a few different phases depending on where we are
    // in the process of building a hive.

    var queenLevel = Memory.census.queenObject[queenName].level;
    var storage = Memory.census.queenObject[queenName].storage;

    // If we're below level 4, or we don't have a storage,
    // we're still in a growth phase and we should consider it
    // "Spring".
    var storEng = 0;
    if (storage){
        storEng = Game.getObjectById(storage).store.energy
    }
    if (Memory.census.queenObject[queenName].imperialOrder.type == "fall"){
        return "fall";
    }
    else if (queenLevel >= 4 && storEng > 10000){
        return "summer";
    }
    else{
        return "spring";
    }
}
