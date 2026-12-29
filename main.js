// 
//   Bombus AI
//     _  _
//    | )/ )
// \\ |//,' __
// (")(_)-"()))=-
//    (\\
// 

// Bombus AI is a screeps AI, designed as an imagined cluster of bee hives.

const db = require('tools.debug');
const activity = require('tools.activity');
const runCensus = require('tools.census');
const scheduler = require('tools.scheduler');
const runQueen = require('queen');
const runEmpress = require('empress');
const runCaptain = require('empress.captain');
const treasury = require('empress.treasury');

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
    scheduler.run('empress', null, () => db.guard('empress', runEmpress), {urgent:runEmpress.needsReview(queens)});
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
    for (const name in global.bombus.census.queens) {
        scheduler.afterCore(() => runQueen.assessInvestments(global.bombus.census.queens[name]));
    }
    scheduler.drain();
}

module.exports.loop = function () {
    scheduler.begin();
    try {
        runTick();
    } finally {
        scheduler.finish();
    }
};
