// Exported by default
namespace CombinedMotions {

    function emptyFunction() {}

    export class Mover extends SimpleMover {
        
        moveAnimations: Image[][];

        constructor(sprite: Sprite,
            moveAnimations: Image[][],
            registerScale: number = 0) {
            super(sprite, -1);
            this.moveAnimations = moveAnimations;
            this.pressEvent = [];
            this.registerScale = registerScale;
            this.releaseEvent = [];
            this.register(registerScale);
        }

        register(registerScale: number) {
            const framePredicates = [
                characterAnimations.rule(Predicate.MovingUp),
                characterAnimations.rule(Predicate.MovingDown),
                characterAnimations.rule(Predicate.MovingLeft),
                characterAnimations.rule(Predicate.MovingRight)
            ];
            const faceSinglePredicates = [
                Predicate.FacingUp,
                Predicate.FacingDown,
                Predicate.FacingLeft,
                Predicate.FacingRight
            ];
            for (let i = 0; i < framePredicates.length; i++) {
                characterAnimations.loopFrames(this.sprite,
                    this.moveAnimations[i],
                    500,
                    framePredicates[i]);
                characterAnimations.loopFrames(this.sprite,
                    [this.moveAnimations[i][0]],
                    500,
                    characterAnimations.rule(faceSinglePredicates[i], 
                    Predicate.NotMoving));
            }
            super.register(registerScale);
        }
    }

    
}