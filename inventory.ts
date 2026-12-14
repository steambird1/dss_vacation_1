namespace Debug {
	export const isShowingBackpackButtons: boolean = false;
	export const isExplainingInventory: boolean = false;
}

namespace Backpack {

	let buttons: ButtonManager.Manager | undefined = undefined;

	// A backpack object should be constructed as a global constant
	// and be used, instead of being created dynamically.
	export class BackpackObject {
		image: Image;
		location: {
			x: number, y: number
		};
		ident: string;
		name: string;
		desc: string;
		capacity: number;
		sprite: Sprite | null;		// Must use union type since sprite might not be initialized
		private label: string;

		constructor(image: Image, location: {x: number, y: number}, ident: string, name: string, desc: string, capacity: number) {
			this.image = image;
			this.location = location;
			this.ident = ident;
			this.name = name;
			this.desc = desc;		
			this.capacity = capacity;
			this.label = `${this.ident}_remained`;
			this.sprite = null;	
			if (settings.readNumber(this.label) === undefined) {
				settings.writeNumber(this.label, this.capacity);
			}
		}

		// Return -1 for any invalid value. For picked use this.capcity - this.remain
		get remain(): number {
			const result = settings.readNumber(this.label);
			if (result === undefined || result < 0) return -1;
			else return result;
		}

		get picked(): number {
			return this.capacity - this.remain;
		}

		pick() {
			const curRemain = this.remain;
			if (curRemain > 0) {
				if (curRemain === 1) {
					this.sprite.setFlag(SpriteFlag.Invisible, true);
				}
				settings.writeNumber(this.label, curRemain - 1);
			}
		}

		release() {
			settings.writeNumber(this.label, this.capacity);
			if (this.sprite) {
				this.sprite.setFlag(SpriteFlag.Invisible, false);
			}
		}

		loadAsScene(kind: number): Sprite {
			this.sprite = sprites.create(this.image, kind);
			this.sprite.setPosition(this.location.x, this.location.y);
			return this.sprite;
		}

		unloadAsScene(destroySprite: boolean = true) {
			if (destroySprite) {
				sprites.destroy(this.sprite);
			}
			this.sprite = null;
		}
    }
    
    type ConfigType = {
        beginX: number, endX: number,
        beginY: number,
        splitX: number, splitY: number,
        indicateX: number, indicateY: number, indicateR: number,
        staticText: string, detailText: string,
		noStatic: boolean, noDynamic: boolean,
        stepX: number | undefined
    };

    type InfoCallback = (src: BackpackObject) => string;

	export class InventoryDisplayer {
	
		items: BackpackObject[];
        infoGen: InfoCallback;
        detailGen: InfoCallback;
        //staticText: string;
		protected config: ConfigType;
		protected currFocusItem: number;

		// Static shall be placed in front.
		dynamicInfoSprite: Sprite | null;
		staticInfoSprite: Sprite | null;
		onQuit: () => void;

		protected buttonACallback: () => void;
		protected buttonBCallback: () => void;

		constructor(items: BackpackObject[], infoGen: InfoCallback, detailGen: InfoCallback) {
			this.items = items;
            this.infoGen = infoGen;
            this.detailGen = detailGen;
			this.currFocusItem = 0;
			
			const defaultConfig: ConfigType = {
				beginX: 2,
				endX: 7,
				beginY: 1,
				splitX: 2,
				splitY: 2,
				indicateX: -1,
				indicateY: 0,
                indicateR: 90,
                /* Beware of the content width. */
                staticText: "按 [A] 查看，按 [B] 返回",
				detailText: "按 [A] 返回，按 [B] 丢弃",
				noStatic: true,
				noDynamic: false,
                stepX: undefined
			};
			this.config = defaultConfig;
			this.dynamicInfoSprite = null;
			this.staticInfoSprite = null;
			this.buttonACallback = () => {};
			this.buttonBCallback = () => {};
			this.onQuit = () => { };
			this.configure(defaultConfig);
		}

		configure(config: ConfigType) {
			this.config = config;
			this.config.stepX = Math.floor((config.endX - config.beginX + 1) / config.splitX);
		}

		showStaticText(text: string) {
			if (!this.config.noStatic && this.staticInfoSprite) {
				this.staticInfoSprite.sayText(text);
			}
		}

		showDynamicText(text: string) {
			if (!this.config.noDynamic && this.dynamicInfoSprite) {
				this.dynamicInfoSprite.sayText(text);
			}
		}

