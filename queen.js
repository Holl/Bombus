const workOrders = require('queen.workOrders');
const spawning = require('queen.spawning');
const retirement = require('queen.retirement');
const allocation = require('queen.allocation');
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
const economicHealth = require('queen.economicHealth');
const independence = require('queen.independence');
const resilience = require('queen.resilience');
const threatSeverity = require('queen.threatSeverity');
const developmentPotential = require('queen.developmentPotential');
const imperialCapacity = require('queen.imperialCapacity');
const assessment = require('queen.assessment');
const protections = require('queen.protections');
const deliberation = require('queen.deliberation');
const orders = require('queen.orders');
const handoff = require('queen.handoff');
const contention = require('queen.contention');
const concerns = require('queen.concerns');
const season = require('queen.season');
const investments = require('queen.investments');
const workforce = require('queen.workforce');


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

module.exports = function(queenName, record){
    db.vLog("~~~~~~~~| Queen:" + queenName + " |~~~~~~~~");
    var queenObj = Memory.census.queenObject[queenName]
    db.vLog("Level "+queenObj['level']+".")
    db.vLog("Hostile power is currently " + queenObj['hostilePower'] +".");
    db.vLog("Currently "+queenObj["energyNow"]+" out of a possible "+queenObj["energyMax"]+ " energy.")
    const q = global.bombus?.census?.queens[queenName];
    if (record && record.handoffs) scheduler.measure('handoffs', () =>
        db.guard(queenName + '/handoff', () => handoff.observe(record,q,Game.time)));
    // Keep the historical phase visible for comparison only.
    queenObj.phase = determineQueenPhase(queenName);
    if (q) scheduler.measure('spawning', () =>
        db.guard(queenName + '/spawn', () => spawning.begin(record,q,queenObj)));
    let allowance;
    if (q) db.guard(queenName + '/upgradeBudget', () => {
        allowance = allocation.open(record,q,queenObj,Game.time);
    });
    // Pass a tick-local view to the roles. Claims never enter Memory.census.
    let hive = queenObj;
    if (q) scheduler.measure('workOrders', () => db.guard(queenName + '/workOrders', () => {
        q.workOrders = workOrders.publish(q,queenObj,record,Game.time);
        hive = {...queenObj,workOrders:q.workOrders,fiscal:q.fiscal};
    }));
    scheduler.measure('bees', () => {
        for (const role in roles) {
            if (!queenObj.bees[role]) continue;
            db.guard(queenName + '/' + role, () => roles[role](queenName, hive, role === 'upgrader' ? allowance : undefined));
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
        // A validated order gets one prompt recheck, still subject to CPU limits.
        const urgent = !!(snapshot.spawnOpportunity && snapshot.spawnOpportunity.refresh);
        const economicReady = scheduler.run('economist', name, () => db.guard(name + '/economist', () => {
            snapshot.inventory = economist.inventory(snapshot, index.tick);
            snapshot.flows = flows.observe(snapshot);
        }), {urgent});
        const ready = scheduler.run('workforce', name, () => db.guard(name + '/workforce', () => {
            snapshot.composition = workforce.assessColony(snapshot.colony, snapshot.realm);
        }), {urgent});
        const mapped = scheduler.run('logistics', name, () => db.guard(name + '/logistics', () => {
            snapshot.logistics = logistics.mapSupply(snapshot, index.tick);
        }), {urgent});
        const lifecycleReady = scheduler.run('lifecycle', name, () => db.guard(name + '/lifecycle', () => {
            snapshot.lifecycle = workforce.forecastLifecycle(snapshot);
        }), {ready,urgent});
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
                worker:2, remoteWorker:2, collector:1, drone:2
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
        scheduler.run('independence', name, () => db.guard(name + '/independence', () => {
            snapshot.independence = independence.assess(snapshot, index.tick);
        }), {ready:measured && !!snapshot.reserve && !!snapshot.realm.maintenance});
    });
    return snapshot;
};

// These judgments use the Queen's share of the reconciled imperial ledger.
module.exports.assessEconomicHealth = function(snapshot, tick) {
    const {name, contribution, flows, forecast, reserve} = snapshot;
    scheduler.run('economicHealth', name, () => db.guard(name + '/economicHealth', () => {
        snapshot.economicHealth = economicHealth.assess(snapshot, tick);
    }), {ready:!!(contribution && flows && forecast && reserve)});
};

module.exports.assessResilience = function(snapshot, tick) {
    const {name, independence, economicHealth, logistics} = snapshot;
    scheduler.run('resilience', name, () => db.guard(name + '/resilience', () => {
        snapshot.resilience = resilience.assess(snapshot, tick);
    }), {ready:!!(independence && economicHealth && logistics && logistics.transport)});
};

module.exports.assessThreatSeverity = function(snapshot, tick) {
    scheduler.run('threatSeverity', snapshot.name, () => db.guard(snapshot.name + '/threatSeverity', () => {
        snapshot.threatSeverity = threatSeverity.assess(snapshot, tick);
    }), {ready:!!snapshot.security});
};

module.exports.assessInvestments = function(snapshot) {
    const {name, realm, contribution} = snapshot;
    const ready = !!(realm.availability && realm.construction && realm.maintenance &&
        snapshot.composition && contribution && contribution.local !== undefined);
    scheduler.run('investments', name, () => db.guard(name + '/investments', () => {
        const report = investments.assess(snapshot);
        if (report) snapshot.investments = report;
    }), {ready});
};

module.exports.assessDevelopmentPotential = function(snapshot, tick, imperial) {
    const {name, investments, independence, economicHealth, resilience, threatSeverity} = snapshot;
    scheduler.run('developmentPotential', name, () => db.guard(name + '/developmentPotential', () => {
        snapshot.developmentPotential = developmentPotential.assess(snapshot, tick, imperial);
    }), {ready:!!(investments && independence && economicHealth && resilience && threatSeverity)});
};

module.exports.assessImperialCapacity = function(snapshot, tick) {
    const {name, contribution, investments, independence, economicHealth, resilience, threatSeverity} = snapshot;
    scheduler.run('imperialCapacity', name, () => db.guard(name + '/imperialCapacity', () => {
        snapshot.imperialCapacity = imperialCapacity.assess(snapshot, tick);
    }), {ready:!!(contribution && investments && independence && economicHealth && resilience && threatSeverity)});
};

module.exports.assessRealm = function(snapshot, tick) {
    scheduler.run('assessment', snapshot.name, () => db.guard(snapshot.name + '/assessment', () => {
        snapshot.assessment = assessment.assess(snapshot, tick);
    }));
};

module.exports.identifyConcerns = function(snapshot, tick) {
    scheduler.run('concerns', snapshot.name, () => db.guard(snapshot.name + '/concerns', () => {
        snapshot.priorityCandidates = concerns.identify(snapshot,tick);
    }), {ready:!!snapshot.assessment && snapshot.assessment.tick === tick});
};

module.exports.assessContention = function(snapshot, tick) {
    const review = snapshot.priorityCandidates;
    if (!review || review.tick !== tick || !review.relationships.questions.length) return;
    scheduler.run('contention', snapshot.name, () => db.guard(snapshot.name + '/contention', () => {
        snapshot.contention = contention.assess(snapshot,tick);
    }));
};

module.exports.assessProtections = function(snapshot, tick, record) {
    if (!snapshot.priorityCandidates) return;
    scheduler.run('protections', snapshot.name, () => db.guard(snapshot.name + '/protections', () => {
        snapshot.protections = protections.assess(snapshot,tick,record);
    }));
};

module.exports.openDeliberation = function(snapshot, tick, record) {
    const ready = !!snapshot.protections && snapshot.protections.tick === tick &&
        snapshot.protections.queen === snapshot.name && !!snapshot.protections.reign;
    scheduler.run('deliberation', snapshot.name, () => db.guard(snapshot.name + '/deliberation', () => {
        const review = deliberation.open(snapshot,tick,record);
        if (review) snapshot.deliberation = review;
    }), {ready});
    if (record && (record.orders.length || (snapshot.deliberation && snapshot.deliberation.harvester))) {
        db.guard(snapshot.name + '/orders', () => orders.reconcile(record,snapshot,tick));
    }
};

module.exports.assessSeason = function(snapshot, tick, legacy, governance) {
    const prior = (governance ? governance.season : legacy.season) || {};
    const opening = prior.current === 'spring' && !!snapshot.realm.home.storage;
    const urgent = opening || ((prior.current !== 'winter' || prior.proposed !== 'winter') &&
        !!season.emergency(snapshot,tick,prior));
    scheduler.run('season', snapshot.name, () => db.guard(snapshot.name + '/season', () => {
        legacy.season = season.assess(snapshot,tick,prior,scheduler.seasonInterval());
        if (governance) governance.season = legacy.season;
    }), {urgent,ready:urgent || !!(snapshot.assessment && snapshot.independence)});
    const saved = legacy.season;
    snapshot.season = {...saved,current:saved && saved.current || null,legacyPhase:legacy.phase,
        differs:saved && saved.current && legacy.phase ? saved.current !== legacy.phase : null};
};

module.exports.finishSpawns = function(record,q,room,tick) {
    db.guard(q.name + '/allocation', () => allocation.review(record,q,room,tick));
    scheduler.measure('spawning', () => db.guard(q.name + '/execute', () =>
        spawning.finish(record,q,room,tick)));
    if (room.storage && room.bees.worker?.length) {
        db.guard(q.name + '/retirement', () => retirement.review(record,q,room,tick));
    }
};

function determineQueenPhase(name) {
    const room = Memory.census.queenObject[name];
    if (room.imperialOrder.type === 'fall') return 'fall';
    return room.level >= 4 && room.storedEnergy > 10000 ? 'summer' : 'spring';
}
