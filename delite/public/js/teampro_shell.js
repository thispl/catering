frappe.provide("teampro");

const DASHBOARDS = [
	"management-dashboard",
	"crm-dashboard",
	"menu-setup-dashboard",
	"sales-dashboard",
	"scheduling-dashboard",
	"mrp-dashboard",
	"procurement-dashboard",
	"inventory-dashboard",
	"cooking-dashboard",
	"delivery-billing-dashboard",
	"finance-dashboard",
	"hr-payroll-dashboard",
	"reports-dashboard",
	"settings-dashboard",
	"delite",
];

const LIST_VIEWS = ["List/", "Form/", "Tree/", "Report/", "query-report/"];
const SPA_PREFIXES = ["delite/", "app/delite/"];
const HIDE_SIDEBAR = ".body-sidebar-container, .body-sidebar, .body-sidebar-placeholder, .workspace-sidebar, .workspace-sidebar-wrapper, .standard-sidebar, .standard-sidebar-wrapper, .sidebar-default";
const SHOW_LIST_CHROME = "#navbar, .navbar, .page-head, .layout-side-section";
const SHOW_ALL = "#navbar, .navbar, .body-sidebar-container, .body-sidebar, .body-sidebar-placeholder, .workspace-sidebar, .workspace-sidebar-wrapper, .standard-sidebar, .standard-sidebar-wrapper, .sidebar-default, .page-head, .layout-side-section";

const set_display = ($el, value, important) => {
	$el.each((i, el) => {
		if (el?.style) {
			const current = el.style.getPropertyValue("display");
			const priority = el.style.getPropertyPriority("display");
			if (current === value && priority === (important ? "important" : "")) return;
			el.style.setProperty("display", value, important ? "important" : "");
		}
	});
};

const clear_display = ($el) => {
	$el.each((i, el) => {
		if (el?.style) {
			el.style.removeProperty("display");
		}
	});
};

const resolve_route = () => {
	let route = frappe.get_route_str();
	if (route) return route;
	const sub = frappe.router?.get_sub_path?.();
	if (!sub) return "";
	const first = sub.split("/")[0];
	if (frappe.router?.routes?.[first]) {
		return "List/" + sub;
	}
	return sub;
};

const ensure_list_style = () => {
	if (!$("#teampro-list-style").length) {
		$("<style id='teampro-list-style'>")
			.text(`
				body.teampro-list-fullscreen .body-sidebar-container,
				body.teampro-list-fullscreen .body-sidebar,
				body.teampro-list-fullscreen .body-sidebar-placeholder,
				body.teampro-list-fullscreen .workspace-sidebar,
				body.teampro-list-fullscreen .workspace-sidebar-wrapper,
				body.teampro-list-fullscreen .standard-sidebar,
				body.teampro-list-fullscreen .standard-sidebar-wrapper,
				body.teampro-list-fullscreen .sidebar-default {
					display: none !important;
					width: 0 !important;
					min-width: 0 !important;
				}
			`)
			.appendTo("head");
	}
};

const is_fullscreen_route = () => {
	const route = resolve_route().toLowerCase();
	return route && (LIST_VIEWS.some((p) => route.startsWith(p.toLowerCase())) || DASHBOARDS.some((d) => d.toLowerCase() === route) || SPA_PREFIXES.some((p) => route.startsWith(p.toLowerCase())));
};

const enforce_sidebar = () => {
	const fullscreen = is_fullscreen_route() || $("body").hasClass("teampro-list-fullscreen") || $("body").hasClass("teampro-fullscreen") || $("body").hasClass("delite-fullscreen");
	console.log("[teampro_shell] enforce:", fullscreen, resolve_route(), $(HIDE_SIDEBAR).length);
	if (fullscreen) {
		set_display($(HIDE_SIDEBAR), "none", true);
	} else {
		clear_display($(HIDE_SIDEBAR));
		$("body").removeClass("teampro-restored");
	}
};

const apply = () => {
	const route = resolve_route();
	if (!route) return;
	const route_lc = route.toLowerCase();
	ensure_list_style();
	console.log("[teampro_shell] route:", route, "body class:", document.body?.className);

	const is_list_view = LIST_VIEWS.some((p) => route_lc.startsWith(p.toLowerCase()));
	const is_spa = DASHBOARDS.some((d) => d.toLowerCase() === route_lc) || SPA_PREFIXES.some((p) => route_lc.startsWith(p.toLowerCase()));
	if (is_list_view) {
		$("body").removeClass("teampro-fullscreen delite-fullscreen teampro-restored").addClass("teampro-list-fullscreen");
		clear_display($(SHOW_LIST_CHROME));
		set_display($(HIDE_SIDEBAR), "none", true);
	} else if (is_spa) {
		$("body").removeClass("teampro-list-fullscreen teampro-restored").addClass("teampro-fullscreen");
		set_display($("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .body-sidebar-placeholder, .workspace-sidebar, .workspace-sidebar-wrapper, .standard-sidebar, .standard-sidebar-wrapper, .sidebar-default, .page-head, .layout-side-section"), "none", true);
	} else {
		$("body").removeClass("teampro-fullscreen delite-fullscreen teampro-list-fullscreen").addClass("teampro-restored");
		clear_display($(SHOW_ALL));
	}
	enforce_sidebar();
};

const delayed_apply = () => {
	apply();
	setTimeout(apply, 100);
	setTimeout(apply, 500);
	setTimeout(enforce_sidebar, 1200);
};

const bind_teampro_shell = () => {
	if (!window._teampro_shell_cleanup_bound) {
		window._teampro_shell_cleanup_bound = true;
		frappe.router.on("change", delayed_apply);
		$(window).on("popstate", () => setTimeout(delayed_apply, 100));
		delayed_apply();

		if (document.body) {
			const observer = new MutationObserver(() => {
				enforce_sidebar();
			});
			observer.observe(document.body, { childList: true, subtree: true, attributes: true });
		}

		const poll = setInterval(() => {
			if (resolve_route()) {
				apply();
				enforce_sidebar();
			}
		}, 300);
		setTimeout(() => clearInterval(poll), 15000);
	}
};

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", bind_teampro_shell);
} else {
	bind_teampro_shell();
}
