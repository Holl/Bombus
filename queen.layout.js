// The existing level-up layout, relative to the original spawn. Keep the
// template independent of both construction orders and inventory checks.
const extensions = [[0,-1],[0,-2],[1,-2],[-1,-2],[0,-3]];
const roads = [[0,0],[-1,-1],[1,-1],[2,-2],[-2,-2],[1,-3],[-1,-3],[0,-4]];

function visit(level, x, y, place) {
    function diamond(cx, cy) {
        for (const [dx,dy] of extensions) place(cx+dx, cy+dy, STRUCTURE_EXTENSION);
        for (const [dx,dy] of roads) place(cx+dx, cy+dy, STRUCTURE_ROAD);
    }
    switch (level) {
        case 2:
            diamond(x, y-1);
            break;
        case 3:
            place(x-2, y-2, STRUCTURE_TOWER);
            diamond(x, y+5);
            break;
        case 4:
            place(x+2, y-2, STRUCTURE_STORAGE);
            diamond(x-3, y+2);
            diamond(x+3, y+2);
            break;
    }
}

module.exports = {visit};
