import { createApp } from "vue";
import App from "./delite/App.vue";

let app = null;

try {
	window.DeliteApp = {
		mount(el, page) {
			if (app) {
				app.unmount();
			}
			app = createApp(App, { page });
			SetVueGlobals(app);
			app.mount(el);
		},
		update() {
			if (app && app._instance && app._instance.exposed) {
				app._instance.exposed.applyChrome?.();
				app._instance.exposed.syncRoute?.();
			}
		},
	};
} catch (e) {
	console.error("DELITE: Failed to initialise DeliteApp", e);
	window.DeliteAppInitError = e;
}

export default window.DeliteApp;
