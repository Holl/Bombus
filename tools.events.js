// Both Activity and the Economist need the same previous-tick evidence.
// An unreadable log is different from a readable log with no events.
let tick;
let logs;
function read(name) {
    if (tick !== Game.time) {
        logs = new WeakMap();
        tick = Game.time;
    }
    const room = Game.rooms[name];
    if (!room || !room.getEventLog) return null;
    if (logs.has(room)) return logs.get(room);
    let events;
    try {
        events = room.getEventLog();
    } catch (error) {
        events = null;
    }
    const result = Array.isArray(events) ? {events} : null;
    logs.set(room, result);
    return result;
}

function byActor(name, id) {
    const log = read(name);
    if (!log) return [];
    if (!log.index) {
        log.index = new Map();
        for (const event of log.events) {
            if (!log.index.has(event.objectId)) log.index.set(event.objectId, []);
            log.index.get(event.objectId).push(event);
        }
    }
    return log.index.get(id) || [];
}

module.exports = {read, byActor};
