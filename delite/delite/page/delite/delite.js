frappe.pages["delite"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("DELITE Catering"),
		single_column: true,
	});

	const $main = $(wrapper).find(".layout-main-section");
	$main.empty();

	frappe.require(["delite_app.bundle.js", "delite_app.bundle.css"])
		.then(() => {
			console.log("DELITE: bundle loaded");
			if (window.DeliteApp) {
				window.DeliteApp.mount($main[0], page);
			} else if (window.DeliteAppInitError) {
				console.error("DELITE: init error", window.DeliteAppInitError);
				$main.html(`<div class="delite-init-error">DELITE failed to load. Check browser console.</div>`);
			} else {
				console.error("DELITE: bundle loaded but DeliteApp not found");
				$main.html(`<div class="delite-init-error">DELITE bundle not found.</div>`);
			}
		})
		.catch((e) => {
			console.error("DELITE: require failed", e);
			$main.html(`<div class="delite-init-error">DELITE asset load failed. Check browser console.</div>`);
		});
};

frappe.pages["delite"].on_page_show = function (wrapper) {
	if (window.DeliteApp && window.DeliteApp.update) {
		window.DeliteApp.update();
	}
};
