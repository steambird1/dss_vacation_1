// Exported by default
namespace CombinedMotions {

    function emptyFunction() {}

    const buttonReferences = [controller.up, controller.down, controller.left, controller.right];
    type SingleButtonEvent = {
        onPress: EventLoaders<EventLoader>,
        onRelease: EventLoaders<EventLoader>
    };
    export let buttonEvents: SingleButtonEvent[] = [];

    export class Mover {
        sprite: Sprite;
        moveAnimations: Image[][];
        inControl: boolean = false;
        pressEvent: EventLoader[];
        releaseEvent: EventLoader[];
        registerScale: number = 0;

        constructor(sprite: Sprite,
            moveAnimations: Image[][],
            registerScale: number = 0) {
            this.sprite = sprite;
            this.moveAnimations = moveAnimations;
            this.pressEvent = [];
            this.releaseEvent = [];
            this.register(registerScale);
        }

        registerButtons(scale: number = 0) {
            const registerScale = (scale <= 0) ? this.registerScale : scale;
            this.registerScale = registerScale;
            
            const moveTypeCount = 4;
            const xMoves = [0, 0, -registerScale, registerScale];
            const yMoves = [-registerScale, registerScale, 0, 0];
            for (let i = 0; i < moveTypeCount; i++) {
                const iv = i;
                const pressEvent = new EventLoader(
                    () => this.sprite.setVelocity(xMoves[iv], yMoves[iv])
                );
                const releaseEvent = new EventLoader(
                    () => this.sprite.setVelocity(0, 0)
                );
                buttonEvents[i].onPress.push(pressEvent);
                buttonEvents[i].onRelease.push(releaseEvent);
                this.pressEvent.push(pressEvent);
                this.releaseEvent.push(releaseEvent);
            }

        }

        configButtons(enabled: boolean = true) {
            for (let i = 0; i < this.pressEvent.length; i++) {
                this.pressEvent[i].enabled = enabled;
                this.releaseEvent[i].enabled = enabled;
            }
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
            if (registerScale > 0) {
                this.registerButtons(registerScale);
            }
        }
    }

    export function load() {
        reload();
        for (let i = 0; i < buttonReferences.length; i++) {
            const iv = i;
            buttonReferences[i].onEvent(ControllerButtonEvent.Pressed, function () {
                buttonEvents[iv].onPress.run();
            });
            buttonReferences[i].onEvent(ControllerButtonEvent.Released, function () {
                buttonEvents[iv].onRelease.run();
            });
            
        }
        game.addScenePushHandler(() => CombinedMotions.pushMotions());
        game.addScenePopHandler(() => CombinedMotions.popMotions());
    }

    function reload() {
        buttonEvents = [];
        for (let i = 0; i < buttonReferences.length; i++) {
            buttonEvents.push({
                onPress: new EventLoaders<EventLoader>(),
                onRelease: new EventLoaders<EventLoader>()
            });
        }
        
    }

    export function pushMotions() {
        buttonEvents.forEach(events => {
            events.onPress.pushEvents();
            events.onRelease.pushEvents();
        });
    }

    export function popMotions() {
        buttonEvents.forEach(events => {
            events.onPress.popEvents();
            events.onRelease.popEvents();
        });
    }
}