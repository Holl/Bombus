// Test one existing response in isolation. These findings neither authorize
// action nor promise success. Combined demands belong to later deliberation.
const units = n => Number.isSafeInteger(n) && n >= 0;
const finding = (status,reason,details) => ({status,reason,details:details || {}});
const ready = (reason,d) => finding('ready',reason,d);
const prepare = (reason,d) => finding('needsPreparation',reason,d);
const blocked = (reason,d) => finding('blocked',reason,d);
const unknown = (reason,d) => finding('unknown',reason,d);

function replacement(q,p,tick,recovery) {
    const life = q.lifecycle;
    if (!life || life.tick !== tick) return unknown('missingLifecycle');
    const job = life.replacements && life.replacements.find(j => j.name === p.subject.bee);
    if (!job) return unknown('missingReplacement');
    const d = {cost:job.cost,startIn:job.startIn,latestStart:job.latestStart,spawn:job.spawn,spawnOnly:job.spawnOnly,
        ttl:job.ttl,spawnTicks:job.spawnTicks,travelMin:job.travelMin};
    if (job.blocked === 'bodyExceedsCapacity') return blocked(job.blocked,d);
    if (life.summary && life.summary.activeSpawns === 0) return blocked('noOperationalSpawn',d);
    if (job.blocked || !units(job.startIn) || !Number.isSafeInteger(job.latestStart)) {
        return unknown('missingSpawnSchedule',d);
    }
    if (job.startIn > job.latestStart) return blocked('queueMissesDeadline',d);
    if (job.spawnOnly !== false) return unknown('travelTimeUnknown',d);
    if (!recovery || !units(recovery.ready) || !units(job.cost)) return unknown('missingSpawnEnergy',d);
    // An accepted spawn uses this tick's one start. Its cost is already deducted.
    if (recovery.spent > 0 && job.startIn === 0) {
        return job.latestStart === 0 ? blocked('startAlreadyUsed',d) : prepare('rescheduleStart',d);
    }
    d.refill = Math.max(0,job.cost - recovery.ready);
    if (d.refill && !job.latestStart) return blocked('refillTooLate',d);
    if (d.refill) return prepare('refillSpawn',d);
    if (job.startIn > 0) return prepare('waitForSpawnSlot',d);
    return ready('replacementCanStart',d);
}

function supply(r,evidence) {
    if (!r) return unknown('missingRecoveryAssessment');
    if (r.starters > 0 && r.harvestIn === 0) return ready('starterAvailable');
    if (r.restart === 'blocked') return blocked('starterCannotSpawn');
    if (r.restart === 'inProgress') return prepare('starterInProgress',{wait:r.starterIn});
    if (r.restart === 'needsRefill' && evidence && evidence.some(e => e.source === 'hive' &&
        e.reasons.includes('noDemonstratedRefillPath'))) return blocked('noDemonstratedRefillPath');
    if (r.restart === 'needsRefill' && units(r.starterCost) && units(r.ready)) {
        return prepare('refillSpawn',{refill:r.starterCost-r.ready});
    }
    if (r.restart === 'waitingForSpawn') return prepare('waitForSpawnSlot',{wait:r.freeIn});
    if (!units(r.harvestIn)) return unknown('localSourceUnverified');
    if (r.harvestIn > 0) return prepare('awaitSourceRegeneration',{wait:r.harvestIn});
    if (r.spent > 0) return prepare('rescheduleStart');
    return r.restart === 'funded' ? ready('starterCanStart',{cost:r.starterCost}) : unknown('restartUnverified');
}

function defense(room,home) {
    if (!room || room.threat === 'unknown') return unknown('missingRoomDefense');
    if (!room.protectResponse) return unknown('noDefensiveResponseSpecified');
    if (room.safeModeTicks > 0) return ready('safeModeActive',{remaining:room.safeModeTicks});
    if (room.ready > 0) return ready('towerCanAct',{towers:room.ready,refill:room.refill});
    if (room.armedBees) return ready('localArmedBeesPresent');
    if (room.ready !== 0 || room.armedBees !== false || (home && !units(room.safeModeTicks))) {
        return unknown('incompleteRoomDefense');
    }
    if (room.restoreEnergy > 0) return prepare('refillTowers',{refill:room.restoreEnergy});
    return blocked('noImmediateLocalDefense');
}

