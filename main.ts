namespace SpriteKind {
    export const TextDisplayer = SpriteKind.create();
    export const ParadeWalker = SpriteKind.create();
    export const Police = SpriteKind.create();
    export const NormalCrowd = SpriteKind.create();
    export const Introducer = SpriteKind.create();
    export const Indicator = SpriteKind.create();
    export const Furniture = SpriteKind.create();
    export const Pickable = SpriteKind.create();
}

/*
Current status:

Scene 1950:			Written				Tested (Passed)
Scene 1970:			Written				Partially Tested (Passed)
Scene 1990:			Written				Tested (Passed)
Scene 2010:			Written				---

    Scene 2010 can't load !!


Also Major TODO: Music and sound effects !!!
Bugfix TODO:

Some minor improvements can be done:
(These are to be done after the compulsory parts are done)
- Scene 1970:
    Add campfire for the gathering-and-performance scene

- Scene 1990:
    Add metal gate for the school, cars en route, and other pedestrians
*/

// deprecated, but still used in code
let moveLeftHandler: () => void = function() {};
let moveRightHandler: () => void = function() {};

namespace Debug {
    export const forcedOverride: boolean = Debug.isDebug;
    export const forcedJump: string = ""; // to debug: scene1970enroute
    export const isPoliceDispDebug: boolean = false;
    export const isFleetDebug2: boolean = false;
    export const isDebugParaderDestroy: boolean = false;
    export const isDebugLocSel: boolean = false;
    export const isDebugMovement: boolean = false;
    export const isDebugPickup: boolean = true;
    export const showTargetScene: boolean = true;
    export const isSkipModernParader: boolean = false;
    export const isStayingAtHome: boolean = false;
}

// This class does NOT take over the control of users.
class ColumnMover {

    player: Sprite;
    row: number;
    rlimit: number;
    current: number;
    moveUnit: number;

    constructor(player: Sprite, row: number, rlimit: number, moveUnit: number) {
        this.player = player;
        this.row = row;
        this.rlimit = rlimit;
        this.current = 0;
        this.moveUnit = moveUnit;
    }

    repaint() {
        // debug
        // displayText(`Current: ${this.current}/${this.rlimit}`, 80, 30, ColorPalette.Red);
        // end
        this.player.setPosition(this.current * tileW, this.row * tileH);
        scene.cameraFollowSprite(this.player);
    }

    moveLeft() {
        const target = this.current - this.moveUnit;
        if (target >= 0) {
            this.current = target;
            this.repaint();
        }
    }

    moveRight() {
        const target = this.current + this.moveUnit;
        if (target < this.rlimit) {
            this.current = target;
            this.repaint();
        }
    }
}

namespace Debug {
    export const isExplainingParader: boolean = true;
}

namespace ParadeManager {
    export class Parader {

        mover: CombinedMotions.SimpleMover;
        y: number;
        xFrom: number;
        xTo: number;
        xSpeed: number;
        enabled: boolean = false;
        boundHandler: () => void;
        intervalHandle: number;

        constructor(mover: CombinedMotions.SimpleMover, y: number, xFrom: number, xTo: number, xSpeed: number) {
            this.mover = mover;
            this.y = y;
            this.xFrom = xFrom;
            this.xTo = xTo;
            this.xSpeed = xSpeed;
            this.intervalHandle = -1;
            this.boundHandler = () => { this.mover.sprite.setPosition(this.xFrom, this.y); };

        }

        activate(xStart: number, changeVis: boolean = true) {
            if (changeVis) {
                this.mover.sprite.setFlag(SpriteFlag.Invisible, false);
            }

            this.mover.sprite.setPosition(xStart, this.y);
            this.mover.sprite.setVelocity(this.xTo > this.xFrom ? this.xSpeed : -this.xSpeed, 0);
            this.enabled = true;
            this.intervalHandle = Equivalent.setInterval(() => this.update(), 1);
        }

        deactivate(changeVis: boolean = true) {
            if (changeVis) {
                this.mover.sprite.setFlag(SpriteFlag.Invisible, true);
            }

            this.enabled = false;
            Equivalent.clearInterval(this.intervalHandle);
            this.intervalHandle = -1;
        }

        // Updater is called by delegation handler; don't handle it on your own
        update() {
            if (this.enabled) {
                if (this.mover.sprite.x <= this.xTo) {
                    // debug...
                    // game.showLongText("<Sprite returning>", DialogLayout.Center);
                    // end.
                    this.boundHandler();
                }
            }

        }

    }

    // This function ALSO REGISTERS THEM as construction
    export function loadParadeGroup(templates: (() => CombinedMotions.SimpleMover)[], desc: string, xBase: number, yBase: number,
        xFrom: number, xTo: number, xSpeed: number,
        rowMargin: number, colMargin: number): Parader[] {
        const result: Parader[] = [];
        const lines = desc.split("\n");
        for (let i = 0; i < lines.length; i++) {
            const curLine = lines[i];
            const yCoord = yBase + rowMargin * i;
            for (let j = 0; j < curLine.length; j++) {
                const curChar = curLine[j];
                if (curChar == ' ') continue;

                const xCoord = xBase + colMargin * j;
                const instance = new Parader(templates[parseInt(curChar, 36)](), yCoord, xFrom, xTo, xSpeed);
                if (Debug.isExplainingParader) {
                    Debug.log(`Setting parader ${curChar}: y=${Math.floor(yCoord)}, x=${Math.floor(xFrom)}..${Math.floor(xTo)} from ${Math.floor(xCoord)} spd=${Math.floor(xSpeed)}`);
                }
                instance.activate(xCoord, true);
                result.push(instance);
            }
        }
        return result;
    }
}

namespace Debug {
    export const isFleetDebug: boolean = false;
}

namespace FleetManager {
  export class Fleet {
    cars: Sprite[];
    model: () => Sprite;
    modelSize: number;
    totalCount: number;
    exitLoc: number;
    generation: number;
	  exitPrep: number;
	  onArrival: () => void;

    constructor(model: () => Sprite, modelSize: number,
      totalCount: number, exitLoc: number = 0) {
      this.cars = [];
      this.model = model;
      this.modelSize = modelSize;
      this.totalCount = totalCount;
      this.exitLoc = exitLoc;
      this.generation = -1;
		this.exitPrep = -1;
		this.onArrival = () => { };
    }

    spawn(refreshInterval: number = 100) {
      this.generation = Equivalent.setInterval(() => {
        if (this.cars.length >= this.totalCount) {
          Equivalent.clearInterval(this.generation);
          this.generation = -1;
          if (this.exitLoc > 0) {
            this.exitPrep = Equivalent.setInterval(() => {
              while (this.cars.length > 0 && this.cars[0].x >= this.exitLoc) {
                  //if (Debug.isFleetDebug) {
                      //game.showLongText("Destroy!", DialogLayout.Bottom);
                  //}
                sprites.destroy(this.cars[0]);
                this.cars.splice(0, 1);
              }
              if (this.cars.length === 0) {
				  Equivalent.clearInterval(this.exitPrep);
				  this.exitPrep = -1;
				  this.onArrival();
              } else {
                  if (Debug.isFleetDebug) {
                      this.cars[0].sayText(`${this.cars[0].x}/${this.exitLoc}`);
                  }
              }
            }, refreshInterval);
          }
        } else if (this.cars.length === 0 || this.cars[this.cars.length - 1].x > this.modelSize) {
          const newSprite = this.model();
          this.cars.push(newSprite);
        }
      }, refreshInterval);
    }

    destroy() {
      if (this.generation >= 0) Equivalent.clearInterval(this.generation);
      if (this.exitPrep >= 0) Equivalent.clearInterval(this.exitPrep);
      this.cars.forEach(car => sprites.destroy(car));
      this.cars = [];
    }
  }
}
// Initializers for globals begin

const buttonEvents = ButtonManager.init();
Equivalent.init();
Equivalent.pushScene();
CombinedMotions.load(buttonEvents);
Dialoger.load();
SpriteActions.init();
Backpack.init(buttonEvents);

// Globals begin

// Unless for special tiles, let's have 16*16 tiles by default
const tileW = 16, tileH = 16;

const initBackground: Image = assets.image`lunarnewyear`;
const timelineBackground: Image = assets.image`stage`;

const emptyTile: Image = myTiles.transparency16;
const unlockedTile: Image = emptyTile;
const lockedTile: Image = assets.tile`tileLocked`;
const selectedTile: Image = assets.tile`tileSelected`;

const emptyTilemap = tilemap`emptyTilemap`;
const scaleTilemap = tilemap`levelScale`;
// This is for the 1950s situation
const squareTilemap = tilemap`levelSquare`;
const scaleRow = 5;

const policeStandingImage = assets.image`policeFace`;

