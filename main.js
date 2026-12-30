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
const governance = require('queen.governance');
const decisions = require('queen.decisions');
const dispatches = require('empress.dispatches');
const runEmpress = require('empress');
const runCaptain = require('empress.captain');
const treasury = require('empress.treasury');
const projects = require('empress.projects');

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
    let records;
    scheduler.measure('governance', () => db.guard('governance', () => {
        records = governance.reconcile(Memory);
    }));
    scheduler.run('empress', null, () => db.guard('empress', runEmpress), {urgent:runEmpress.needsReview(queens)});
    projects.prepare(global.bombus.census);
    scheduler.measure('queens', () => {
        for (const name in queens) {
            db.guard(name + '/queen', () => runQueen(name, records && records[name]));
        }
    });
    scheduler.measure('captain', () => db.guard('captain', runCaptain));

    // Only discretionary analysis can be refused for lack of CPU.
    scheduler.run('activity', null, () => db.guard('activity',
        () => activity.finish(global.bombus.census.queens)));
    scheduler.drain();
    const census = global.bombus.census;
    scheduler.run('treasury', null, () => db.guard('treasury', () => {
        census.treasury = treasury.summarize(census, Memory.census, Memory.bombusCommitments);
    }));
    for (const name in census.queens) {
        scheduler.afterCore(() => {
            runQueen.assessEconomicHealth(census.queens[name], census.tick);
            runQueen.assessResilience(census.queens[name], census.tick);
            runQueen.assessThreatSeverity(census.queens[name], census.tick);
            runQueen.assessInvestments(census.queens[name]);
            runQueen.assessDevelopmentPotential(census.queens[name], census.tick, {
                attack:Memory.census.empireObject.liveAttacks.length > 0,
                order:queens[name].imperialOrder.type
            });
            runQueen.assessImperialCapacity(census.queens[name], census.tick);
            runQueen.assessRealm(census.queens[name], census.tick);
            runQueen.assessSeason(census.queens[name], census.tick, queens[name], records && records[name]);
            runQueen.identifyConcerns(census.queens[name], census.tick);
            runQueen.assessContention(census.queens[name], census.tick);
            runQueen.assessProtections(census.queens[name], census.tick, records && records[name]);
            runQueen.openDeliberation(census.queens[name], census.tick, records && records[name]);
            if (records && records[name]) {
                projects.review(census.queens[name],records[name]);
                runQueen.finishSpawns(records[name], census.queens[name], queens[name], census.tick);
                scheduler.measure('decisions', () => db.guard(name + '/decisions', () =>
                    decisions.capture(records[name], census.queens[name], queens[name], census.tick)));
            }
        });
    }
    scheduler.drain();
    scheduler.run('capacitySummary', null, () => db.guard('capacitySummary', () => {
        census.imperialCapacity = treasury.summarizeCapacity(census);
    }), {ready:!!census.treasury});
    scheduler.measure('dispatches', () => db.guard('dispatches', () => dispatches.publish(records)));
}

module.exports.loop = function () {
    scheduler.begin();
    Object.assign(global.bombus, dispatches.commands, projects.commands);
    global.bombus.explain = decisions.explain;
    try {
        runTick();
    } finally {
        scheduler.finish();
    }
};
