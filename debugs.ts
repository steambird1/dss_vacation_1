namespace Debug {

    export const isDebug: boolean = false;
    export const skipAssertions: boolean = false;

    export function replaceWalls() {
        if (!isDebug) return;
        const currentTilemap = game.currentScene().tileMap;
        for (let i = 0; i < currentTilemap.areaWidth(); i++) {
            for (let j = 0; j < currentTilemap.areaHeight(); j++) {
                if (tiles.tileAtLocationIsWall(tiles.getTileLocation(i, j))) {
                    tiles.setTileAt(tiles.getTileLocation(i, j), assets.tile`debugCross`);
                }
            }
        }
    }

    export function showDebugText(text: string) {
        if (isDebug) {
            game.showLongText(text, DialogLayout.Bottom);
        }
    }

    export function showDebugFloating(text: string, x: number, y: number, fixed: boolean = true) {
        if (isDebug) {
            displayText(text, x, y, ColorPalette.Black, fixed);
        }
    }

    export function log(text: string) {
        if (isDebug) {
            console.log(text);
        }
    }

    export function panic(errText: string) {
        game.showLongText(`Oops! Internal fatal error: ${errText}`, DialogLayout.Full);
        game.over(false);
    }

    export function assert(condit: boolean, errText: string) {
        if (!skipAssertions) {
            if (!condit) panic(`Assertion failed: ${errText}`);
        }
    }
}