const timelines = ["1950", "1970", "1990", "2010"];
//let currentSelection = 0;
// no Moving right now
/**
 * Button registry reserved
 */


// const playerMover = new CombinedMotions.SimpleMover(sprites.create(sprites.builtin.villager3WalkFront1, SpriteKind.Player), 30);
const playerMover = CombinedMotions.builtins.villager3(SpriteKind.Player, 30);
const playerSprite = playerMover.sprite;
const currentMoving = new ColumnMover(playerSprite, 6, 24, 6);
// A person will be indicating what is happening by standing in front of an area of every situation
// (and waits for trigger)

const emptySpeaker = new Dialoger.DialogText([], [], [], []);

/*
Introducer is not displayed in certain scenes
*/
const introSprite = sprites.create(Customized.images.fixedSpeaker, SpriteKind.Introducer);
const introSpeaker = new Dialoger.DialogSprite(introSprite,
    [playerSprite],
    emptySpeaker,
    3 * tileW, 5 * tileW);
const introFollower = new CombinedMotions.EventRestrictedFollower(introSprite, playerSprite, 15);


const deferredCleans = new EventLoaders<EventLoader>();

// The introduction should be invisible first
introSprite.setFlag(SpriteFlag.Invisible, true);

buttonEvents.pressHandler[ButtonManager.ButtonIds.left].push(new EventLoader(() => { moveLeftHandler(); }));
buttonEvents.pressHandler[ButtonManager.ButtonIds.right].push(new EventLoader(() => { moveRightHandler(); }));
// Crash logic - to be written later
function crash() {
    // TODO...
    Debug.panic("crash() has been called");
}

// id must be in format of 1<<...
function showIntroduction(id: number, content: string, subtitle: string) {
    const introFlags = settings.readNumber("introFlags");
    if ((introFlags !== undefined) && !(introFlags & id)) {
        if (subtitle === "") {
            game.splash(content);
        } else {
            game.splash(content, subtitle);
        }
        settings.writeNumber("introFlags", introFlags | id);
    }
}

function transferToPage(pageName: string, transferWork: () => void, sleep: number = 1000) {
    tiles.setCurrentTilemap(emptyTilemap);
    scene.setBackgroundColor(ColorPalette.Black);
    if (Debug.showTargetScene) {
        game.showDialog(pageName, "<Page switch>");
    }
    transferWork();
    Equivalent.setTimeout(() => {
        showPages(pageName);
    }, sleep);
}

function moveIndicator(degree: number) {
    const img = assets.image`moveRightIndicator`;
    if (degree === 90) {
        return img;
     } else {
  		return img.rotated(degree - 90);
  	 }
 }

class Indication {
	sprite: Sprite;
	autoDestroy: boolean;
	onEvent: () => void;
	private intervalId: number;

	constructor(predicate: () => boolean, direction: number, locationX: number, locationY: number) {
		this.autoDestroy = false;

	    const indicationSprite = sprites.create(moveIndicator(direction), SpriteKind.Indicator);
	    indicationSprite.setPosition(locationX, locationY);
	    indicationSprite.setFlag(SpriteFlag.RelativeToCamera, true);
		indicationSprite.setFlag(SpriteFlag.Ghost, true);
		this.sprite = indicationSprite;
        this.onEvent = () => {};
		this.intervalId = Equivalent.setInterval(() => {
			if (predicate()) {
				this.onEvent();
				if (this.autoDestroy) {
					this.destroy();
				}
	        }
	    }, 1);
	}

	destroy() {
		sprites.destroy(this.sprite);
  		Equivalent.clearInterval(this.intervalId);
	}
}

class Portal {
	sprite: Sprite;

	constructor(x: number, y: number) {
        const portalAnimation = Customized.teleportGate.animation;
		this.sprite = sprites.create(portalAnimation.scenes[0], SpriteKind.Indicator);
        this.sprite.setPosition(x, y);
        portalAnimation.showOnSprite(this.sprite, true);
	}

	load(targetAction: () => void): EventLoader {
		return new EventLoader(() => {
			if (this.sprite.overlapsWith(playerSprite)) {
				targetAction();
			}
		});
	}
}

const dunyarzad: Backpack.BackpackObject[] = [
    new Backpack.BackpackObject(Customized.oldPhoto.result, { x: 60, y: 98 }, "altfoto", "老照片", "一张老照片，似乎来自那个每个人都参加国庆游行、看烟花的时代。", 5),
    new Backpack.BackpackObject(Customized.draft.result, { x: 70, y: 98 }, "draft", "稿纸", "一叠泛黄的稿纸，上面似乎写着几十年前自创的剧本。纸上留下了寒冷与温暖交织的印记。", 5),
    new Backpack.BackpackObject(Customized.television.result, { x: 120, y: 72 }, "fernsehen", "电视机", "一台旧电视机，屏幕上似乎已经留下了永久的印记。但看的人似乎越来越少。", 5),
    new Backpack.BackpackObject(Customized.handy.result, { x: 130, y: 72 }, "handy", "手机", "一台手机，似乎用得不少，而且还能开机。", 5)
];

const inventory = new Backpack.InventoryDisplayer(dunyarzad, (obj) => {
	return `${obj.name} (已获取 ${obj.capacity - obj.remain} / ${obj.capacity})`;	
}, (obj) => {
	return obj.desc;
});

enum IntroLocation {
  Inside, Outside, Unset
}

// This is rarely used right away, only in the 1970.
const globalStatus = {
  introLoc: IntroLocation.Unset	/* TODO: have minimum test about its effects */
};

// This house can be reused for both 1990-home scene and 2010,
// with only a small number of differences.
function renderModernHouse() {
	const paintings = {
		// Parader configuration... This is to be adjusted with 
		xBase: 4 * tileW,
		xFrom: 5.5 * tileW,
		xTo: 4 * tileW,
        yBase: 3.5 * tileH,
        marginCol: 8
	};

	// The main work is about initializing paraders in the television area, in some ways:
	const paraders = Debug.isSkipModernParader ? [] : ParadeManager.loadParadeGroup(
		[() => {
			const parader = new CombinedMotions.SimpleMover(
				sprites.create(sprites.builtin.villager2WalkFront1), -1
			);
			characterAnimations.loopFrames(parader.sprite,
				[
					sprites.builtin.villager2WalkLeft1,
					sprites.builtin.villager2WalkLeft2,
					sprites.builtin.villager2WalkLeft3
				], 500, characterAnimations.rule(Predicate.MovingLeft)
			);
			return parader;
		}, () => {
			const parader = new CombinedMotions.SimpleMover(
				sprites.create(sprites.builtin.villager1WalkFront1), -1
			);
			characterAnimations.loopFrames(parader.sprite,
				[
					sprites.builtin.villager1WalkLeft1,
					sprites.builtin.villager1WalkLeft2,
					sprites.builtin.villager1WalkLeft3
				], 500, characterAnimations.rule(Predicate.MovingLeft)
			);
			return parader;
		}], `0 1 0`, paintings.xBase, paintings.yBase, paintings.xFrom, paintings.xTo, 5, 64, paintings.marginCol
    );
    
    let paraderDestroyed: boolean = false;
    const paraderDestroyer = () => {
        if (paraderDestroyed) return;
        paraderDestroyed = true;
        paraders.forEach(parader => {
            parader.deactivate();
            parader.mover.sprite.destroy();
		});
    };

	deferredCleans.push(new EventLoader(() => {
        paraderDestroyer();
    }));

    tiles.setCurrentTilemap(tilemap`modernHouse`);

	return {
		paintings: paintings,
        paraders: paraders,
        paraderDestroy: paraderDestroyer
	};
}

