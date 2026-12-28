const lastError = {};

function guard(context, action) {
    try {
        action();
        return true;
    } catch (error) {
        if (lastError[context] === undefined || Game.time - lastError[context] >= 25) {
            console.log('[Bombus ' + Game.time + '] ' + context + ': ' + ((error && error.stack) || error));
            lastError[context] = Game.time;
        }
        return false;
    }
}

module.exports = {
    guard,
	str(obj){
	    console.log(JSON.stringify(obj));
	},
	vLog(string){
		if (Memory.bombusVerbose){
			console.log(string);
		}
	}
}