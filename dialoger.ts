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
        color: number[];

        currentId: number;

        constructor(content: string[], interval: number[], intervalTotal: number[], color: number[]) {
            this.content = content;
            this.interval = interval;
            this.intervalTotal = intervalTotal;
            this.color = color;
            this.currentId = 0;
        }

        speak(sprite: Sprite): boolean {
            if (this.content.length <= 0) return true;
            sprite.sayText(this.content[this.currentId], this.interval[this.currentId], undefined, this.color[this.currentId]);
            this.currentId++;
            if (this.currentId >= this.content.length) {
                this.reset();
                return true;
            }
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

        get length() {
          return this.content.length;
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
                if (this.dialog.intervalTotal.length &&
                    currTime > this.lastRun + this.dialog.intervalTotal[this.dialog.currentId]) {
                    if (this.onDialog(this.dialog.currentId)) {
                        const result = this.dialog.speak(this.mySprite);
                        if (result) {
                            // I assume that this can fix the problem of empty dialog
                            this.mySprite.sayText("", 1);
                            this.onDialogFinish();
                        }
                        
                    }
                    this.lastRun = currTime;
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

  // Multiple dialog, between multiple characters instead
  export function createMultipart(
    content: string[], interval: number[], intervalTotal: number[], color: number[],
    dist: number, stopDist: number,
    sprites: Sprite[], parts: number[]
  ): DialogSprite[] {
    const dialogParts: DialogText[] = sprites.map(spr => new DialogText([], [], [], []));
    const spriteParts: DialogSprite[] = sprites.map((spr, idx) => new DialogSprite(spr, sprites.filter(spr2 => spr2 !== spr),
        dialogParts[idx], dist, stopDist));
    for (let i = 0; i < parts.length; i++) {
      dialogParts[parts[i]].push(content[i], interval[i], intervalTotal[i], color[i]);
    }
    return spriteParts;
  }

    export function load() {
        game.onUpdate(() => {
            dialogTrigger.run();
        });
        game.addScenePushHandler(() => dialogTrigger.pushEvents());
        game.addScenePopHandler(() => dialogTrigger.popEvents());
    }
}
