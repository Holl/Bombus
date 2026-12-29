var db = require('tools.debug');
const {infrastructureRecords} = require('tools.census');

module.exports = function(queenName){
	levelUpConstruction(queenName);
}

// Index one room's Census for the Architect. The level-up builder below
// remains an independent action and never depends on this optional report.
const functionsByType = {
    spawn:'spawning', extension:'spawning',
    road:'transport', container:'transport', link:'transport',
    storage:'storage', terminal:'storage',
    tower:'defense', rampart:'defense', constructedWall:'defense',
    extractor:'industry', lab:'industry', factory:'industry', powerSpawn:'industry',
    observer:'observation', nuker:'offense'
};

function group(index, key, kind, id) {
    const entry = index[key] || (index[key] = {built:0, sites:0, structureIds:[], siteIds:[]});
    entry[kind]++;
    if (id) entry[kind === 'built' ? 'structureIds' : 'siteIds'].push(id);
}

function indexRoom(room, records, logistics) {
    const totals = {built:0, sites:0};
    const byId = Object.create(null), byTile = Object.create(null);
    const byType = Object.create(null), byFunction = Object.create(null);
    const missing = {id:0, type:0, position:0};
    function index(item, kind) {
        const type = item.type || 'unknown';
        const purpose = functionsByType[type] || 'other';
        const id = item.id;
        totals[kind]++;
        group(byType, type, kind, id);
        group(byFunction, purpose, kind, id);
        if (!item.type) missing.type++;
        if (!id) missing.id++;
        else byId[id] = {kind, purpose, record:item};
        if (!Number.isInteger(item.x) || !Number.isInteger(item.y)) {
            missing.position++;
        } else if (id) {
            // Roads, ramparts and their underlying structures can share a tile.
            const key = item.x + ',' + item.y;
            (byTile[key] || (byTile[key] = [])).push(id);
        }
    }
    for (const structure of records.structures) index(structure, 'built');
    for (const site of records.sites) index(site, 'sites');

    // Link source infrastructure without counting shared containers twice.
    const sources = {};
    for (const source of room.sources) {
        const route = logistics.sources[source.id];
        sources[source.id] = {x:source.x, y:source.y,
            containers:route.containers.filter(id => byId[id]),
            containerSites:route.sites.filter(id => byId[id])};
    }
    return {tick:logistics.tick, room:room.name, totals, byType, byFunction, byId, byTile,
        missing, sources, controller:{id:room.controllerId, level:room.level,
            x:room.controllerX, y:room.controllerY}};
}

function inventory(snapshot) {
    return indexRoom(snapshot.realm.home, snapshot.hive, snapshot.logistics);
}
module.exports.inventory = inventory;
module.exports.maintenance = require('queen.maintenance').assess;
module.exports.construction = require('queen.construction').forecast;

// Geography and purpose overlap. Road groups reference the same room records,
// including the home stretch of the network, without adding them to totals twice.
module.exports.realmInventory = function(snapshot) {
    const {realm, logistics} = snapshot;
    const hive = inventory(snapshot);
    const remotes = {}, roads = {};
    const summary = {built:0, sites:0, roads:0, roadSites:0, excludedRooms:[], complete:true};

    function include(report) {
        const group = report.byType.road ||
            {built:0, sites:0, structureIds:[], siteIds:[]};
        roads[report.room] = group;
        summary.built += report.totals.built;
        summary.sites += report.totals.sites;
        summary.roads += group.built;
        summary.roadSites += group.sites;
    }

    include(hive);
    for (const name in realm.remotes) {
        const {observation, lastSeen = null} = realm.remotes[name];
        const status = logistics.rooms[name].status;
        const entry = remotes[name] = {status,
            lastSeen:observation.visible ? logistics.tick : lastSeen, inventory:null};
        if (status !== 'visible') {
            summary.complete = false;
            summary.excludedRooms.push(name);
            roads[name] = null;
            continue;
        }
        entry.inventory = indexRoom(observation, infrastructureRecords(observation), logistics);
        include(entry.inventory);
    }
    return {tick:logistics.tick, hive, remotes, roads, summary};
};

