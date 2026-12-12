namespace Debug {

    export enum FollowStateDisplay {
        None,
        DistanceText,
        Particle
    }

    export const debugMotions: boolean = false;
    export const showFollowState: FollowStateDisplay = FollowStateDisplay.DistanceText;
    export const announceStateChange: boolean = false;
    export const breakEventState: boolean = false;
}

namespace CombinedMotions {

    const buttonReferences = [controller.up, controller.down, controller.left, controller.right];
    type SingleButtonEvent = {
        onPress: EventLoaders<EventLoader>,
        onRelease: EventLoaders<EventLoader>
    };
    export let buttonEvents: SingleButtonEvent[] = [];
    let followerEvents: EventLoaders<EventLoader> = new EventLoaders<EventLoader>();

    export class SimpleMover {
        sprite: Sprite;
        inControl: boolean = false;
        pressEvent: EventLoader[] = [];
        releaseEvent: EventLoader[] = [];
        registerScale: number = 0;

        constructor(sprite: Sprite,
            registerScale: number = 0) {
            this.sprite = sprite;
            this.registerScale = registerScale;
            if (this.registerScale > 0) {
                this.registerButtons(this.registerScale);
            }
        }

        registerButtons(scale: number = 0) {
            const registerScale = (scale <= 0) ? this.registerScale : scale;
            this.registerScale = registerScale;
			this.inControl = true;
            const moveTypeCount = 4;
            const xMoves = [0, 0, -registerScale, registerScale];
            const yMoves = [-registerScale, registerScale, 0, 0];
            for (let i = 0; i < moveTypeCount; i++) {
                const iv = i;
                const pressEvent = new EventLoader(
                    () => {
                        if (Debug.debugMotions) {
                            this.sprite.sayText(`Moving: ${xMoves[iv]},${yMoves[iv]}`, 1500, false, ColorPalette.Blue);
                        }
						this.sprite.setVelocity(xMoves[iv], yMoves[iv])
                    }
                );
                const releaseEvent = new EventLoader(
                    () => {
                        if (Debug.debugMotions) {
                            this.sprite.sayText(`Ending: ${xMoves[iv]},${yMoves[iv]}`, 1500, false, ColorPalette.Red);
                        }
						this.sprite.setVelocity(0, 0)
                    }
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
            if (registerScale > 0) {
                this.registerButtons(registerScale);
            }
        }
    }

    export enum AnimationDirection {
        Up = 0, Down = 1, Left = 2, Right = 3
    }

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

    export class AnimatedMover {
        sprite: Sprite;

        constructor(sprite: Sprite) {
            this.sprite = sprite;
        }

        loadAnimation(direction: AnimationDirection, frames: Image[], interval: number = 500) {
            characterAnimations.loopFrames(this.sprite,
                frames,
                interval,
            framePredicates[direction]);
            characterAnimations.loopFrames(this.sprite,
                [frames[0]],
                interval,
                characterAnimations.rule(faceSinglePredicates[direction],
                Predicate.NotMoving));
        }
    }

    export class RestrictedFollower {
        sprite: Sprite;
        minDistance: number;
		currentFollowing: Sprite;
        myEvent: EventLoader;
        speed: number;
        turnRate: number;

        constructor(sprite: Sprite, following: Sprite, minDistance: number, speed: number = 40, turnRate: number = 100) {
            this.currentFollowing = following;
            this.sprite = sprite;
            this.minDistance = minDistance;
            this.currentFollowing = following;
            this.speed = speed;
			this.turnRate = turnRate;
            this.myEvent = new EventLoader(() => {
                const dist = distance(this.sprite.x, this.sprite.y, this.currentFollowing.x, this.currentFollowing.y);
                if (Debug.showFollowState === Debug.FollowStateDisplay.DistanceText) {
                    this.sprite.sayText(`Dist: ${Math.floor(dist)}`, 1000, false, dist < this.minDistance ? ColorPalette.Red : ColorPalette.Blue);
                }
                if (dist < this.minDistance) {
                    this.unfollow();
                } else {
                    this.follow();
                }
            }, false);
            followerEvents.push(this.myEvent);
        }

        follow() {
            
            this.sprite.follow(this.currentFollowing, this.speed, this.turnRate);
            this.myEvent.enabled = true;
        }

        unfollow() {
            
            this.sprite.unfollow();
            this.myEvent.enabled = false;
        }
	}

	export enum FollowingState {
		following = 1,
		unfollowing = 0,
		ready = 2
	}

	export class EventRestrictedFollower extends RestrictedFollower {
		currentState: FollowingState
		onStateChange: (newState: FollowingState, oldState: FollowingState) => void;

		constructor(sprite: Sprite, following: Sprite, minDistance: number, speed: number = 40, turnRate: number = 100) {
			super(sprite, following, minDistance, speed, turnRate);
			this.currentState = FollowingState.ready;
			this.onStateChange = (_var1, _var2) => {};
		}

        setState(state: FollowingState) {
            
            if (this.currentState !== state) {
                if (Debug.announceStateChange) {
                    Debug.showDebugText(`State changed to ${state}`);
                }
				this.onStateChange(state, this.currentState);
				this.currentState = state;
			}
		}

        follow(): void {
            if (Debug.breakEventState) Debug.showDebugText("<Following>");
            else if (Debug.showFollowState === Debug.FollowStateDisplay.Particle) this.sprite.startEffect(effects.warmRadial, 1000);
			this.setState(FollowingState.following);
			super.follow();
		}

        unfollow(): void {
            if (Debug.breakEventState) Debug.showDebugText("<Unfollowing>");
            else if (Debug.showFollowState === Debug.FollowStateDisplay.Particle) this.sprite.startEffect(effects.coolRadial, 1000);
			this.setState(FollowingState.unfollowing);
			super.unfollow();
		}
	}

    export function load(manager: ButtonManager.Manager) {
        reload();
        
        for (let i = 0; i < buttonReferences.length; i++) {
            const iv = i;

            // Debug.assert(buttonReferences[iv] === manager.controllers[iv + 2], "Button registration\nmismatch");
            manager.pressHandler[iv + 2].push(new EventLoader(function () {
                if (Debug.debugMotions) {
                    Debug.showDebugFloating(`P-len: ${buttonReferences.length}`, 80, 40);
                    Debug.showDebugFloating(`Press: ${iv}`, 40, 40);
                }
                buttonEvents[iv].onPress.run();
            }));
            manager.releaseHandler[iv + 2].push(new EventLoader(function () {
                // Debug.showDebugFloating(`Release: ${iv}`, 40, 80);
                buttonEvents[iv].onRelease.run();
            }));

        }
        game.addScenePushHandler(() => {
            CombinedMotions.pushMotions();
        });
        game.addScenePopHandler(() => {
            CombinedMotions.popMotions();
        });
        game.onUpdate(() => {
            followerEvents.run();
        });
    }

    function reload() {
        buttonEvents = [];
        for (let i = 0; i < buttonReferences.length; i++) {
            buttonEvents.push({
                onPress: new EventLoaders<EventLoader>(),
                onRelease: new EventLoaders<EventLoader>()
            });
        }
        followerEvents = new EventLoaders<EventLoader>();
    }

    export function pushMotions() {
        if (Debug.debugMotions) Debug.showDebugFloating("Push motions (scenes)", 50, 50, true);

        buttonEvents.forEach(events => {
            events.onPress.pushEvents();
            events.onRelease.pushEvents();
        });

        followerEvents.pushEvents();
    }

    export function popMotions() {
        if (Debug.debugMotions) Debug.showDebugFloating("Pop motions (scenes)", 50, 50, true);
        
        buttonEvents.forEach(events => {
            events.onPress.popEvents();
            events.onRelease.popEvents();
        });

        followerEvents.popEvents();
    }

}