function development(q,p,tick,solvency) {
    const plan = q.developmentPotential;
    const best = plan && plan.tick === tick && plan.status === 'ready' && plan.best;
    if (!best || best.status !== 'ready' || best.room !== p.subject.room ||
        (best.source || null) !== (p.subject.source || null) || !p.reasons.includes(best.type + 'Opportunity')) {
        return unknown('missingMatchingProject');
    }
    if (!units(best.energy) || !Number.isFinite(best.workTicks)) return unknown('incompleteProjectEstimate');
    const d = {cost:best.energy,workTicks:best.workTicks,limit:solvency && solvency.localLimit};
    if (!units(d.limit)) return unknown('missingSpendingCeiling',d);
    if (best.energy > d.limit) return prepare('increaseAvailableFunds',{...d,gap:best.energy-d.limit});
    return ready('builderAndFundingAvailable',d);
}

function assess(q,p,tick) {
    const report = q.protections;
    if (!report || report.tick !== tick || report.queen !== q.name) return unknown('missingCurrentProtections');
    const details = key => report.findings && report.findings[key] && report.findings[key].details;
    const recovery = details('recovery');
    const control = details('sovereignty');
    const service = details('continuity');
    const budget = details('solvency');
    switch (p.objective) {
        case 'preserveEssentialService': return replacement(q,p,tick,recovery);
        case 'restoreLocalSupply': return supply(recovery,recovery && report.findings.recovery.evidence);
        case 'protectController':
            if (control && control.owned === false) return blocked('controllerNotOwned');
            if (!control || !control.owned || !units(control.downgradeIn)) return unknown('missingControllerAssessment');
            if (!units(control.upgradeBlocked)) return unknown('controllerAccessUnknown');
            if (control.upgradeBlocked >= control.downgradeIn) return blocked('noUpgradeWindow');
            if (control.upgradeBlocked) return prepare('waitForUpgradeAccess',{wait:control.upgradeBlocked});
            if (!units(control.capable)) return unknown('controllerCoverageUnknown');
            if (!control.capable) return prepare('assignControllerBee');
            break;
        case 'preserveEssentialInfrastructure':
            if (!service || !units(service.repairers)) return unknown('repairCoverageUnknown');
            if (!service.repairers) return prepare('assignRepairBee');
            break;
        case 'protectRealm': {
            const security = details('security');
            return defense(security && security.rooms && security.rooms[p.subject.room],p.subject.room === q.name);
        }
        case 'secureImperialPledges': {
            const pledge = details('imperialFidelity');
            if (!pledge || !units(pledge.backingGap)) return unknown('missingPledgeBacking');
            return pledge.backingGap ? prepare('restorePledgeBacking',{gap:pledge.backingGap}) :
                ready('pledgesBacked');
        }
        case 'restoreProtectedReserves':
        case 'sustainOperatingBudget':
            if (!budget || !Number.isFinite(budget.net)) return unknown('missingIncomeForecast');
            if (budget.net < 0) return prepare('closeOperatingDeficit',{net:budget.net});
            if (units(budget.firstGapIn) || units(budget.firstReserveGapIn) || p.consequence && p.consequence.projectedGap > 0) {
                return prepare('coverScheduledShortfall');
            }
            if (!units(budget.localLimit)) return unknown('incompleteFundingForecast');
            if (p.objective === 'restoreProtectedReserves') {
                if (p.consequence && p.consequence.basis === 'bufferProjectedToRecover') return ready('currentIncomeRestoresBuffer');
                return prepare('rebuildReserves');
            }
            return unknown('budgetResponseUnspecified');
        case 'strengthenContinuity': {
            const tests = service && service.interruptions;
            if (!tests || !tests.length) return unknown('missingInterruptionForecast');
            const gap = tests.find(test => test.status === 'essential' && p.reasons.includes(
                test.service === 'spawn' ? 'spawnInterruption' :
                test.service === 'controller' ? 'controllerInterruption' : 'supplyInterruption'));
            if (!gap) return unknown('backupPlanUnspecified');
            return prepare('establishBackup',{service:gap.service,subject:gap.subject,limit:gap.limit});
        }
        default:
            return p.category === 'development' ? development(q,p,tick,budget) : unknown('responseUnspecified');
    }
    // A staffed duty still needs accessible energy outside the spawn pool.
    const reserve = q.reserve;
    if (!reserve || reserve.tick !== tick || !units(reserve.movable)) return unknown('missingMovableEnergy');
    return reserve.movable > 0 ? ready('crewAndEnergyAvailable') : prepare('secureWorkEnergy');
}

module.exports = {assess};
