// 
//   Bombus AI
//     _  _
//    | )/ )
// \\ |//,' __
// (")(_)-"()))=-
//    (\\
// 

// Bombus AI is a screeps AI, designed as an imagined cluster of bee hives.

var db = require('tools.debug');
const activity = require('tools.activity');

var runCensus = require('counselor.census');
var runQueen = require('ai.queen')
var runEmpress =  require('ai.empress');
var runCaptain =  require('counselor.captain');

const treasury = require('counselor.treasury');
const scheduler = require('counselor.scheduler');

// Existing orders remain in Memory between strategic reviews. End successful
// captures promptly so an old order does not keep requesting settlement Bees.
function needsReview(queens) {
    if (Memory.census.empireObject.ownedRooms.length >= Game.gcl.level) return false;
    for (const name in queens) {
        const queen = queens[name];
        const order = queen.imperialOrder;
        const target = queens[order.target];
        if (order.type === 'capture' && target && target.energyMax >= 800) return true;
    }
    return false;
}

function runTick() {
    scheduler.measure('defense', () => {
        for (const name in Game.rooms) {
            const controller = Game.rooms[name].controller;
            if (controller && controller.my) {
                db.guard(name + '/defense', () => runQueen.defend(name));
            }
        }
    });
    const ready = scheduler.measure('imperialCensus',
        () => db.guard('census', () => runCensus(runQueen.observe)));
    if (!ready || Memory.census.tick !== Game.time) return;

    const queens = Memory.census.queenObject;
    scheduler.run('empress', null, () => db.guard('empress', runEmpress), {urgent:needsReview(queens)});
    scheduler.measure('queens', () => {
        for (const name in queens) {
            db.guard(name + '/queen', () => runQueen(name));
        }
    });
    scheduler.measure('captain', () => db.guard('captain', runCaptain));

    // Only discretionary analysis can be refused for lack of CPU.
    scheduler.run('activity', null, () => db.guard('activity',
        () => activity.finish(global.bombus.census.queens)));
    scheduler.drain();
    scheduler.run('treasury', null, () => db.guard('treasury', () => {
        const census = global.bombus.census;
        census.treasury = treasury.summarize(census, Memory.census, Memory.bombusCommitments);
    }));
}

module.exports.loop = function () {
    scheduler.begin();
    try {
        runTick();
    } finally {
        scheduler.finish();
    }
};
