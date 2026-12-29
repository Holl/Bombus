const census = require('tools.census');

// Local tower response runs before the full Census, even in recovery.
function defend(queenName) {
    const room = Game.rooms[queenName];
    const target = census.visibleHostiles(room)[0];
    if (!target) return;
    const username = target.owner.username;
    if (username === 'staxwell' || username === 'Huggable_Shark') return;
    const towers = room.find(FIND_MY_STRUCTURES, {filter:{structureType:STRUCTURE_TOWER}});
    towers.forEach(tower => tower.attack(target));
}

module.exports = {defend};
