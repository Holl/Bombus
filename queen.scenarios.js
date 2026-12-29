// Security answers one question selected by the Queen. No Game actions or Memory.
const sustain = require('queen.sustain');
const survival = require('queen.survival');
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
const common = ['kind','room','horizon','towers','arrivalIn','assumeNoSafeMode'];
const options = {
    focus:common.concat('target','holdFire','extraDamage'),
    protect:common.concat('structure','bee','damage','barrierDamage','extraHeal','extraRepair')
};
const amount = n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000;

function focus(ctx, request) {
    const {presence,defense,inventory,battery,selected,horizon,arrivalIn} = ctx;
    const {target,holdFire=0,extraDamage=0} = request;
    if (!amount(holdFire) || holdFire > horizon || !amount(extraDamage)) return {status:'invalid'};
    const contact = presence.contacts.find(c=>c.id === target);
    if (!contact) return {status:'noContact'};
    function run(towers,delay,added) {
        const r = sustain.forecast(contact,presence,{...defense,towers},inventory,battery,
            {horizon,holdFire:delay,extraDamage:added,arrivalIn});
        if (r.status === 'projected') {
            for (const result of [r.noHealing,r.supported]) {
                const ticks = Math.max(0,(result.eliminatedIn || horizon)-delay);
                result.towerEnergy = 0;
                for (const t of Object.values(towers.byId)) {
                    if (t.ready) result.towerEnergy += Math.min(ticks,t.actions)*TOWER_ENERGY_COST;
                }
            }
        }
        return r;
    }
    const baseline = run(defense.towers,0,0);
    if (baseline.status !== 'projected') return baseline;
    return {status:'projected',target,holdFire,extraDamage,baseline,
        alternative:run(selected,holdFire,extraDamage)};
}

function protect(ctx, request) {
    const {inventory,defense,selected,horizon,arrivalIn,colony} = ctx;
    const {structure,bee,damage,barrierDamage=damage,extraRepair=0,extraHeal=0} = request;
    if (own(request,'bee') === own(request,'structure') || !amount(damage) || !damage ||
        !amount(barrierDamage) || !amount(extraRepair) || !amount(extraHeal)) return {status:'invalid'};
    const isBee = own(request,'bee');
    const id = isBee ? bee : structure;
    if (typeof id !== 'string') return {status:'invalid'};
    const built = inventory.byId[id];
    const asset = isBee ? own(colony,id) && colony[id] : built && built.kind === 'built' && built.record;
    if (!asset || (isBee && (asset.room !== inventory.room || asset.spawning))) return {status:'noAsset'};
    const profile = isBee ? asset.physical : asset;
    if (!profile || !(profile.hits > 0 && profile.hits <= profile.hitsMax) ||
        (isBee && !profile.layers) || !Number.isInteger(asset.x) || !Number.isInteger(asset.y) ||
        inventory.missing.position || inventory.missing.type || inventory.missing.id) return {status:'incomplete'};
    const tile = inventory.byTile[asset.x+','+asset.y] || [];
    const rampart = tile.find(key=>{
        const {kind,record} = inventory.byId[key];
        return (isBee || key !== id) && kind === 'built' && record.type === 'rampart' && record.my;
    });
    const shield = rampart && inventory.byId[rampart].record;
    if (shield && !(shield.hits > 0 && shield.hits <= shield.hitsMax)) return {status:'incomplete'};
    if ((!isBee && extraHeal) || (!shield && (own(request,'barrierDamage') || (isBee && extraRepair)))) {
        return {status:'invalid'};
    }
    const local = {inventory,horizon,exposure:{safeTicks:defense.safeMode ? defense.safeMode.remaining : 0}};
    function run(towers,repair,heal) {
        return survival.simulate({local:{...local,towers},asset,profile,bee:isBee,shield,
            pressureOnShield:barrierDamage,group:{damage},
            barrier:!isBee && ['rampart','constructedWall'].includes(asset.type),
            scenario:{arrivalIn,extraRepair:repair,extraHeal:heal}},true);
    }
    const baseline = run(defense.towers,0,0);
    const alternative = run(selected,extraRepair,extraHeal);
    if (!baseline || !alternative) return {status:'incomplete'};
    return {status:'projected',asset:id,rampart:rampart || null,damage,
        barrierDamage:shield ? barrierDamage : null,extraRepair,extraHeal,baseline,alternative};
}

function assess(q, request, tick) {
    if (!request || typeof request.kind !== 'string' || !own(options,request.kind) ||
        Object.keys(request).some(key=>!options[request.kind].includes(key))) return {status:'invalid'};
    const {kind,room=q.name,horizon=25,arrivalIn=0,assumeNoSafeMode=false} = request;
    if (typeof assumeNoSafeMode !== 'boolean' || typeof room !== 'string' || !amount(horizon) || !horizon || horizon > 100 ||
        !amount(arrivalIn) || arrivalIn >= horizon) return {status:'invalid'};
    const {security,realm,colony} = q;
    const infra = realm.infrastructure;
    if (!security || [security,security.defense,security.readiness,infra].some(r=>!r || r.tick !== tick)) {
        return {status:'incomplete'};
    }
    const home = room === q.name;
    if (!home && !own(infra.remotes,room)) return {status:'outsideRealm'};
    const inventory = home ? infra.hive : infra.remotes[room].inventory;
    if (!inventory) return {status:'unavailable',reason:infra.remotes[room].status};
    const presence = home ? security.hive : security.remotes[room];
    const defense = home ? security.defense.hive : security.defense.remotes[room].capabilities;
    const ready = home ? security.readiness.hive : security.readiness.remotes[room].readiness;
    if (!ready || !ready.battery || !defense || !presence) return {status:'incomplete'};
    const available = defense.towers.byId;
    const ids = request.towers === undefined ? Object.keys(available).filter(id=>available[id].ready) : request.towers;
    if (!Array.isArray(ids) || ids.length > Object.keys(available).length ||
        new Set(ids).size !== ids.length || ids.some(id=>typeof id !== 'string' ||
            !own(available,id) || !available[id].ready)) return {status:'invalidTowers'};
    const selected = {complete:true,byId:Object.create(null)};
    for (const id of ids) selected.byId[id] = available[id];
    const ctx = {inventory,defense:assumeNoSafeMode ? {...defense,safeMode:null} : defense,
        selected,presence,battery:ready.battery,horizon,arrivalIn,colony};
    const result = kind === 'focus' ? focus(ctx,request) : protect(ctx,request);
    return {tick,kind,room,horizon,arrivalIn,assumeNoSafeMode,towers:ids.slice(),
        assumptions:['fixedPositions','noRefills','unchangedOtherBodies','independentAlternatives'],...result};
}

module.exports = {assess};
