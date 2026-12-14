namespace ButtonManager {

	export enum ButtonIds {
		A = 0,
		B = 1,
		up = 2,
		down = 3,
		left = 4,
		right = 5
	};

	export class Manager {

		controllers: controller.Button[];
		pressHandler: EventLoaders<EventLoader>[];
		releaseHandler: EventLoaders<EventLoader>[];

		buttonA: EventLoaders<EventLoader>;
		buttonB: EventLoaders<EventLoader>;

		constructor() {
			this.controllers = [controller.A, controller.B, controller.up, controller.down, controller.left, controller.right];
			this.pressHandler = [];
			this.releaseHandler = [];
			this.controllers.forEach((ctrl, idx) => {
				this.pressHandler.push(new EventLoaders<EventLoader>());
				this.releaseHandler.push(new EventLoaders<EventLoader>());
			});
			this.buttonA = this.pressHandler[0];
			this.buttonB = this.pressHandler[1];
			this.register();
		}

		register() {
			this.controllers.forEach((ctrl, idx) => {
				ctrl.onEvent(ControllerButtonEvent.Pressed, () => {
					this.pressHandler[idx].run();
				});
				ctrl.onEvent(ControllerButtonEvent.Released, () => {
					this.releaseHandler[idx].run();
				});
			});
		}

		pushEvents() {
			this.controllers.forEach((ctrl, idx) => {
				this.pressHandler[idx].pushEvents();
				this.releaseHandler[idx].pushEvents();
			});
		}

		popEvents() {
			this.controllers.forEach((ctrl, idx) => {
				this.pressHandler[idx].popEvents();
				this.releaseHandler[idx].popEvents();
			});
		}

		reset() {
			this.pressHandler.forEach(s => {
				s.reset();
			});
			this.releaseHandler.forEach(s => {
				s.reset();
			});
		}
	}

	export function init() {
		const ret = new Manager();
		game.addScenePushHandler(() => {
			ret.pushEvents();
			ret.register();
		});
		game.addScenePopHandler(() => {
			ret.popEvents();
		});
		/*
		controller.A.onEvent(ControllerButtonEvent.Pressed, () => {
			ret.buttonA.run();
		});
		controller.B.onEvent(ControllerButtonEvent.Pressed, () => {
			ret.buttonB.run();
		});
		*/
		return ret;
	}
}
