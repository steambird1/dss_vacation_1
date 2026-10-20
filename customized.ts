// Something that can be reused
namespace Customized {

    // WARNING: Tiles are NOT verified.
    export class CombinedTiles {
        tensor: Image[]
        width: number
        height: number

        constructor(tensor: Image[], width: number, height: number) {
            this.tensor = tensor;
            this.width = width;
            this.height = height;
        }

        outputTo(xLeft: number, yTop: number) {
            const xEnd = xLeft + this.width, yEnd = yTop + this.height;
            let blockId = 0;
            for (let y = yTop; y < yEnd; y++) {
                for (let x = xLeft; x < xEnd; x++) {
                    tiles.setTileAt(tiles.getTileLocation(x, y), this.tensor[blockId]);
                    blockId++;
                }
            }
        }
    }

  export namespace images {

    export const gateImage: Image = assets.image`normalDoor`;

        export const fixedSpeaker = img`
    . f f f . f f f f . f f f .
    f f f f f c c c c f f f f f
    f f f f b c c c c b f f f f
    f f f c 3 c c c c 3 c f f f
    . f 3 3 c c c c c c 3 3 f .
    . f c c c c 4 4 c c c c f .
    . f f c c 4 4 4 4 c c f f .
    . f f f b f 4 4 f b f f f .
    . f f 4 1 f d d f 1 4 f f .
    . . f f d d d d d d f f . .
    . . e f e 4 4 4 4 e f e . .
    . e 4 f b c c c c b f 4 e .
    . 4 d f c c c c c c f d 4 .
    . 4 4 f 8 8 8 8 8 8 f 4 4 .
    . . . . f f f f f f . . . .
    . . . . f f . . f f . . . .
`;

