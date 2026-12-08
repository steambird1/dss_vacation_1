enum ColorPalette {
    Black = 15,
    Blonde = 14,
    Brown = 13,
    DarkPurple = 12,
    LightPurple = 11,
    Purple = 10,
    LightBlue = 9,
    Blue = 8,
    Green = 7,
    Cyan = 6,
    Yellow = 5,
    Orange = 4,
    Pink = 3,
    Red = 2,
    White = 1
}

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

    /**
     * Popping the bottom means clearing the bottom, instead of providing nothing.
     */
    popEvents() {
        if (this.eventStack.length) {
            this.eventStack.pop();
      }
      if (!this.eventStack.length) {
        this.eventStack.push([]);
      }
	}

	reset() {
		if (this.eventStack.length) {
			this.eventStack[this.eventStack.length - 1] = [];
		} else {
			this.eventStack = [[]];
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

function sgn(x: number) {
    if (x > 0) return 1;
    else if (x < 0) return -1;
    return 0;
}

function fetchFrom<T>(arr: T[], id: number, norm: T) : T {
    return id < arr.length ? arr[id] : norm;
};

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
                    // debug
                    //game.showLongText(`Cleared: id ${id}`, DialogLayout.Bottom);
                    // end.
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


  export function pushScene() {
    timeoutEvents.pushEvents();
    intervalEvents.pushEvents();
  }

  export function popScene() {
    timeoutEvents.popEvents();
    intervalEvents.popEvents();
  }

    export function init() {
        game.addScenePushHandler(() => {
          pushScene();
        });
        game.addScenePopHandler(() => {
          popScene();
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

        showOnSprite(sprite: Sprite, persistent: boolean = true) {
            animation.runImageAnimation(sprite, this.scenes, this.interval, persistent);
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


namespace Fx8Math {
    export const sinTable = [0.0, 0.015625, 0.03515625, 0.05078125, 0.0703125, 0.0859375, 0.10546875, 0.12109375, 0.140625, 0.15625, 0.171875, 0.19140625, 0.20703125, 0.2265625, 0.2421875, 0.2578125, 0.27734375, 0.29296875, 0.30859375, 0.32421875, 0.34375, 0.359375, 0.375, 0.390625, 0.40625, 0.421875, 0.4375, 0.453125, 0.46875, 0.484375, 0.5, 0.515625, 0.53125, 0.54296875, 0.55859375, 0.57421875, 0.5859375, 0.6015625, 0.6171875, 0.62890625, 0.64453125, 0.65625, 0.66796875, 0.68359375, 0.6953125, 0.70703125, 0.71875, 0.73046875, 0.7421875, 0.75390625, 0.765625, 0.77734375, 0.7890625, 0.796875, 0.80859375, 0.8203125, 0.828125, 0.83984375, 0.84765625, 0.85546875, 0.8671875, 0.875, 0.8828125, 0.890625, 0.8984375, 0.90625, 0.9140625, 0.921875, 0.92578125, 0.93359375, 0.94140625, 0.9453125, 0.94921875, 0.95703125, 0.9609375, 0.96484375, 0.96875, 0.97265625, 0.9765625, 0.98046875, 0.984375, 0.98828125, 0.9921875, 0.9921875, 0.99609375, 0.99609375, 0.99609375, 1.0, 1.0, 1.0];
    export let sinFx8: Fx8[] = [];

    // 将角度归一化到 0-359 度
    function normalizeAngle(angle: number): number {
        let a = Math.round(angle) % 360;
        if (a < 0) a += 360;
        return a;
    }

    /**
     * 计算正弦值，输入角度（度），返回 Fx8 定点数
     */
    export function sin(angle: number): Fx8 {
        let a = normalizeAngle(angle);
        if (a <= 90) {
            if (a === 90) return Fx8(1.0);
            return sinFx8[a];
        } else if (a <= 180) {
            let idx = 180 - a;
            if (idx === 90) return Fx8(1.0);
            return sinFx8[idx];
        } else if (a <= 270) {
            let idx = a - 180;
            if (idx === 90) return Fx8(-1.0);
            return Fx.neg(sinFx8[idx]);
        } else {
            let idx = 360 - a;
            if (idx === 90) return Fx8(-1.0);
            return Fx.neg(sinFx8[idx]);

        }
    }

    /**
     * 计算余弦值，输入角度（度），返回 Fx8 定点数
     */
    export function cos(angle: number): Fx8 {
        return sin(angle + 90);
    }
}

// On-load code
for (let i = 0; i < 90; i++) {
    Fx8Math.sinFx8[i] = Fx8(Fx8Math.sinTable[i]);
}

class Rectangle {
    x1: number;
    y1: number;
    x2: number;
    y2: number;

    constructor(x1: number, y1: number, x2: number, y2: number) {
        this.x1 = x1;
        this.x2 = x2;
        this.y1 = y1;
        this.y2 = y2;
    }

    forEach(action: (x: number, y: number) => void) {
        for (let i = this.y1; i <= this.y2; i++) {
            for (let j = this.x1; j <= this.x2; j++) {
            action(j, i);
            }
        }
    }

    within(x: number, y: number) {
        return x >= this.x1 && x <= this.x2 && y >= this.y1 && y <= this.y2;
    }

    pickRandom(precision: number = 1): { x: number, y: number } {

        const power = Math.pow(10, precision);
        const randomFloat = () => Math.floor(Math.random() * power) / power;

        const xRange = this.x2 - this.x1 + 1;
        const yRange = this.y2 - this.y1 + 1;
        const xRandom = this.x1 + randomFloat() * xRange;
        const yRandom = this.y1 + randomFloat() * yRange;
        return { x: xRandom, y: yRandom };
    }

}

namespace Customized {
  // WARNING: Tiles are NOT verified.
  export class CombinedTiles {
    tensor: Image[];
    width: number;
    height: number;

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

    protected uniqueTensors(): { uniques: Image[], mapping: Buffer } {
        const uniqueTensors: Image[] = [];
		const tmpBuffer = Buffer.create(4 + this.width * this.height);
		tmpBuffer.setNumber(NumberFormat.UInt16LE, 0, this.width);
		tmpBuffer.setNumber(NumberFormat.UInt16LE, 2, this.height);
		for (let i = 0; i < this.tensor.length; i++) {
			const indexId = uniqueTensors.indexOf(this.tensor[i]);
              if (indexId === -1) {
                  uniqueTensors.push(this.tensor[i]);
                  tmpBuffer.setUint8(4 + i, uniqueTensors.length - 1);
			  } else {
				  tmpBuffer.setUint8(4 + i, indexId);
              }
        }
        return { uniques: uniqueTensors, mapping: tmpBuffer };
      }

      outputTilemap(): tiles.TileMapData {
          const result = this.uniqueTensors();  // Direct unpack not supported

          return tiles.createTilemap(
              result.mapping, image.create(this.width, this.height), result.uniques, TileScale.Sixteen
          );
      }
}

  export class ComplexTiles extends CombinedTiles {
    wallAreas: Rectangle[];

    constructor(tensor: Image[], width: number, height: number) {
      super(tensor, width, height);
      // Without this, initializer will crash
      this.wallAreas = [];
    }

    outputTo(xLeft: number, yTop: number) {
      super.outputTo(xLeft, yTop);
      const xEnd = xLeft + this.width, yEnd = yTop + this.height;
      for (let y = yTop; y < yEnd; y++) {
        for (let x = xLeft; x < xEnd; x++) {
          tiles.setWallAt(tiles.getTileLocation(x, y), false);
        }
      }
      this.wallAreas.forEach(wall => {
        wall.forEach((x, y) => {
          tiles.setWallAt(tiles.getTileLocation(x, y), true);
        });
      });
      }

      outputTilemap(): tiles.TileMapData {
          const result = this.uniqueTensors();  // Direct unpack not supported
          const wallImage = image.create(this.width, this.height);
          this.wallAreas.forEach(wall => {
              wallImage.fillRect(wall.x1, wall.y1, wall.x2 - wall.x1 + 1, wall.y2 - wall.y1 + 1, 1);
          });
          return tiles.createTilemap(
              result.mapping, wallImage, result.uniques, TileScale.Sixteen
          );
      }
  }
}

const emptyImage: Image = image.create(16, 16);

function displayText(content: string, x: number, y: number, color: ColorPalette, fixed: boolean = true) {
    const tmpSprite = sprites.create(emptyImage, SpriteKind.TextDisplayer);
    tmpSprite.setPosition(x, y);
    tmpSprite.sayText(content, undefined, undefined, color);
    tmpSprite.setFlag(SpriteFlag.RelativeToCamera, fixed);
    return tmpSprite;
}

function clearText() {
    sprites.destroyAllSpritesOfKind(SpriteKind.TextDisplayer);
}
