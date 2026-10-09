class EventLoader {
    executor: () => void;
    enabled: boolean;

    constructor(executor: () => void, enabled: boolean = true) {
        this.executor = executor;
        this.enabled = enabled;
    }

    run() {
        if (this.enabled) this.executor();
    }
}

class EventLoaders<EventType extends EventLoader> {
    eventStack: EventType[][];

    constructor() {
        this.eventStack = [[]];
    }

    push(event: EventType) {
        this.eventStack[this.eventStack.length - 1].push(event);
    }

    pushEvents() {
        this.eventStack.push([]);
    }

    popEvents() {
        if (this.eventStack.length) {
            this.eventStack.pop();
        }
    }

    run() {
        // It is possible to delete elements at runtime
        this.eventStack[this.eventStack.length - 1].slice().forEach(event => event.run());
    }
}

function distance(x1: number, y1: number, x2: number, y2: number): number {
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
}

/**
 * This equivalent provides substitution of setTimeout / setInterval.
 * 
 * However, the principle is:
 * 
 *  - For timeout-like, i.e. once-only tasks, it is suitable to use setTimeout().
 *  - For interval-like, i.e. multi-run tasks, whether to use setInterval or to register
 *      independent handler must be weighed. If the task is about multiple
 *      and dynamic calls (e.g. animations), then setInterval() might be suitable.
 *      Otherwise, like dialog (which is bound to a sprite that usually exists
 *      throughout the game), it will be better to use its own system
 *      to prevent the cost of memory access.
 */
namespace Equivalent {

    class TimeoutEventLoader extends EventLoader {
        interval: number;
        nextTrigger: number;
        registry: number;

        constructor(executor: () => void, interval: number, nextTrigger: number, registry: number) {
            super(executor, true);
            this.interval = interval;
            this.nextTrigger = nextTrigger;
            this.registry = registry;
        }

        run() {
            const runtimeBase = game.runtime();
            if (runtimeBase >= this.nextTrigger) {
                super.run();
                if (this.interval >= 0) {
                    this.nextTrigger = runtimeBase + this.interval;
                }
            }
        }
    }

    const timeoutEvents = new EventLoaders<TimeoutEventLoader>();
    const intervalEvents = new EventLoaders<TimeoutEventLoader>();

    // Maximum of timeout that you believe to exist
    let registryId = 0;

    function setTimeoutInt(callback: () => void, time: number, isInterval: boolean): number {
        // Insertion sort is used because memory on machine is limited
        // and the number of events won't be so many.
        const targetObject = isInterval ? intervalEvents : timeoutEvents;
        const targetLen = targetObject.eventStack.length - 1;
        const currentEvents = targetObject.eventStack[targetLen];
        const expectedTrigger = time + game.runtime();
        const targetTrigger = new TimeoutEventLoader(callback, isInterval ? time : -1, expectedTrigger, ++registryId);
        currentEvents.push(targetTrigger);
        return targetTrigger.registry;
    }

    export function setTimeout(callback: () => void, time: number): number {
        return setTimeoutInt(callback, time, false);
    }

    export function setInterval(callback: () => void, time: number): number {
        return setTimeoutInt(callback, time, true);
    }

    function clearTimeoutInt(id: number, isInterval: boolean) {
        const targetObject = isInterval ? intervalEvents : timeoutEvents;
        for (let i = targetObject.eventStack.length - 1; i >= 0; i--) {
            const currentEvents = targetObject.eventStack[i];
            let done = false;
            // Binary search
            let l = 0, r = currentEvents.length - 1;
            while (l <= r) {
                const mid = (l + r) >> 1;
                if (currentEvents[mid].registry == id) {
                    currentEvents[mid].enabled = false;
                    done = true;
                    break;
                } else if (currentEvents[mid].registry < id) {
                    l = mid + 1;
                } else {
                    r = mid - 1;
                }
            }
            if (done) break;
        }
    }

    export function clearTimeout(id: number) {
        clearTimeoutInt(id, false);
    }

    export function clearInterval(id: number) {
        clearTimeoutInt(id, true);
    }

    export function init() {
        game.addScenePushHandler(() => {
            timeoutEvents.pushEvents();
            intervalEvents.pushEvents();
        });
        game.addScenePopHandler(() => {
            timeoutEvents.popEvents();
            intervalEvents.popEvents();
        });
        game.onUpdate(() => {
            // TODO: Main service loop... (This will REMOVE timeouts, whenever necessary)
            const timeoutTarget = timeoutEvents.eventStack[timeoutEvents.eventStack.length - 1];
            const currentTimeouts = timeoutTarget.slice();
            const baseTime = game.runtime();
            currentTimeouts.forEach(curEvent => {
                if (curEvent.nextTrigger <= baseTime) {
                    curEvent.run();
                    curEvent.enabled = false;
                }
            });
            intervalEvents.run();

            const doRemoval = (target: TimeoutEventLoader[]) => {
                let valid = 0;
                for (let i = 0; i < target.length; i++) {
                    if (target[i].enabled) {
                        if (valid < i) {
                            target[valid] = target[i];
                        }
                        valid++;
                    }
                }
                while (target.length > valid) target.pop();
            };

            doRemoval(timeoutTarget);
            doRemoval(intervalEvents.eventStack[intervalEvents.eventStack.length - 1]);

        });
    }
}

namespace TileAnimation {
    export class Animation {
        scenes: Image[];
        interval: number;
        current: number;
        lastRun: number;

        constructor(scenes: Image[], interval: number) {
            this.scenes = scenes;
            this.interval = interval;
            this.current = 0;
            this.lastRun = 0;
        }

        show(target: tiles.Location): boolean {
            if (this.current >= this.scenes.length) {
                this.current = 0;
                return false;
            }
            const runtimeBase = game.runtime();
            if (this.lastRun + this.interval <= runtimeBase) {
                tiles.setTileAt(target, this.scenes[this.current]);
                this.lastRun = runtimeBase;
            }
            this.current++;
            return true;
        }

        showAll(target: tiles.Location) {
            let id: number = 0;
            id = Equivalent.setInterval(() => {
                if (!this.show(target)) {
                    Equivalent.clearInterval(id);
                }
            }, this.interval);
        }
    }

    export function randomAnimation(xStart: number, yStart: number, xEnd: number, yEnd: number,
            probEvery: number, prob: number, animation: Animation
    ) : number {
        return Equivalent.setInterval(() => {
            const choice = randint(0, 100) / 100;
            if (choice <= prob) {
                const xActual = randint(xStart, xEnd);
                const yActual = randint(yStart, yEnd);
                animation.showAll(tiles.getTileLocation(xActual, yActual));
            }
        }, probEvery);
    }

}