      // TODO: Combined tiles of houses (THIS IS NOT USED RIGHT AWAY !!!)
      // TODO: The detailed use is the modern city in 1950s and other scenes !
        const houseTiles = new CombinedTiles(
            [
img`. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . 2 2
. . . . . . . . . . . e 2 2 e 2
. . . . . . . . e e e e 2 2 e 2
. . . . . 2 2 2 e 2 2 e 2 2 e e
. . . 2 2 e e e e 2 2 e 2 2 e 2
4 c c 2 2 e 2 2 e 2 2 e e e e 2
6 c 6 e e e 2 2 e 2 2 e 2 2 e 2
4 6 6 2 2 e 2 2 e e e e 2 2 e 2
4 6 6 2 2 e 2 2 e 2 2 e 2 2 e e
4 c c 2 2 e e e e 2 2 e 2 2 e 2
6 c 6 2 2 e 2 2 e 2 2 e e e e 2
4 6 6 e e e 2 2 e 2 2 e 2 2 e 2
4 6 6 2 2 e 2 2 e e e e 2 2 e 2
4 c c 2 2 e 2 2 e 2 2 e 2 2 e 2`,
img`. . . . e 2 e 2 2 e 2 e . . . .
. 2 2 2 e e e 2 2 e 2 e 2 2 2 .
2 e 2 2 e 2 e 2 2 e e e 2 2 e 2
2 e e e e 2 e 2 2 e 2 e e e e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
e e 2 2 e 2 e 2 2 e 2 e 2 2 e e
2 e 2 2 e e e 2 2 e e e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e e e e 2 e 2 2 e 2 e e e e 2
e e 2 2 e 2 e 2 2 e 2 e 2 2 e e
2 e 2 2 e e e 2 2 e e e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e e e e 2 e 2 2 e 2 e e e e 2`,
img`. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
2 2 . . . . . . . . . . . . . .
2 e 2 2 e . . . . . . . . . . .
2 e 2 2 e e e e . . . . . . . .
e e 2 2 e 2 2 e 2 2 2 . . . . .
2 e 2 2 e 2 2 e e e e 2 2 . . .
2 e e e e 2 2 e 2 2 e 2 2 c c 4
2 e 2 2 e 2 2 e 2 2 e e e 6 c 6
2 e 2 2 e e e e 2 2 e 2 2 6 6 4
e e 2 2 e 2 2 e 2 2 e 2 2 6 6 4
2 e 2 2 e 2 2 e e e e 2 2 c c 4
2 e e e e 2 2 e 2 2 e 2 2 6 c 6
2 e 2 2 e 2 2 e 2 2 e e e 6 6 4
2 e 2 2 e e e e 2 2 e 2 2 6 6 4
2 e 2 2 e 2 2 e 2 2 e 2 2 c c 4`,
img`6 c 6 2 2 e e e e 2 2 e 2 2 e e
4 6 6 2 2 e 2 2 e 2 2 e e e e 2
4 6 6 e e e 2 2 e 2 2 e 2 2 e 2
4 c c 2 2 e 2 2 e e e e 2 2 e 2
6 c 6 2 2 e 2 2 e 2 2 e 2 2 e 2
4 6 6 2 2 e e e e 2 2 e 2 2 e 2
4 6 6 2 2 e 2 2 e 2 2 e 2 2 e e
4 c c e e e 2 2 e 2 2 e e e c c
6 c 6 2 2 e 2 2 e e e c c 6 6 6
4 6 6 2 2 e 2 2 c c 6 6 6 6 6 c
4 6 6 2 2 c c 6 6 6 6 c c c 6 4
4 c c c 6 6 6 6 c c c 6 4 4 4 b
c c c c c c c c 6 6 6 6 6 6 6 c
6 4 4 4 4 4 4 4 4 4 4 4 4 6 c 4
6 6 c b 4 4 4 4 4 4 4 4 4 c b 4
6 6 6 c c c c c c c c c c c d 1`,
img`e e 2 2 e e e 2 2 e e e 2 2 e e
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e 2 e 2 2 e 2 e 2 2 e 2
2 e 2 2 e e e 2 2 e e e 2 2 e 2
2 e e e c c 6 6 6 6 c c e e e 2
e c c 6 6 6 6 6 6 6 6 6 6 c c e
6 6 6 6 6 c c c c c c 6 6 6 6 6
6 6 c c 6 4 4 4 4 4 4 6 c c 6 6
c 6 4 4 4 4 4 4 4 4 4 4 4 4 6 c
4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4
c c 6 6 6 6 6 6 6 6 6 6 6 6 c c
b 4 4 4 4 4 4 4 4 4 4 4 4 4 4 b
4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4
1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6`,
img`e e 2 2 e 2 2 e e e e 2 2 6 c 6
2 e e e e 2 2 e 2 2 e 2 2 6 6 4
2 e 2 2 e 2 2 e 2 2 e e e 6 6 4
2 e 2 2 e e e e 2 2 e 2 2 c c 4
2 e 2 2 e 2 2 e 2 2 e 2 2 6 c 6
2 e 2 2 e 2 2 e e e e 2 2 6 6 4
e e 2 2 e 2 2 e 2 2 e 2 2 6 6 4
c c e e e 2 2 e 2 2 e e e c c 4
6 6 6 c c e e e 2 2 e 2 2 6 c 6
c 6 6 6 6 6 c c 2 2 e 2 2 6 6 4
4 6 c c c 6 6 6 6 c c 2 2 6 6 4
b 4 4 4 6 c c c 6 6 6 6 c c c 4
c 6 6 6 6 6 6 6 c c c c c c c c
4 c 6 4 4 4 4 4 4 4 4 4 4 4 4 6
4 b c 4 4 4 4 4 4 4 4 4 b c 6 6
1 d c c c c c c c c c c c 6 6 6`,
img`6 6 6 6 4 4 4 4 4 4 4 4 4 c 1 1
6 6 6 e 2 2 2 2 2 2 2 e 4 c 1 6
6 6 6 e e e e e e e e e 4 c 1 6
6 6 6 e d d d d d d d e 4 c 6 6
6 6 6 e d f f d f f d e 4 c 6 6
6 6 6 e d c c d c c d e 4 c 6 6
6 6 6 e d d d d d d d e 4 c 6 6
c 6 6 e d f f d f f d e 4 c 6 6
c 6 6 e d c c d c c d e 4 c 6 6
c c 6 6 6 6 6 6 6 6 6 6 4 c 6 6
. c 6 6 4 4 4 4 4 4 4 4 4 c 6 6
. . c 6 4 e e e 4 e e e 4 c 6 6
. . . c 4 e e e 4 e e e 4 c 6 6
. . . . 6 4 4 4 4 4 4 4 4 c 6 6
. . . . . 6 4 e e e 4 4 4 c 6 6
. . . . . . 6 c c c 6 6 6 c 6 6`,
img`6 e e e e e e e e e e e e e e 6
e 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
e 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
f 4 e 4 e f f f f f f e 4 4 e e
f 4 e f f f f f f f f f f 4 e e
f 4 e f f f f f f f f f f e e e
f 4 e e e e e e e e e e e e e e
e 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
e 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
e 4 e 4 4 e 4 4 e 4 4 f e e e e
e 4 e 4 4 e 4 4 e 4 4 f f f f e
f 4 e 4 4 e 4 4 e 4 4 f 4 4 f e
f 4 e 4 4 e 4 4 e 4 4 e f f e e
f 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
f 4 e 4 4 e 4 4 e 4 4 e 4 4 e e
e 4 e 4 4 e 4 4 e 4 4 e 4 4 e e`,
img`1 1 c 4 4 4 4 4 4 4 4 4 6 6 6 6
6 1 c 4 e 2 2 2 2 2 2 2 e 6 6 6
6 1 c 4 e e e e e e e e e 6 6 6
6 6 c 4 e d d d d d d d e 6 6 6
6 6 c 4 e d f f d f f d e 6 6 6
6 6 c 4 e d c c d c c d e 6 6 6
6 6 c 4 e d d d d d d d e 6 6 6
6 6 c 4 e d f f d f f d e 6 6 c
6 6 c 4 e d c c d c c d e 6 6 c
6 6 c 4 6 6 6 6 6 6 6 6 6 6 c c
6 6 c 4 4 4 4 4 4 4 4 4 6 6 c .
6 6 c 4 e e e 4 e e e 4 6 c . .
6 6 c 4 e e e 4 e e e 4 c . . .
6 6 c 4 4 4 4 4 4 4 4 6 . . . .
6 6 c 4 4 4 e e e 4 6 . . . . .
6 6 c 6 6 6 c c c 6 . . . . . .`
            ], 3, 3
        );
    }

