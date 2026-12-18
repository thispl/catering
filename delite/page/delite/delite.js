frappe.pages["delite"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("DELITE Catering"),
		single_column: true,
	});

	const $main = $(wrapper).find(".layout-main-section");
	$main.empty();

	frappe.require(["delite_app.bundle.js", "delite_app.bundle.css"]).then(() => {
		if (window.DeliteApp) {
			window.DeliteApp.mount($main[0], page);
		}
	});
};

frappe.pages["delite"].on_page_show = function (wrapper) {
	if (window.DeliteApp && window.DeliteApp.update) {
		window.DeliteApp.update();
	}
};
