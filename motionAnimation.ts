// Exported by default
namespace CombinedMotions {

    function emptyFunction() {}

    export class Mover extends SimpleMover {
        animationManager: AnimatedMover;
        
        constructor(sprite: Sprite,
            moveAnimations: Image[][],
            registerScale: number = 0,
            interval: number = 500) {
            super(sprite, -1);
            this.animationManager = new AnimatedMover(this.sprite);
            for (let i = 0; i < 4; i++) {
                this.animationManager.loadAnimation(i, moveAnimations[i], interval);
            }
            this.pressEvent = [];
            this.registerScale = registerScale;
            this.releaseEvent = [];
            this.register(registerScale);
        }

        register(registerScale: number) {
            super.register(registerScale);
        }
    }

    
}