// This is the functionality that adds contruction projects
// once we level up.
function levelUpConstruction(queenName){
    var levelUp = Memory.census.queenObject[queenName].levelUpBool;
	if (levelUp){
        var level = Memory.census.queenObject[queenName].level
        console.log("Level up!")
		var thisRoom = Game.rooms[queenName];
		var spawnPos =  thisRoom.find(FIND_MY_SPAWNS)[0].pos;
		switch (level){
			case 1:
				console.log("This shouldn't ever happen.");
				break;
			case 2:
				createDiamond(thisRoom, spawnPos.x, spawnPos.y-1);
				break;
			case 3:
				thisRoom.getPositionAt(spawnPos.x-2, spawnPos.y-2).createConstructionSite(STRUCTURE_TOWER);
				createDiamond(thisRoom, spawnPos.x, spawnPos.y+5);
				roadsToRoam(thisRoom, spawnPos);

				break;
			case 4:
				thisRoom.getPositionAt(spawnPos.x+2, spawnPos.y-2).createConstructionSite(STRUCTURE_STORAGE);
				createDiamond(thisRoom, spawnPos.x-3, spawnPos.y+2);
				createDiamond(thisRoom, spawnPos.x+3, spawnPos.y+2);
				break;
		}
	}
}

function createDiamond(room, x, y){
	room.createConstructionSite(x,y-1,STRUCTURE_EXTENSION);
	room.createConstructionSite(x,y-2,STRUCTURE_EXTENSION);
	room.createConstructionSite(x+1,y-2,STRUCTURE_EXTENSION);
	room.createConstructionSite(x-1,y-2,STRUCTURE_EXTENSION);
	room.createConstructionSite(x,y-3,STRUCTURE_EXTENSION);
	room.createConstructionSite(x,y,STRUCTURE_ROAD);
	room.createConstructionSite(x-1,y-1,STRUCTURE_ROAD);
	room.createConstructionSite(x+1,y-1,STRUCTURE_ROAD);
	room.createConstructionSite(x+2,y-2,STRUCTURE_ROAD);
	room.createConstructionSite(x-2,y-2,STRUCTURE_ROAD);
	room.createConstructionSite(x+1,y-3,STRUCTURE_ROAD);
	room.createConstructionSite(x-1,y-3,STRUCTURE_ROAD);
	room.createConstructionSite(x,y-4,STRUCTURE_ROAD);
}

function roadsToRoam(room, spawnPos){
	var spawnX = spawnPos.x;
	var spawnY = spawnPos.y;

	var startX = 0;
	var startY = 0;

	var sources = room.find(FIND_SOURCES);

	for (var source in sources){
		var sourcePos = sources[source].pos;
		if (sourcePos.y<=spawnY){
			startY = spawnY-3;
		}
		else{
			startY = spawnY+3;
		}
		if (sourcePos.x<=spawnX){
			startX = spawnX - 2;
		}
		else{
			startX = spawnX + 2;
		}
		buildRoad(room, startX, startY, sourcePos.x, sourcePos.y);
	}
	var controllerPos = room.controller.pos;
	if (controllerPos.y<=spawnY){
		startY = spawnY-3;
	}
	else{
		startY = spawnY+3;
	}
	if (controllerPos.x<=spawnX){
		startX = spawnX - 2;
	}
	else{
		startX = spawnX + 2;
	}
	buildRoad(room, startX, startY, controllerPos.x, controllerPos.y);
}

function buildRoad(room, startX, startY, endX, endY){
	var route = room.getPositionAt(startX,startY).findPathTo(endX,endY, {ignoreCreeps:true, ignoreRoads:true});
	route.pop();
	for (var point in route){
		room.getPositionAt(route[point].x,route[point].y).createConstructionSite(STRUCTURE_ROAD);
	}
}