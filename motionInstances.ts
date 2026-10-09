namespace CombinedMotions {
    export function makeConstructor(image: Image,
        animations: Image[][]) {
        return function(kind: number, scale: number) {
            return new Mover(
                sprites.create(image, kind),
                animations,
                scale
            );
        }
    }

    export namespace builtins {
        export const villager1 = makeConstructor(
            sprites.builtin.villager1WalkFront1,
            [
                [
                    sprites.builtin.villager1WalkFront1,
                    sprites.builtin.villager1WalkFront2,
                    sprites.builtin.villager1WalkFront3
                ],
                [
                    sprites.builtin.villager1WalkBack1,
                    sprites.builtin.villager1WalkBack2,
                    sprites.builtin.villager1WalkBack3
                ],
                [
                    sprites.builtin.villager1WalkLeft1,
                    sprites.builtin.villager1WalkLeft2,
                    sprites.builtin.villager1WalkLeft3
                ],
                [
                    sprites.builtin.villager1WalkRight1,
                    sprites.builtin.villager1WalkRight2,
                    sprites.builtin.villager1WalkRight3
                ]
            ]
        );
        export const villager2 = makeConstructor(
            sprites.builtin.villager2WalkFront1,
            [
                [
                    sprites.builtin.villager2WalkFront1,
                    sprites.builtin.villager2WalkFront2,
                    sprites.builtin.villager2WalkFront3
                ],
                [
                    sprites.builtin.villager2WalkBack1,
                    sprites.builtin.villager2WalkBack2,
                    sprites.builtin.villager2WalkBack3
                ],
                [
                    sprites.builtin.villager2WalkLeft1,
                    sprites.builtin.villager2WalkLeft2,
                    sprites.builtin.villager2WalkLeft3
                ],
                [
                    sprites.builtin.villager2WalkRight1,
                    sprites.builtin.villager2WalkRight2,
                    sprites.builtin.villager2WalkRight3
                ]
            ]
        );
        export const villager3 = makeConstructor(
            sprites.builtin.villager3WalkFront1,
            [
                [
                    sprites.builtin.villager3WalkFront1,
                    sprites.builtin.villager3WalkFront2,
                    sprites.builtin.villager3WalkFront3
                ],
                [
                    sprites.builtin.villager3WalkBack1,
                    sprites.builtin.villager3WalkBack2,
                    sprites.builtin.villager3WalkBack3
                ],
                [
                    sprites.builtin.villager3WalkLeft1,
                    sprites.builtin.villager3WalkLeft2,
                    sprites.builtin.villager3WalkLeft3
                ],
                [
                    sprites.builtin.villager3WalkRight1,
                    sprites.builtin.villager3WalkRight2,
                    sprites.builtin.villager3WalkRight3
                ]
            ]
        );
    }
}