    export namespace animations {

        const intermediateSea = img`
7 6 7 6 6 6 6 6 6 6 6 6 6 6 6 6
6 6 6 6 6 6 6 6 6 6 6 6 6 1 6 6
6 6 6 6 6 6 6 6 6 6 6 6 1 6 1 6
6 6 6 6 6 6 6 6 6 7 6 6 8 1 8 6
6 6 6 6 6 6 6 6 6 7 6 6 6 6 6 6
6 6 6 6 6 6 6 6 6 8 6 6 6 6 6 6
6 6 6 6 6 6 6 6 6 6 6 7 6 6 6 6
6 6 6 6 6 6 6 6 6 6 7 7 8 6 6 6
6 6 6 6 6 6 6 1 6 6 7 8 6 6 6 6
6 6 6 6 6 6 1 6 1 6 6 6 6 6 6 6
6 6 1 6 6 6 8 1 8 6 6 6 6 6 6 6
6 1 6 1 6 6 6 6 6 6 6 6 6 6 6 6
6 8 1 8 6 6 6 6 6 6 6 6 6 6 6 6
6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6
6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6
6 6 7 6 6 6 6 6 6 6 6 6 6 6 6 6
`;

        export const marineTile = (interval: number) => new TileAnimation.Animation(
            [
                sprites.castle.tileDarkGrass1,
                intermediateSea,
                sprites.castle.tileDarkGrass2
            ], interval
        );
    }
}
