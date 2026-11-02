namespace ButtonManager {

	export class Manager {
		buttonA: EventLoaders<EventLoader>;
		buttonB: EventLoaders<EventLoader>;

		constructor() {
			this.buttonA = new EventLoaders<EventLoader>();
			this.buttonB = new EventLoaders<EventLoader>();
		}

		reset() {
			[this.buttonA, this.buttonB].forEach(s => {
				s.reset();
			});
		}
	}

	export function init() {
		const ret = new Manager();
		controller.A.onEvent(ControllerButtonEvent.Pressed, () => {
			ret.buttonA.run();
		});
		controller.B.onEvent(ControllerButtonEvent.Pressed, () => {
			ret.buttonB.run();
		});
		return ret;
	}
}