		showInventory(registerButtons: number = 2) {

			const config = this.config;
		
			game.pushScene();
			scene.setBackgroundColor(ColorPalette.Blonde);
			tiles.setCurrentTilemap(tilemap`emptyTilemap`);

			let currentX = config.beginX, currentY = config.beginY;
			
			for (let i = 0; i < this.items.length; i++) {
				const item = this.items[i];
				const tileLoc = tiles.getTileLocation(currentX, currentY);
				tiles.setTileAt(tileLoc, item.image);
				if (Debug.isExplainingInventory) {
					Debug.log(`Item ${i} at (${currentX}, ${currentY})`);
					Debug.log(tileLoc ? "ok" : "err");
					// const debugSprite = sprites.create(item.image, SpriteKind.Indicator);
					// debugSprite.setPosition(currentX * 16, currentY * 16);
					// debugSprite.startEffect(effects.warmRadial);
				}
				if (currentX + config.splitX > config.endX) {
					currentX = config.beginX;
					currentY += config.splitY;
				} else {
					currentX += config.splitX;
				}
			}
			// Initialize static components
            if (!this.dynamicInfoSprite) {
				this.dynamicInfoSprite = sprites.create(img`.`, SpriteKind.Indicator);
            }
            if (!this.staticInfoSprite) {
				this.staticInfoSprite = sprites.create(img`.`, SpriteKind.Indicator);
			}
			if (this.config.noStatic) {
				this.staticInfoSprite.setFlag(SpriteFlag.Invisible, true);
			}
			if (this.config.noDynamic) {
				this.dynamicInfoSprite.setFlag(SpriteFlag.Invisible, true);
			}

			this.dynamicInfoSprite.setPosition(screen.width * 0.5, screen.height * 0.75);
			this.staticInfoSprite.setPosition(screen.width * 0.5, screen.height * 0.5);

			const resetDisplay = () => {
				this.showStaticText(this.config.staticText);
				this.showDynamicText("");
			};
            
            resetDisplay();
            this.changeFocus(this.currFocusItem, true);
            
            // Register buttons for moving
			if (Debug.isShowingBackpackButtons) {
				Debug.showDebugText(`Register buttons ${registerButtons}`);
			}
            if (registerButtons !== 0) {
                buttonEvents.pressHandler[ButtonManager.ButtonIds.up].push(new EventLoader(() => {
                    this.changeFocus(this.currFocusItem - this.config.stepX);
                }));
                buttonEvents.pressHandler[ButtonManager.ButtonIds.down].push(new EventLoader(() => {
                    this.changeFocus(this.currFocusItem + this.config.stepX);
                }));
                buttonEvents.pressHandler[ButtonManager.ButtonIds.left].push(new EventLoader(() => {
                    this.changeFocus(this.currFocusItem - 1);
                }));
                buttonEvents.pressHandler[ButtonManager.ButtonIds.right].push(new EventLoader(() => {
                    this.changeFocus(this.currFocusItem + 1);
                }));
            }
			if (registerButtons > 1) {
				if (!buttons) {
					Debug.panic("No button support while button is requested in inventory system");
				}
				buttons.buttonA.push(new EventLoader(() => {
					// Debug.showDebugText("Button A pressed");
            		this.buttonACallback();
            	}));
				buttons.buttonB.push(new EventLoader(() => {
					// Debug.showDebugText("Button B pressed");
            		this.buttonBCallback();
				}));
				
				let showDetail: () => void | undefined;

            	const resetButtons = () => {
            		this.buttonACallback = showDetail;
					this.buttonBCallback = () => {
						if (Debug.isShowingBackpackButtons) {
							Debug.showDebugText(`Quit inventory`);
						}
						this.quitInventory();
					};
            	};

				showDetail = () => {
					if (Debug.isShowingBackpackButtons) {
						Debug.showDebugText(`Show detail for item ${this.currFocusItem}`);
					}
            		this.showStaticText(this.config.detailText);
            		this.showDynamicText(this.detailGen(this.items[this.currFocusItem]));
            		this.buttonACallback = () => {
            			resetDisplay();
            			resetButtons();
            		};
            		this.buttonBCallback = () => {
            			this.items[this.currFocusItem].release();	
            		};
            	};

            	resetButtons();
            }
		}

		protected calculateLocation(itemId: number, asIndicator: boolean = false) {
			const config = this.config;
			const baseX = config.beginX + config.splitX * (itemId % config.stepX);
			const baseY = config.beginY + config.splitY * Math.floor(itemId / config.stepX);
			if (Debug.isExplainingInventory) {
				Debug.log(`Calculating location for item ${itemId}: (${baseX}, ${baseY})`);
			}
			return tiles.getTileLocation(baseX + (asIndicator ? config.indicateX : 0),
				baseY + (asIndicator ? config.indicateY : 0));
		}

        changeFocus(itemId: number, forcedRefresh: boolean = false) {
            if (!forcedRefresh && (itemId < 0 || itemId >= this.items.length)) {
                return;
			}
			if (Debug.isExplainingInventory) {
				Debug.showDebugText(`Change focus to item ${itemId}`);
			}
            if (this.currFocusItem !== itemId) {
            	const indicateImage = moveIndicator(this.config.indicateR);
   				tiles.setTileAt(this.calculateLocation(this.currFocusItem, true), emptyTile);
				tiles.setTileAt(this.calculateLocation(itemId, true), indicateImage);
            	this.currFocusItem = itemId;
            }

			// Show focus information
			if (this.dynamicInfoSprite) {
				this.showDynamicText(this.infoGen(this.items[itemId]));
			}
		}

        quitInventory() {
            // This might not be necessary since scene will be pushed/popped.
			if (this.dynamicInfoSprite) {
				sprites.destroy(this.dynamicInfoSprite);
				this.dynamicInfoSprite = null;
			}
			if (this.staticInfoSprite) {
				sprites.destroy(this.staticInfoSprite);
				this.staticInfoSprite = null;
            }
            game.popScene();
			this.onQuit();	// Called AFTER scene is popped so that old scene can handle something
		}

		get currItem() {
			return this.currFocusItem;
		}
	}

	export function init(initButtons: ButtonManager.Manager) {
		buttons = initButtons;
	}
}