function showPages(pageName: string) {

    const normalPlayerConfig = (state: boolean) => {
        playerMover.configButtons(state);
		playerSprite.setFlag(SpriteFlag.Invisible, !state);
        introSprite.setFlag(SpriteFlag.Invisible, !state);
    };

    sprites.destroyAllSpritesOfKind(SpriteKind.Indicator);

    deferredCleans.run();
    deferredCleans.eventStack = [[]];
    clearText();
    normalPlayerConfig(true);
    Equivalent.popScene();
	Equivalent.pushScene();
	introFollower.onStateChange = (_v1, _v2) => { };
    introFollower.unfollow();
	introSpeaker.onDialogFinish = () => { };

    moveLeftHandler = () => { };
    moveRightHandler = () => { };
    buttonEvents.buttonA.reset();
    buttonEvents.buttonB.reset();

  switch (pageName) {
    case "scene1970enroute":
    case "scene1970main": {
      if (globalStatus.introLoc === IntroLocation.Unset) globalStatus.introLoc = IntroLocation.Inside;
    }
      break;
    default: {
      globalStatus.introLoc = IntroLocation.Unset;
    }
      break;
    }

    switch (pageName) {
        case "scene1990":
    	case "scene1990home":
    	case "scene2010":
    	{
    		scene.cameraFollowSprite(introSprite);
                playerMover.configButtons(false);
                introFollower.speed = 12;
    	}
    		break;
    	default:
    	{
                scene.cameraFollowSprite(playerSprite);
                introFollower.speed = 15;
    	}
    		break;
    }

    scene.setBackgroundImage(img``);

    switch (pageName) {
        case "init": {
            normalPlayerConfig(false);
            scene.setBackgroundImage(initBackground);
            tiles.setCurrentTilemap(emptyTilemap);
            playerSprite.setFlag(SpriteFlag.Invisible, true);
            displayText("过节的变迁", 80, 60, ColorPalette.Black);
            displayText("点击 [A] 启动", 70, 110, ColorPalette.Blue);
            buttonEvents.buttonA.push(new EventLoader(() => {
                showPages("timeline");
            }));
        }
            break;
        case "timeline": {
            normalPlayerConfig(false);
            playerSprite.setFlag(SpriteFlag.Invisible, false);
            scene.setBackgroundImage(timelineBackground);
            tiles.setCurrentTilemap(scaleTilemap);
            // displayText("选择时间...", 80, 60, ColorPalette.Black);
            // Read unlock status...
            const currentSel = settings.readNumber("currentSel");
            let selectedId = -1;
            if (currentSel !== undefined) {
                selectedId = currentSel;
                currentMoving.current = 1 + 6 * currentSel;
            }
            for (let i = 0; i < timelines.length; i++) {
                const tileCol = 6 * i + 1;
                const tileLoc = tiles.getTileLocation(tileCol, scaleRow + 1);
                const unlockKey = `unlocked${i}`;
                // Initialize also the labels...
                displayText(timelines[i], tileCol * tileW, (scaleRow + 1) * tileH, ColorPalette.Black, false);
                if (settings.readNumber(unlockKey) === 1) {
                    // debug
                    // displayText(`Tile-unlocked: ${i}`, 80, 100, ColorPalette.Red);
                    tiles.setTileAt(tileLoc, unlockedTile);
                } else {
                    tiles.setTileAt(tileLoc, lockedTile);
                }
            }
            currentMoving.repaint();
            showIntroduction(1 << 0, "左右选择，然后按 [A] 进入场景。按 [A] 继续", "");
            moveLeftHandler = () => {
                currentMoving.moveLeft();
            }
            moveRightHandler = () => {
                currentMoving.moveRight();
            }
			buttonEvents.buttonA.push(new EventLoader(() => {
				// Prepare to enter somewhere else - simply by decoding...
				const curXTile = Math.floor(currentMoving.player.x / tileW);
				const curXId = Math.floor((curXTile - 1) / 6);
				const unlockKey = `unlocked${curXId}`;
				if (settings.readNumber(unlockKey) === 1) {
					showPages(`scene${timelines[curXId]}`);
				}
			}));
        }
            break;
        case "scene1950": {
            // Before setting the scene, move the user
            // TODO: Allow user move out of current tile map area (by enlarging the tilemap, maybe...)
            // Then add a paschal ovum - when the person leaves the area, the display disappears

            const dialog = {
                entry: new Dialoger.DialogText(
                    ["在那个时候...", "我们参加这样的盛大游行。", "很多学校都会参加。", "学校们会有自己的特色方阵。"],
                    [1500, 3000, 3000, 4000],
                    [1500, 1000, 1000, 9000],
                    []
                ),
                // Special dialog for 1950 scene...
                // TODO: also consider a dialog for "after-that" (telling that there is a traffic control)
                traffic: new Dialoger.DialogText(["要走快点了。", "外滩人太多，", "会有交通管制。"], [1200, 1500, 1700], [2000, 2500, 2500], [ColorPalette.Black, ColorPalette.Black, ColorPalette.Black]),
                trafficPolice: new Dialoger.DialogText(["前面人很多！", "要交通管制了！"], [1400, 1800], [2500, 2400], [ColorPalette.Black, ColorPalette.Black]),
                firework: new Dialoger.DialogText(
                    ["这时候，会有烟花表演。", "许多人都会来看。", "尽管当时还是单休，", "大家都会这样享受这个假期。"],
                    [1500, 1500, 2000, 2100],
                    [2200, 2200, 2600, 2600],
                    [])
            };
            const status = {
              firstDialogDone: false,              // Used to unlock paschal ovum, if to be provided
              requireRush: false,
              fireworkReady: false
            };

            // debug
            if (Debug.isDebug) {
                buttonEvents.buttonB.push(new EventLoader(() => {
                game.showLongText(`speaker: ${introSpeaker.dialog.currentId}/${introSpeaker.dialog.length}; status:${introSpeaker.isActive}|${introSpeaker.isSpeaking}`, DialogLayout.Top);
            }));
            }
            
            // end.

            const paraders = ParadeManager.loadParadeGroup(
                // This is not well tested. Still, parade walkers are stuck somewhere...
                [() => {
                    const parader = new CombinedMotions.SimpleMover(
                        sprites.create(sprites.builtin.villager2WalkFront1), -1
                    );
                    characterAnimations.loopFrames(parader.sprite,
                        [
                            sprites.builtin.villager2WalkLeft1,
                            sprites.builtin.villager2WalkLeft2,
                            sprites.builtin.villager2WalkLeft3
                        ], 500, characterAnimations.rule(Predicate.MovingLeft)
                    );
                    return parader;
                }], `
00  0  0000   0  00
00  0  0  0   0  00
00  0  0  0   0  00
00  0  0000 0 0  00`, 0, 1.5 * tileH, 22 * tileW, 0.75 * tileW, 6, tileH, tileW);

            const marineEffectId = TileAnimation.randomAnimation(36, 0, 39, 7, 1000, 0.5,
                Customized.animations.marineTile(500)
            );
            deferredCleans.push(new EventLoader(() => {
                // debug
                if (Debug.isDebugParaderDestroy) {
                    game.showLongText("Destory parader!", DialogLayout.Bottom);
                }
                
                // end
                Equivalent.clearInterval(marineEffectId);
                // Deactive before destroy (will this work?)
                paraders.forEach(p => {
                    p.deactivate(true);
                });
                sprites.destroyAllSpritesOfKind(SpriteKind.ParadeWalker);
                sprites.destroyAllSpritesOfKind(SpriteKind.Police);
                sprites.destroyAllSpritesOfKind(SpriteKind.NormalCrowd);
                // debug
                if (Debug.isDebugParaderDestroy) {
                    game.showLongText("Parader destroyed **", DialogLayout.Bottom);
                }
            }));

            let crowdLineupX = 28 * tileW;
            let crowdLineupY = 1.5 * tileH;
            let furtherDone = false;

            const readyFurther = () => {
                // Trigger only once
                if (furtherDone) return;
                furtherDone = true;
                introSpeaker.onDialogFinish = () => { };            // Now speak over and over again

                status.firstDialogDone = true;
                tiles.setWallAt(tiles.getTileLocation(9, 7), false);    // Now allowed to leave
                // Only then do we initialize police - and let the paraders go away by never re-initialize them
                paraders.forEach(p => {
                    p.boundHandler = () => {
                        p.deactivate(true);
                    };
                });
                // Initialize police and their event of reminding traffic control

                const policeSprite = sprites.create(assets.image`policeFace`, SpriteKind.Police);
                policeSprite.setPosition(27 * tileW, 3 * tileH);    // Don't place at the very top to display dialog!
                const policeSpeaker = new Dialoger.DialogSprite(policeSprite, [playerSprite], dialog.trafficPolice, 20, 60);
                policeSpeaker.onDialog = (id) => false;

                const currentCrowd: CombinedMotions.SimpleMover[] = [];   // current number
                const movementRegistry: (SpriteActions.MovementTask | null)[] = [];
                let policeBarrierLoc = 0, lastSpawnCall = 0;
                const maxCrowdCount = 6;
                const spawnTimeLimit = 600;

                let crowdCrossing: number = -1;
                crowdCrossing = Equivalent.setInterval(() => {
                    // The logic is, when the barrier is fully set and reaching max crowd
                    // then exit
                    if (currentCrowd.length < maxCrowdCount && game.runtime() >= lastSpawnCall + spawnTimeLimit) {
                        const newcomer = CombinedMotions.builtins.villager2(SpriteKind.NormalCrowd, -1);
                        currentCrowd.push(newcomer);
                        movementRegistry.push(null);
                        newcomer.sprite.setPosition((26.5 - currentCrowd.length * 0.3) * tileW, tileH);
                        lastSpawnCall = game.runtime();
                    }
                    // TODO: Paschal ovum for player: if you cross BEFORE that time,
                    // you will get a dialog of "be rush!"
                    for (let i = currentCrowd.length - 1; i >= 0; i--) {
                        const crowd = currentCrowd[i];
                        if (crowd.sprite.x >= 28 * tileW) {
                            // The crowd shall line up to watch firework play.
                            if (crowdLineupY <= 4.5 * tileH) {
                                if (!movementRegistry[i]) {
                                    movementRegistry[i] = new SpriteActions.MovementTask(crowdLineupX, crowdLineupY, 2, 20, crowd.sprite);
                                }
                                crowdLineupX += 20;
                                if (crowdLineupX >= 33 * tileW) {
                                    crowdLineupX = 28 * tileW;
                                    crowdLineupY += 20;
                                }
                                currentCrowd.splice(i, 1);
                            } else {
                                crowd.sprite.setVelocity(1, -15);   // Departing because there are too many
                            }
                        } else if (policeBarrierLoc >= 7) {
                            crowd.sprite.setVelocity(0, -10);
                        } else {
                            if (crowd.sprite.y < (policeBarrierLoc + 0.5) * tileH) {
                                crowd.sprite.setVelocity(0, 25);
                            } else {
                                crowd.sprite.setVelocity(20, 0);
                            }
                        }
                        if (crowd.sprite.y <= 0.5 * tileH) {
                            sprites.destroy(crowd.sprite);
                            crowd.sprite = null;
                            currentCrowd.splice(i, 1);
                        }
                    }

                    if (policeBarrierLoc >= 7 && currentCrowd.length === 0) {
                        Equivalent.clearInterval(crowdCrossing);
                    }

                }, 100);

                policeSprite.setVelocity(0, 3);
                let policeBarrierMax = 7;
                const policeSetTileId = 28;

                Equivalent.setInterval(() => {
	                if (status.fireworkReady) {
	                  Firework.launch(36 * tileW, randint(10, 30) / 10 * tileH, randint(500, 1200));
	                }
                }, 1500);

                let policeSetBarrier: number = -1;
                policeSetBarrier = Equivalent.setInterval(() => {
                    let canProceed = policeBarrierLoc <= policeBarrierMax;

                    while (policeBarrierLoc < policeBarrierMax
                      && policeSprite.y >= policeBarrierLoc * tileH) {
                            const barrierSprite = sprites.create(assets.image`policeBarrier`, SpriteKind.Police);
                            barrierSprite.setPosition(policeSetTileId * tileW, (policeBarrierLoc * tileH) + (tileH >> 1));
                            tiles.setWallAt(tiles.getTileLocation(policeSetTileId, policeBarrierLoc), true);
                            canProceed = false;
                            policeBarrierLoc++;
                    }
                    // Debug:
                    if (Debug.isPoliceDispDebug) {
                        policeSprite.sayText(`${policeBarrierLoc}/${policeBarrierMax}`, undefined, undefined, ColorPalette.Blue);
                    }
                    // End debug
                    
                    policeSprite.setVelocity(0, canProceed ? 3 : 0);

                    if (policeBarrierLoc === 5) {
                        status.requireRush = true;
                        introSpeaker.dialog = dialog.traffic;
                        introFollower.follow();
                        policeSpeaker.onDialog = (id) => true;  // Force to interrupt dialog
                    }
                    if (policeBarrierLoc === 8) {
                        // TO BE CONSIDERED: If further plot requires, add removal of barriers (likely not needed)
                        Equivalent.clearInterval(policeSetBarrier);
                    }
                }, 6000);
                const thresholdX = policeSetTileId * tileW;
                const indicator = new Indication(() => (playerSprite.x > thresholdX && introSprite.x > thresholdX), 90, 110, 100);
				indicator.autoDestroy = true;
				let furtherNotifier: number = -1;
                furtherNotifier = Equivalent.setInterval(() => {

                    if (playerSprite.x > thresholdX && introSprite.x > thresholdX) {
                        status.fireworkReady = true;
                        introSpeaker.dialog = dialog.firework;
                        introSpeaker.onDialogFinish = () => {
                            // Ready for departing to the next scene...
                            // This requires asset for a door

                            // Show introduction right away or the player has to press the button once again
                            // which is absurd.
                            showIntroduction(1 << 2, "在门处按 [A] 退出此场景。", "");
                            // Indicator will be destoryed later normally
							const gateSprite = new Portal(30.5 * tileW, 2.5 * tileH);

							buttonEvents.buttonA.push(gateSprite.load(() => {
								// Exit scene through...
								settings.writeNumber("unlocked1", 1);
								showPages("timeline");
							}));
                        };
                        Equivalent.setTimeout(() => {
                            policeBarrierMax = 8;
                        }, 2000);
                        Equivalent.clearInterval(furtherNotifier);
                    }
                    if (playerSprite.x > 80) {
                        introSprite.follow(playerSprite, 20);
                    }
                }, 1);
                /*
                deferredCleans.push(new EventLoader(() => {
                    Equivalent.clearInterval(crowdCrossing);
                    Equivalent.clearInterval(policeSetBarrier);
                    Equivalent.clearInterval(fireworkWorker);
                    Equivalent.clearInterval(furtherNotifier);
                }));
                */
            };

            tiles.setCurrentTilemap(squareTilemap);
            playerSprite.setPosition(1 * tileW, 7.5 * tileH);
            introSprite.setPosition(5 * tileW, 7.5 * tileH);
            introSpeaker.dialog = dialog.entry;
            introSpeaker.onDialogFinish = () => {
                introSpeaker.dialog = emptySpeaker;
                readyFurther();
            };
            tiles.setWallAt(tiles.getTileLocation(9, 7), true); // Leave allowed only after the dialog
            controller.moveSprite(playerSprite, 30, 30);
            showIntroduction(1 << 1, "靠近中间的人物了解该场景。", "");
        }

            break;
        case "scene1970main": {
            // Painting info
            // Note: scene requirement: 10 tiles at the front to assembly; exiting from particular gate
            // These are TEMPORARY values!
            // These must be adjusted in accordance with the actual circumstances!
            const paintings = {
                introWriting: {
                    x: 4 * tileW,
                    y: 6 * tileH
                },
                introBook: {
                    x: 5 * tileW,
                    y: 6 * tileH
                },
                gateRange: new Rectangle(7.5 * tileW, 4.5 * tileH, 9 * tileW, 5.5 * tileH),
                gateIndication: {   // Must be adjusted
                    x: 9 * tileW,
                    y: 5 * tileH
                },
                wallRange: {
                    xStart: 0,
                    yStart: 0,
                    xEnd: 8,
                    yEnd: 4
                }
            };

            // Consider rearrange dialog variables like this
            const dialogs = {
                writing: new Dialoger.DialogText(
                    ["在这个年代，", "我们自己在学校里编写剧本，", "然后向村民们演出。"],
                    [1300, 2200, 2100],
                    [1900, 2900, 2600],
                    []
                    )
            };

            tiles.setTilemap(Customized.school.tilemap);
            for (let i = paintings.wallRange.xStart; i < paintings.wallRange.xEnd; i++) {
                for (let j = paintings.wallRange.yStart; j < paintings.wallRange.yEnd; j++) {
                    tiles.setWallAt(tiles.getTileLocation(i, j), true);
                }
            }

            // Maybe not needed, but who knows
            deferredCleans.push(new EventLoader(() => {
                for (let i = paintings.wallRange.xStart; i < paintings.wallRange.xEnd; i++) {
                    for (let j = paintings.wallRange.yStart; j < paintings.wallRange.yEnd; j++) {
                        tiles.setWallAt(tiles.getTileLocation(i, j), false);
                    }
                }
            }));

            // Debug.replaceWalls();   // testing!!!

            introSprite.setPosition(paintings.introWriting.x, paintings.introWriting.y);
            introSpeaker.dialog = dialogs.writing;

            introSpeaker.onDialogFinish = () => {
				const indicator = new Indication(() => false, -90, paintings.gateIndication.x, paintings.gateIndication.y);
				showIntroduction(1 << 3, "在靠近门的位置按 [A] 出门。", "");
                introSpeaker.dialog = emptySpeaker;
				buttonEvents.buttonA.push(new EventLoader(
					() => {
						if (paintings.gateRange.within(playerSprite.x, playerSprite.y)) {
							indicator.destroy();
							transferToPage("scene1970enroute", ()=>{}, 1000);
						}
					}
				));
            };

            // TODO: Consider loading outside scenes by rendering some characters in the window area
            // This is to be done in the future, not now

            const bookIndication = sprites.create(Customized.book.result);
            bookIndication.setPosition(paintings.introBook.x, paintings.introBook.y);

            deferredCleans.push(new EventLoader(() => {
                sprites.destroy(bookIndication);
            }));
        }
        break;
      case "scene1970enroute": {
            // tiles.setTilemap(Customized.villageWithSchool.tilemap);
            tiles.setTilemap(assets.tilemap`villageDepart`);
	        const paintings = {
	          fleetY: 5.5 * tileH,
	          fleetHaltX: 7 * tileW,        // TODO: This fleet position might be inappropriate
				fleetCount: 6,
	          introducerExit: {
				  x: 4 * tileW,
				  y: 6.5 * tileH
                }
	        };
	        const status = {
		        carReady: false
			};

            // BUG: The sprite is moving / shaking in a very strange way
			const dialog = {
				getOnCar: new Dialoger.DialogText(
					["车来了，快上车吧。", "我们去临近的村庄表演。"],
					[1200, 1800],
					[1600, 2100],
					[]
				)
			};

            // Debug.replaceWalls();

	        const fleet = new FleetManager.Fleet(() => {
	          const result = sprites.create(sprites.vehicle.carBlueRight);
	          result.setPosition(0, paintings.fleetY);
	          result.setVelocity(12, 0);
	          return result;
	        }, sprites.vehicle.carBlueRight.width, paintings.fleetCount, screen.width - tileW);
	        fleet.spawn();
	        const onCarReady = () => {
				status.carReady = true;
				introSprite.setPosition(paintings.introducerExit.x, paintings.introducerExit.y);
				
                introFollower.follow();
				introSpeaker.dialog = dialog.getOnCar;
				introSpeaker.onDialogFinish = () => {
					showIntroduction(1 << 4, "靠近车辆按 A 上车。", "");
				}

				// TODO: To have better experience, we can let introSprite stay somewhere
				// if she is already outside.
				globalStatus.introLoc = IntroLocation.Outside;

				const indication = new Indication(() => false, 0, paintings.fleetHaltX, paintings.fleetY + 0.75 * tileH);
				buttonEvents.buttonA.push(new EventLoader(() => {
					const reaching: (sprite: Sprite) => boolean = (sprite: Sprite) => {
						return sprite.x <= paintings.fleetHaltX
							&& Math.abs(sprite.y - paintings.fleetY) <= 1.25 * tileH
					};
					if (reaching(playerSprite) && reaching(introSprite)) {
						playerSprite.setFlag(SpriteFlag.Invisible, true);
						playerMover.configButtons(false);
						// Stay in current display and let car move to guarantee involvement
						Equivalent.setTimeout(() => {
							introSprite.setFlag(SpriteFlag.Invisible, true);
							// ... TODO ...
                            // The problem is that here already HAS transformation.
							fleet.cars.forEach(car => {
								car.setVelocity(16, 0);
							});
							fleet.onArrival = () => {
								transferToPage("scene1970outside", () => { });
							};
						}, 1000);
					}
				}))
	        };
            let halter: number = -1;
	        halter = Equivalent.setInterval(() => {
	          if (fleet.cars.length > 0 && fleet.cars[0].x >= paintings.fleetHaltX) {
	            // Debug.showDebugText(`<Halter = ${halter}>`);
                Equivalent.clearInterval(halter);
	            fleet.cars.forEach(car => {
                    car.setVelocity(0, 0);
                });
                if (Debug.isFleetDebug2) {
                    [fleet.cars[0], fleet.cars[fleet.cars.length - 1]].forEach(car => {
                        car.sayText(`${Math.floor(car.x)}/${Math.round(paintings.fleetHaltX)}`);
                    });
                }
	            onCarReady();
	          }
	        }, 100);
            // Debug.showDebugText(`Halter id: ${halter}`);

      }
        break;
		case "scene1970outside": {

            const paintings = {
                performerArea: new Rectangle(4 * tileW, 3.75 * tileH, 5 * tileW, 4.25 * tileH),
                furtherArea: new Rectangle(10, 2, 10, 7),
                audienceArea: new Rectangle(0, 3.5 * tileH, tileW, 4.25 * tileH),
                performerMargin: 3,
                portalArea: {
					x: 18 * tileW,
					y: 5 * tileH
                },
                playerInitLoc: {
                    x: 3 * tileW,
                    y: 7.5 * tileH
                },
                introInitLoc: {
                    x: 5 * tileW,
                    y: 7.5 * tileH
                },
                deskPlacement: {
                    xBegin: 14 * tileW,
                    xEnd: 16 * tileW,
                    y: 5 * tileH
                },
                mooncakePlacement: {
                    xBegin: 15 * tileW,
                    xEnd: 16 * tileW,
                    y: 4 * tileH
                },
                mooncakeShareArea: {
                    // People cannot stand in inner area
                    outer: new Rectangle(13.5 * tileW, 3.5 * tileH, 17 * tileW, 6 * tileH),
                    inner: new Rectangle(14 * tileW, 4 * tileH, 16 * tileW, 5 * tileH)
                },
                introduceTriggerLoc: 13.5 * tileW,
                adjustThreshold: 1000,
                numberOfPerformer: 2,
                numberOfFixedAudience: 4,
                numberOfWalkers: 6,
                walkerStart: {
                    x: 0.5 * tileW,
                    y: 7.5 * tileH
                }
			};

            const dialogs = {
                performance: new Dialoger.DialogText(
                    ["剧本大多数时候'结合时事'，", "比如到了过冬的季节，", "就会讲述过冬的故事。"],
                    [2200, 1800, 1800, 1800],
                    [3000, 2400, 2400, 2400],
                    []
                ),
                atmosphere: new Dialoger.DialogText(
                    ["当时一般只有在过节时，", "大家才能吃上月饼等更好吃的东西。", "所以，", "大家在过节时都觉得比平常快乐很多。"],
                    [2200, 2400, 1100, 2600],
                    [3000, 2600, 2000, 3200],
                    []
                )
            };

            tiles.setTilemap(assets.tilemap`villageStage`);
            // Set position of player and performer to avoid performer's stucking in stage

            playerSprite.setPosition(paintings.playerInitLoc.x, paintings.playerInitLoc.y);
            introSprite.setPosition(paintings.introInitLoc.x, paintings.introInitLoc.y);

            // Debug.assert(!paintings.performerArea.within(playerSprite.x, playerSprite.y), `Player Sprite stuck at ${playerSprite.x},${playerSprite.y}`);
            // Debug.assert(!paintings.performerArea.within(introSprite.x, introSprite.y), `Intro Sprite stuck at ${introSprite.x},${introSprite.y}`);

            // Generate random performer
            const numberOfPerformer = paintings.numberOfPerformer, numberOfFixedAudience = paintings.numberOfFixedAudience;
            const performers: Sprite[] = [];
            const performerAdjustTime: number[] = [];
            const audiences: Sprite[] = [];
            const walkers: Sprite[] = [];
            
            /**
             * The change is: Walk <=> StayInPerform (with some probability) BEFORE reaching furtherArea 
             * (NOTE: cannot directly use within because paintings.furtherArea is about tile ID)
             * 
             * TemporaryStay is a state if the person has walked onto furtherArea and readyFurther is not available.
             * 
             * After passing furtherArea, can only be in state WalkOnly before reaching destination, then StayInDest
             */
            enum WalkerIntentionState {
                Walk, WalkOnly, StayInPerform, TemporaryStay, StayInDest
            };

            type WalkerIntention = {
                destination: {
                    x: number;
                    y: number;
                };
                state: WalkerIntentionState;
                lastJudgment: number;
                taskAssigned: boolean;
            };

            const walkerIntentions: WalkerIntention[] = [];

            let walkerLimit = Math.floor(paintings.numberOfWalkers / 2);

            const seekLocation = (sprite: Sprite, area: Rectangle, sequence: Sprite[]) => {
                let initLocation: { x: number; y: number; } = { x: 0, y: 0 };
                do {
                    if (Debug.isDebugLocSel) {
                        Debug.showDebugText(`Seeking location in area ${area.x1},${area.y1},${area.x2},${area.y2}`);
                    }
                    initLocation = area.pickRandom(2);
                } while (sequence.some(s => {
                    return distance(s.x, s.y, initLocation.x, initLocation.y) < 5;
                }));
                return initLocation;
            };

            for (let i = 0; i < numberOfPerformer; i++) {
                const performer = CombinedMotions.builtins.villager3(SpriteKind.ParadeWalker, -1);
                const initLocation = seekLocation(performer.sprite, paintings.performerArea, performers);
                performer.sprite.vx = randint(-6, 6);
                performer.sprite.setPosition(initLocation.x, initLocation.y);
                performer.sprite.setFlag(SpriteFlag.BounceOnWall, true);   // Because stage is set as wall
                performers.push(performer.sprite);
                performerAdjustTime.push(game.runtime());
            }
            // Audience stay there and don't move
            for (let i = 0; i < numberOfFixedAudience; i++) {
                const audience = sprites.create(Customized.coldVillager.result, SpriteKind.ParadeWalker);
                const initLocation = seekLocation(audience, paintings.audienceArea, audiences);
                audience.setPosition(initLocation.x, initLocation.y);
                audiences.push(audience);
            }
            // To show that they are performing sth,
            // let them move in a small area (but CAN'T PASS THROUGH ANOTHER)
            Equivalent.setInterval(() => {
                for (let i = 0; i < performers.length; i++) {
                    for (let j = i + 1; j < performers.length; j++) {
                        const currentTime = game.runtime();
                        if (currentTime > performerAdjustTime[i] + paintings.adjustThreshold && currentTime > performerAdjustTime[j] + paintings.adjustThreshold) {
                            if (performers[i].overlapsWith(performers[j])) {
                                performers[i].vx = -performers[i].vx;
                                performers[j].vx = -performers[j].vx;
                                performerAdjustTime[i] = currentTime;
                                performerAdjustTime[j] = currentTime;
                            }
                        }
                    }
                    
                    // Also bounce around to avoid leaving the stage area
                    // But this has been set before by BounceOnWall flag
                    // if (!paintings.performerArea.within(performers[i].x, performers[i].y)) {
                        // performers[i].vx = -performers[i].vx;
                    // }
                }
            }, 1);

            // Render desks and mooncakes
            
            const picnicMaterials: Sprite[] = [];
            for (let i = paintings.deskPlacement.xBegin; i < paintings.deskPlacement.xEnd; i += tileW) {
                const desk = sprites.create(Customized.desk.result, SpriteKind.Furniture);
                desk.setPosition(i, paintings.deskPlacement.y);
                picnicMaterials.push(desk);
            }
            for (let i = paintings.mooncakePlacement.xBegin; i < paintings.mooncakePlacement.xEnd; i += tileW) {
                const mooncake = sprites.create(Customized.mooncake.result, SpriteKind.Furniture);
                mooncake.setPosition(i, paintings.mooncakePlacement.y);
                picnicMaterials.push(mooncake);
            }
            deferredCleans.push(new EventLoader(() => {
                picnicMaterials.forEach(p => {
                    sprites.destroy(p);
                });
            }));

            introSpeaker.dialog = dialogs.performance;

			let furtherDone = false;

			const readyExit = () => {
				const gateSprite = new Portal(paintings.portalArea.x, paintings.portalArea.y);

				buttonEvents.buttonA.push(gateSprite.load(() => {
					// Exit scene through...
					if (gateSprite.sprite.overlapsWith(playerSprite)) {
						settings.writeNumber("unlocked2", 1);
						transferToPage("timeline", () => {}, 1000);
					}
				}));
			};

            const readyIntroduction = () => {
                introSpeaker.dialog = dialogs.atmosphere;
                introSpeaker.onDialogFinish = () => {
                    introSpeaker.dialog = emptySpeaker;
                    introSpeaker.onDialogFinish = () => { };
                    readyExit();
                };
            };

			const readyFurther = () => {
                if (furtherDone) return;
                furtherDone = true;

                // TODO: Use similar indication toward another situation
                // I consider either campfire or firework. To be done
                paintings.furtherArea.forEach((x, y) => {
                    tiles.setWallAt(tiles.getTileLocation(x, y), false);
                });
                let introduceWaiting: number = -1;
                introduceWaiting = Equivalent.setInterval(() => {
                    if (playerSprite.x >= paintings.introduceTriggerLoc) {
                        Equivalent.clearInterval(introduceWaiting);
                        readyIntroduction();
                    }
                }, 1);
                walkerLimit = paintings.numberOfWalkers;
            };

            introSpeaker.onDialogFinish = () => {
                introSpeaker.dialog = emptySpeaker;
                introSpeaker.onDialogFinish = () => { };
                readyFurther();
            }

            // Walker logic: walkers either stay and watch performance in area <= 8 * tileW
            // or walk through (when readyFurther() is called) toward mooncakes

            let walkerGeneration: number = -1;
            walkerGeneration = Equivalent.setInterval(() => {
                if (walkers.length >= paintings.numberOfWalkers) {
                    Equivalent.clearInterval(walkerGeneration);
                    return;
                }
                if (walkers.length < walkerLimit) {
                    const walker = CombinedMotions.builtins.villager2(SpriteKind.ParadeWalker, -1);
                    walker.sprite.setPosition(paintings.walkerStart.x, paintings.walkerStart.y);
                    walkers.push(walker.sprite);
                    
                    // Choose destination (around the desk with mooncakes) for walkers, with similar conflict-avoidance logic:
                    let destLoc = {x: 0, y: 0};
                    do {
                        do {
                            destLoc = paintings.mooncakeShareArea.outer.pickRandom(2);
                            if (Debug.isDebugLocSel) {
                                Debug.showDebugText("Seeking location for walker...");
                            }
                        } while (paintings.mooncakeShareArea.inner.within(destLoc.x, destLoc.y));
                    } while (walkerIntentions.some(w => distance(w.destination.x, w.destination.y, destLoc.x, destLoc.y) < 10));

                    walkerIntentions.push({
                        destination: destLoc,
                        state: WalkerIntentionState.Walk,
                        lastJudgment: game.runtime(),
                        taskAssigned: false
                    });
                    // How walkers wander is managed in another event loop
                }
            }, 3000);

            // Walker's behavior control
            const movementTasks: SpriteActions.MovementTask[] = [];

            Equivalent.setInterval(() => {
                let arrivalCount = 0;
                for (let i = 0; i < walkers.length; i++) {
                    const walker = walkers[i];
                    const intention = walkerIntentions[i];
                    // First update the state of the walker
                    if (distance(walker.x, walker.y, intention.destination.x, intention.destination.y) < 3) {
                        intention.state = WalkerIntentionState.StayInDest;
                    } else {
                        if (walker.x < (paintings.furtherArea.x1 - 0.5) * tileW) {
                            // Randomly switch between Walk and StayInPerform
                            
                            if (game.runtime() > intention.lastJudgment + 1500) {
                                if (randint(0, 100) < 10) {
                                    if (intention.state === WalkerIntentionState.Walk) {
                                        intention.state = WalkerIntentionState.StayInPerform;
                                    } else if (intention.state === WalkerIntentionState.StayInPerform) {
                                        intention.state = WalkerIntentionState.Walk;
                                    }
                                }
                                intention.lastJudgment = game.runtime();
                            }
                        } else {
                            if (furtherDone) {
                                if (intention.state !== WalkerIntentionState.StayInPerform) {
                                    intention.state = WalkerIntentionState.WalkOnly;
                                } else {
                                    if (game.runtime() > intention.lastJudgment + 1500) {
                                        if (randint(0, 100) < 20) {
                                            intention.state = WalkerIntentionState.WalkOnly;
                                        }
                                        intention.lastJudgment = game.runtime();
                                    }
                                }
                            } else if (intention.state === WalkerIntentionState.Walk) {
                                intention.state = WalkerIntentionState.TemporaryStay;
                            }
                        }
                    }
                    // Then decide how the walker move accordingly
                    switch (intention.state) {
                        case WalkerIntentionState.Walk:
                            walker.vx = 12;
                            break;
                        case WalkerIntentionState.StayInDest:
                            arrivalCount++;
                            walker.vx = 0;
                            walker.vy = 0;
                            break;
                        case WalkerIntentionState.StayInPerform:
                        case WalkerIntentionState.TemporaryStay:
                            walker.vx = 0;
                            walker.vy = 0;
                            break;
                        case WalkerIntentionState.WalkOnly:
                            if (!intention.taskAssigned) {
                                intention.taskAssigned = true;
                                // if (Debug.isDebugMovement) {
                                    // walker.sayText(`Moving to ${intention.destination.x},${intention.destination.y}`);
                                // }

                                // TO FIX: THIS SOMEHOW DOESN'T WORK. I GUESS IT'S GC - TO BE CONSIDERED.
                                const movement = new SpriteActions.MovementTask(intention.destination.x, intention.destination.y, 5, 20, walker);
                                movementTasks.push(movement);
                            }
                            break;
                    }
                    if (Debug.isDebugMovement) {
                        walker.sayText(`${intention.state}|${intention.taskAssigned}`);
                    }
                }
                if (arrivalCount >= paintings.numberOfWalkers) {
                    readyExit();
                }
            }, 1);

            // Code for performers' movement is likely above,
            // or one version has something else here.
        }
            break;
      case "scene1970": {
            if (settings.readNumber("scene1970int") === 0) {
                showPages("scene1970int");
            } else {
                showPages("scene1970main");
            }
        }
            break;
        case "scene1970int": {
            normalPlayerConfig(false);

            const dialogs = {
                narration: new Dialoger.DialogText(
                    ["在这个时代，", "知识青年响应国家号召，", "前往边远地区支援建设。", "我的外婆在这个时期前往了东北。"],
                    [1400, 2000, 2000, 2400],
                    [2000, 2800, 4000, 4000],
                    [])
        };
          // Must be stayed somewhere
            const paintings = {
              fleetY: 6 * tileH,
              fleetCount: 6,
              speakerLocation: {
                  x: screen.width / 2,
                  y: 2.5 * tileH
              }
            };
            const fleet = new FleetManager.Fleet(() => {
              const result = sprites.create(sprites.vehicle.carBlueRight);
              result.setPosition(0, paintings.fleetY);
              result.setVelocity(12, 0);
              return result;
            }, sprites.vehicle.carBlueRight.width, paintings.fleetCount, screen.width);
            fleet.spawn();
            const intSceneEnde = () => {
                fleet.destroy();
                settings.writeNumber("scene1970int", 1);
                transferToPage("scene1970", () => {}, 1000);
            };

            const pureSpeaker = sprites.create(img`.`, SpriteKind.TextDisplayer);
            pureSpeaker.setPosition(paintings.speakerLocation.x, paintings.speakerLocation.y);

            tiles.setCurrentTilemap(Customized.villagePath.tilemap);

            const pureDialog = new Dialoger.DialogSpriteBase(pureSpeaker, dialogs.narration);
            pureDialog.isActive = true;
            pureDialog.onDialogFinish = () => {
                intSceneEnde();
            };
        }
			break;
        case "scene1990": {
            // For this scene instead consider forcing spot
            //
            // IMPORTANT SETTING: With REDUCED PARTICIPATION
            // we suggest a reduction of connection in today's festivals.
            //
            // TODO: **HERE SHOULD BE METAL DOORS!**
            // TODO: The daughter is IN THE WALL, which is unreasonable.

            const paintings = {
                wallArea: new Rectangle(0, 5 * tileH, 9 * tileW, 5 * tileH),
                pupilDistArea: new Rectangle(0.5 * tileW, 6 * tileH, 6.5 * tileW, 7.5 * tileH),
                initialSpot: {
                	x: 3.5 * tileW,
                	y: 6.5 * tileH
                },
                pickupStart: {
                    x: 0.5 * tileW,
                    y: 8 * tileH
                },
                pupilCount: 6,
                goingHomeTarget: {
                    // To be adjusted in accordance with the actual scene configuration
                    x: 26.5 * tileW,
                    y: 10 * tileH
                },
                daughterSpeed: 16
            };

            const dialogs = {
                cheers: "放假啦！"
            };
            /*
            const schoolMap = Customized.primarySchool.result;
            schoolMap.wallAreas.push(paintings.wallArea);
            tiles.setTilemap(schoolMap.outputTilemap());
            */
            
            tiles.setTilemap(assets.tilemap`schoolScene`);

            const pupilList: Sprite[] = [];
            for (let i = 0; i < paintings.pupilCount; i++) {
                const pupil = sprites.create(Customized.pupil2.steady, SpriteKind.ParadeWalker);
                const pupilLoc = paintings.pupilDistArea.pickRandom(1);
                pupil.setPosition(pupilLoc.x, pupilLoc.y);
                pupilList.push(pupil);
            }

            deferredCleans.push(new EventLoader(() => {
                pupilList.forEach(spr => {
                    sprites.destroy(spr);
                })
            }));

            // Add the special pupil
            // TODO: Require frames for daughter's move
            const daughterMover = Customized.pupil1.movingConstructor(SpriteKind.Introducer, -1);
            const daughter = daughterMover.sprite;
            const daughterLoc = paintings.pupilDistArea.pickRandom(1);
            daughter.setPosition(daughterLoc.x, daughterLoc.y);
            daughter.sayText(dialogs.cheers, 1500);

            // Speaker picking up
            introSprite.setPosition(paintings.initialSpot.x, paintings.initialSpot.y);
            introSprite.setFlag(SpriteFlag.Invisible, true);

            const goingHome = () => {
                // TODO: DEBUG: ALREADY CALLED THIS, BUT NO ACTION
                
                // Since the default follow always has the bug of blocked by walls...
                const daughterMove = new SpriteActions.WallAvoidingMovementTask(paintings.goingHomeTarget.x, paintings.goingHomeTarget.y, 5, paintings.daughterSpeed, daughter);
                const introMove = new SpriteActions.WallAvoidingMovementTask(paintings.goingHomeTarget.x, paintings.goingHomeTarget.y, 5, paintings.daughterSpeed - 2, introSprite);
                // let catchPenaltyAt: number;
                introFollower.unfollow();   // Cease following and let mover hand over

                Equivalent.setInterval(() => {
                    if (distance(daughter.x, daughter.y, introSprite.x, introSprite.y) > 30) {
                        introFollower.speed = paintings.daughterSpeed + 2;
                        daughterMove.suppressed = true;
                        daughter.setVelocity(0, 0);
                    } else {
                        introFollower.speed = paintings.daughterSpeed - 2;
                        daughterMove.suppressed = false;
                    }
                    // introFollower.follow();
                }, 1);
                daughterMove.onArrival = () => {
                    daughterMove.onArrival = () => { };
                    // Move finished, now enter home
                    if (Debug.isDebugPickup) {
                        Debug.showDebugText("Transmitting to house!");
                    }
                    transferToPage("scene1990home", () => { }, 1000);
                }
            };

            Equivalent.setTimeout(() => {
                introSprite.setFlag(SpriteFlag.Invisible, false);
                introSprite.setPosition(paintings.pickupStart.x, paintings.pickupStart.y);
                introFollower.currentFollowing = daughter;
                introFollower.follow();
                introFollower.onStateChange = (newState, oldState) => {
                    // if (Debug.isDebugPickup) {
                        // Debug.showDebugText(`State: ${oldState} -> ${newState}`)
                    // }
                    if (newState === CombinedMotions.FollowingState.unfollowing) {
                        introFollower.onStateChange = (_v1, _v2) => { };
                        // if (Debug.isDebugPickup) {
                            // Debug.showDebugText("Picked up!");
                        // }
                        goingHome();
                    }
                };
            }, 1500);
            /*
            if (Debug.isDebugPickup) {
                Equivalent.setInterval(() => {
                    introSprite.sayText(Math.floor(distance(introSprite.x, introSprite.y, daughter.x, daughter.y)));
                }, 1);
            }
            */
		}
			break;
        case "scene1990home": {
            if (Debug.isDebugPickup) {
                Debug.showDebugText("<Prepare to render house!>");
            }
	  		const rendered = renderModernHouse();

	  		const paintings = {
	  			house: rendered.paintings,
	  			speakerLoc: {
	  				x: 3.5 * tileW,
	  				y: 4.5 * tileH
	  			},
	  			daughterLoc: {
	  				x: 4.5 * tileW,
	  				y: 6 * tileH
	  			}
	  		};

	  		// TODO: For 1990 scene, let the daughter watch TV, while introducer will speak
	  		// about the holiday.

			const dialogs = {
				main: new Dialoger.DialogText(
					["随着时代发展，我们更多地选择在家里看电视。", "生活也更方便和舒适，", "不用盼着节日才能吃好吃的。"],
					[2300, 1900, 2400],
					[3000, 2500, 4200],
					[]
				)	
            };
            
			introSpeaker.dialog = dialogs.main;
            introSprite.setPosition(paintings.speakerLoc.x, paintings.speakerLoc.y);
            playerSprite.setPosition(introSprite.x, introSprite.y); // Player is hidden right away
			introSpeaker.onDialogFinish = () => {
				introSpeaker.onDialogFinish = () => {};
                settings.writeNumber("unlocked3", 1);
                if (!Debug.isStayingAtHome) {
                    transferToPage("timeline", () => {}, 1500);
                }
			};

			const daughter = sprites.create(Customized.pupil1.steady, SpriteKind.Introducer);
			daughter.setPosition(paintings.daughterLoc.x, paintings.daughterLoc.y);
	  		
	  }
	  		break;
        case "scene2010": {
            const roles = {
                Introducer: 0,
                Player: 1
            };
            const paintings = {
            	portal: {
            		x: 6 * tileW,
            		y: 4.5 * tileH,
            		exitInt: 3000
                },
                introPlace: {
                    x: 5 * tileW,
                    y: 5.5 * tileH
                },
                playerPlace: {
                    x: 3.5 * tileW,
                    y: 5.5 * tileH
                },
                textDisplay: {
                    x: 1.5 * tileW,
                    y: 7.5 * tileH
                }
            };
            const dialogs = {
                inviting: Dialoger.splitMultipart([
                    {
                        role: roles.Introducer,
                        text: "你是从未来穿越过来的吧。",
                        interval: 1500,
                        intervalTotal: 2600,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Player,
                        text: "...",
                        interval: 1200,
                        intervalTotal: 2200,
                        color: ColorPalette.Blue
                    },
                    {
                        role: roles.Introducer,
                        text: "现在，我们有了手机等更多高级东西，",
                        interval: 2100,
                        intervalTotal: 2900,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Introducer,
                        text: "生活也变得越来越舒服，",
                        interval: 1900,
                        intervalTotal: 2600,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Introducer,
                        text: "但是人们聚在一起过节的时间...",
                        interval: 2200,
                        intervalTotal: 3000,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Introducer,
                        text: "似乎还在变少。",
                        interval: 1200,
                        intervalTotal: 2100,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Player,
                        text: "在我那个时代...",
                        interval: 1400,
                        intervalTotal: 2100,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Player,
                        text: "似乎仍然是这样的。",
                        interval: 1800,
                        intervalTotal: 2400,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Introducer,
                        text: "但你可以做出自己的选择。",
                        interval: 2400,
                        intervalTotal: 3900,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Introducer,
                        text: "屋子里有几份东西，你可以挑一些带着。",
                        interval: 2600,
                        intervalTotal: 3300,
                        color: ColorPalette.Blue	/* Change color to suggest interaction */
                    },
                    {
                        role: roles.Player,
                        text: "穿越时...只能带上记忆。",
                        interval: 1000,
                        intervalTotal: 1800,
                        color: ColorPalette.Black
                    },
                    {
                        role: roles.Player,
                        text: "不过这应该够了。",
                        interval: 1500,
                        intervalTotal: 2000,
                        color: ColorPalette.Black
                    }
                ])
            };

            const modernHouse = renderModernHouse();

            // Before the conversation is ended, player cannot move freely and has to
            // stay near the entrance.

            /* TODO: Sound effect of knocking door */

			const finishTeleport = () => {
                transferToPage("terminate", () => { }, 1500);
			};

            const backpackDisplay = () => {
                // Instead of use static content, we use introductions now
                showIntroduction(1 << 7, "在背包中移动手柄可以选择物品。", "背包教程");
                showIntroduction(1 << 8, "选定物品后，按 [A] 查看具体信息，然后可以按 [A] 返回或按 [B] 丢弃。", "背包教程");
                showIntroduction(1 << 9, "在背包界面按 [B] 退出。", "背包教程");
				inventory.showInventory();
            };

            const readyPicking = () => {
                showIntroduction(1 << 5, "靠近可记忆的物品，按 [A] 收集。", "");
                showIntroduction(1 << 6, "按 [B] 打开回忆背包，查看已收集的物品。", "");
				const portal = new Portal(paintings.portal.x, paintings.portal.y);
                let lastClick: number = -1;
                let lastInventoryQuit: number = -1;

                introSpeaker.dialog = emptySpeaker;
                playerMover.configButtons(true);

                inventory.onQuit = () => {
                    lastInventoryQuit = game.runtime();
                };
                buttonEvents.buttonB.push(new EventLoader(() => {
					if (game.runtime() >= lastClick + (paintings.portal.exitInt / 2) &&
						game.runtime() <= lastClick + paintings.portal.exitInt) {
						finishTeleport();
                    } else if ((!portal.sprite.overlapsWith(playerSprite))
                        && game.runtime() >= lastInventoryQuit + 1500) {
						backpackDisplay();
					}
				}));
				buttonEvents.buttonA.push(portal.load(() => {
					lastClick = game.runtime();
					portal.sprite.sayText("启动传送后，无法再改变物品。", 1500, undefined, ColorPalette.Red);
					Equivalent.setTimeout(() => {
						portal.sprite.sayText("按 [B] 启动传送。", 1500, undefined, ColorPalette.Blue);
					}, 1500);
				}));
                buttonEvents.buttonA.push(new EventLoader(() => {
                    // Collecting items:
                    dunyarzad.forEach(item => {
                        if (item.sprite && item.sprite.overlapsWith(playerSprite)) {
                            displayText(`获得了 ${item.name}。`, 0, 7.5 * tileH, ColorPalette.Blue, true);
                            item.pick();
                       } 
                    });
                }));
        
                dunyarzad.forEach(item => {
                    item.loadAsScene(SpriteKind.Pickable);
                });
                deferredCleans.push(new EventLoader(() => {
                    dunyarzad.forEach(item => {
                        item.unloadAsScene();
                    })
                }));
            };

            introSprite.setPosition(paintings.introPlace.x, paintings.introPlace.y);
            introSprite.sayText("请进。");
            Equivalent.setTimeout(() => {
                introSpeaker.dialog = dialogs.inviting[roles.Introducer];
                playerSprite.setFlag(SpriteFlag.Invisible, false);
                playerSprite.setPosition(paintings.playerPlace.x, paintings.playerPlace.y);

                // Must clear up paraders, or the paraders will conceal the dialog
                modernHouse.paraderDestroy();

                const playerSpeaking = new Dialoger.DialogSprite(playerSprite, [introSprite], dialogs.inviting[roles.Player], 3 * tileW, 10 * tileW);
                playerSpeaking.onDialogFinish = () => {
                    playerSpeaking.onDialogFinish = () => { };
                    readyPicking();
                }
            }, 1000);
	  		
        }
            break;
        case "terminate": {

            normalPlayerConfig(false);
            scene.setBackgroundColor(ColorPalette.Black);
            // Use the time tunnel background...
            tiles.setCurrentTilemap(Customized.timeTunnel.tilemap);

            const trad = inventory.items[0].picked + inventory.items[1].picked;
            const modern = inventory.items[2].picked + inventory.items[3].picked;

            const paintings = {
                speakerLoc: {
                    x: 5 * tileW,
                    y: 5.5 * tileH
                }
            };

            const dialogs = {
                moreTrad: new Dialoger.ExtendedDialogText(
                    ["你似乎更偏向传统的过节方式。", "的确，聚在一起，一起享受节日的美好，", "是值得高兴的事情。", "但在这个时代，或许在独处中...", "也有良辰美景。"],
                    [2400, 2200, 1800, 3200, 2600],
                    [2400, 2200, 1800, 3200, 2600],
                    [],
                    [],
                    ColorPalette.White,
                    ColorPalette.Black
                ),
                moreModern: new Dialoger.ExtendedDialogText(
                    ["你似乎更偏向现代的过节方式。", "的确，电视、电脑和手机...", "给了我们许多自由的快乐。", "但在这个时代，或许寻找三五好友同行，", "也许也是美好的事情。"],
                    [2400, 2000, 2200, 3200, 2600],
                    [2400, 2000, 2200, 3200, 2600],
                    [],
                    [],
                    ColorPalette.White,
                    ColorPalette.Black
                )
            };

            const speakerSprite = sprites.create(img`.`, SpriteKind.Indicator);
            speakerSprite.setPosition(paintings.speakerLoc.x, paintings.speakerLoc.y);
            let dialog: Dialoger.DialogText | undefined;

            if (trad > modern) {
                dialog = dialogs.moreTrad;
            } else {
                dialog = dialogs.moreModern;
            }

            // Debug.showDebugText(`Dialog ready, trad = ${trad}, modern = ${modern}`);

            const speaker = new Dialoger.DialogSpriteBase(speakerSprite, dialog);
            speaker.isActive = true;
            speaker.onDialogFinish = () => {
                speaker.onDialogFinish = () => { };
                // Terminate the game
                game.over(undefined, Firework.backgroundEffect);
            }

        }
            break;
        default:
            crash();
    }
}

function init() {
    const forcedOverride = Debug.forcedOverride;
    const setDefaultFor = (key: string) => {
        if (forcedOverride || !settings.exists(key)) {
            settings.writeNumber(key, 0);
        }
    };

    //game.debug = true;

    settings.writeNumber("unlocked0", 1);
    if (Debug.isDebug) {
        settings.writeNumber("unlocked1", 1);
        settings.writeNumber("unlocked2", 1);
        settings.writeNumber("unlocked3", 1);
    }
    if (!settings.exists("currentSel")) {
        settings.writeNumber("currentSel", 0);
    }
    ["introFlags", "scene1970int"].forEach(i => {
        setDefaultFor(i);
    });

    // This should be part of the very initialization:
    scene.cameraFollowSprite(playerSprite);

    if (Debug.forcedJump !== "") {
        showPages(Debug.forcedJump);
    } else {
        showPages("init");
    }

    
}

init();
