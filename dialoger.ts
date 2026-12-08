namespace Dialoger {

    export type Callback = () => void;
    export type JudgmentCallback = () => boolean;

    const dialogTrigger = new EventLoaders<EventLoader>();

    enum DialogSpriteState {
        Stopped,
        Neutral,
        Run
    }

    export class DialogText {
        content: string[];
        interval: number[];
        intervalTotal: number[];
        color: number[];                // Optional
        bgColor: number[];              // Optional
        defaultColor: number;
        defaultBgColor: number;

        currentId: number;

        constructor(content: string[], interval: number[], intervalTotal: number[], color: number[]) {
            this.content = content;
            this.interval = interval;
            this.intervalTotal = intervalTotal;
            this.color = color;
            this.bgColor = [];
            this.defaultColor = ColorPalette.White;
            this.defaultBgColor = ColorPalette.Black;
            this.currentId = 0;
        }

        speak(sprite: Sprite): boolean {
            if (this.content.length <= 0) return true;
            if (this.currentId >= this.content.length) {
                // Cleanser should be executed here instead
                sprite.sayText("", 1);
                // Reset will reset current Id as well.
                this.reset();
                return true;
            }
            
            sprite.sayText(
                this.content[this.currentId],
                this.interval[this.currentId],
                undefined,
                fetchFrom(this.color, this.currentId, this.defaultColor),
                fetchFrom(this.bgColor, this.currentId, this.defaultBgColor));
            this.currentId++;
            return false;
        }

        reset() {
            this.currentId = 0;
        }

        push(content: string, interval: number, intervalTotal: number, color: number) {
          this.content.push(content);
          this.interval.push(interval);
          this.intervalTotal.push(intervalTotal);
          this.color.push(color);
        }

        intervalOf(idx: number): number {
            if (idx == 0) return 0;
            if (idx > this.length || idx < 0) throw `Incorrect index!`;
            return this.intervalTotal[idx - 1];
        }

        get length() {
          return this.content.length;
        }
    }

    export class ExtendedDialogText extends DialogText {
        constructor(content: string[], interval: number[], intervalTotal: number[], color: number[], bgColor: number[], defaultColor: number, defaultBgColor: number) {
            super(content, interval, intervalTotal, color);
            this.bgColor = bgColor;
            this.defaultColor = defaultColor;
            this.defaultBgColor = defaultBgColor;
        }
    }

    export class DialogSpriteBase {
        mySprite: Sprite;
        dialog: DialogText;
        myEvent: EventLoader;
        isSpeaking: boolean;
        isActive: boolean;
        lastRun: number;
        onDialog: (id: number) => boolean;
        onDialogFinish: () => void;

        constructor(mySprite: Sprite, dialog: DialogText) {
            this.mySprite = mySprite;
            this.dialog = dialog;
            this.isSpeaking = false;
            this.lastRun = 0;
            this.myEvent = new EventLoader(() => this.run(), true);
            this.isActive = false;
            this.onDialog = (id) => true;
            this.onDialogFinish = () => { };
            dialogTrigger.push(this.myEvent);
        }

        judge(): DialogSpriteState {
            return this.isActive ? DialogSpriteState.Run : DialogSpriteState.Stopped;
        }

        // This function will be called every time when game is updated.
        run() {
            if (this.dialog.content.length <= 0) {
                return;
            }
            switch (this.judge()) {
                case DialogSpriteState.Run:
                    this.isSpeaking = true;
                    break;
                case DialogSpriteState.Stopped:
                    this.isSpeaking = false;
                    this.mySprite.sayText("");
                    this.dialog.reset();
                    break;
            }
            if (this.isSpeaking) {
                const currTime = game.runtime();
                const waitingLimit = this.lastRun + this.dialog.intervalOf(this.dialog.currentId);
                if (this.dialog.intervalTotal.length &&
                    currTime > waitingLimit) {
                    // debug
                    // this.dialog.content.forEach((val, idx) => {
                        // game.showLongText(`#${idx}:\n${val}`, DialogLayout.Full);
                    // });
                    // end debug
                    if (this.onDialog(this.dialog.currentId)) {
                        const result = this.dialog.speak(this.mySprite);
                        // Debug
                        // game.showLongText(`Dialog ${this.dialog.currentId}/${this.dialog.length}:${result}`, DialogLayout.Top);
                        // End debug
                        if (result) {
                            // I assumed that this can fix the problem of empty dialog
                            // But this can't. Instead, this will clear the last content.
                            //this.mySprite.sayText("", 1);
                            this.onDialogFinish();
                            // Guarantee that onDialogFinish is called exactly once at this time.
                            this.onDialogFinish = () => { };
                        }
                        
                    }
                    this.lastRun = currTime;
                } else {
                    // debug
                    //this.mySprite.sayText(`Speaking: ${this.dialog.currentId}, Waiting(dialog): ${waitingLimit - currTime}`, undefined, undefined, 4 + (this.dialog.currentId % 11));
                }
            }
        }

        register(state: boolean = true) {
            this.myEvent.enabled = state;
        }
    }

    export class DialogSprite extends DialogSpriteBase {
        triggerSprites: Sprite[];
        
        distance: number;
        stopDistance: number;

        constructor(mySprite: Sprite, triggerSprites: Sprite[], dialog: DialogText,
            distance: number, stopDistance: number
        ) {
            super(mySprite, dialog);
            this.triggerSprites = triggerSprites;
            
            this.distance = distance;
            this.stopDistance = stopDistance;
        }

        judge(): DialogSpriteState {
            let state = DialogSpriteState.Neutral;
            this.triggerSprites.forEach(s => {
                if (state === DialogSpriteState.Run) return;
                const dist = distance(this.mySprite.x, this.mySprite.y, s.x, s.y);
                if (dist <= this.distance) {
                    state = DialogSpriteState.Run;
                } else if (dist >= this.stopDistance) {
                    state = DialogSpriteState.Stopped;
                }
            });
            // debug
            //this.mySprite.sayText(`${state}`, 1000);
            // end
            return state;
        }

  }

	export function splitMultipart(
		content: {
			role: number,
			text: string,
			interval: number,
			intervalTotal: number,
			color: number
		}[]
	): DialogText[] {
		const roles: DialogText[] = [];
		const roleStatus: number[] = [];
		let maxRole = 0;
		content.forEach(elem => {
			if (elem.role > maxRole) maxRole = elem.role;
		})
		for (let i = 0; i <= maxRole; i++) {
			roles.push(new DialogText([""], [0], [0], [0]));
			roleStatus.push(0);
			// For each role, initially insert empty conversation
		}
		let grandInterval = 0;
		content.forEach(elem => {
			const curr = roles[elem.role];
			curr.content.push(elem.text);
			curr.interval.push(elem.interval);
			curr.intervalTotal[curr.intervalTotal.length - 1] += roleStatus[elem.role] + grandInterval;
			curr.intervalTotal.push(elem.intervalTotal);
			curr.color.push(elem.color);
			grandInterval += elem.intervalTotal;
			roleStatus[elem.role] = -grandInterval;
		});
		return roles;
	}

 
    export function load() {
        game.onUpdate(() => {
            dialogTrigger.run();
        });
        game.addScenePushHandler(() => dialogTrigger.pushEvents());
        game.addScenePopHandler(() => dialogTrigger.popEvents());
    }
}
