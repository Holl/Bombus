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

module.exports.loop = function () {
    // Defense uses visible rooms directly, even if the census cannot complete.
    for (const name in Game.rooms) {
        const controller = Game.rooms[name].controller;
        if (controller && controller.my) {
            db.guard(name + '/defense', () => runQueen.defend(name));
        }
    }
    if (!db.guard('census', () => runCensus(runQueen.observe)) || Memory.census.tick !== Game.time) return;

    db.guard('empress', runEmpress);
    for (const name in Memory.census.queenObject) {
        db.guard(name + '/queen', () => runQueen(name));
    }
    db.guard('captain', runCaptain);
    db.guard('activity', () => activity.finish(global.bombus.census.queens));
    Memory.bombusStats = {tick: Game.time, cpu: Game.cpu.getUsed(), bucket: Game.cpu.bucket};
};
