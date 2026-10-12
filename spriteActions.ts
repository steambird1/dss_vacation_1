
namespace SpriteActions {

    const events = new EventLoaders<EventLoader>();

    export class MovementTask {
        targetX: number;
        targetY: number;
        threshold: number;
        moveSpeed: number;
        sprite: Sprite;
        eventTarget: EventLoader;

        constructor(targetX: number, targetY: number, threshold: number, 
            moveSpeed: number, sprite: Sprite) {
            this.sprite = sprite;
            this.targetX = targetX;
            this.targetY = targetY;
            this.threshold = threshold;
            this.moveSpeed = moveSpeed;
            this.eventTarget = new EventLoader(() => this.execute(), true);
            events.push(this.eventTarget);
        }

        execute() {
            if (distance(this.sprite.x, this.sprite.y, this.targetX, this.targetY) < this.threshold) {
                this.eventTarget.enabled = false;
                this.sprite.setVelocity(0, 0);
            } else {
                this.sprite.setVelocity(sgn(this.targetX - this.sprite.x) * this.moveSpeed, 
                                        sgn(this.targetY - this.sprite.y) * this.moveSpeed);
            }

        }

    }

    export function init() {
        game.onUpdate(() => {
            const curEvent = events.eventStack[events.eventStack.length - 1];
            for (let i = curEvent.length - 1; i >= 0; i--) {
                curEvent[i].run();
                if (!curEvent[i].enabled) {
                    curEvent.splice(i, 1);
                }
            }
        });
        game.addScenePushHandler(() => {
            events.pushEvents();
        });
        game.addScenePopHandler(() => {
            events.popEvents();
        });
    }

}
