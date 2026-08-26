frappe.pages["menu-setup-dashboard"].on_page_load = function (wrapper) {
frappe.ui.make_app_page({
parent: wrapper,
title: __("DELITE Menu Setup"),
single_column: true,
});

new Delite.MenuSetup(wrapper);
};

Delite = window.Delite || {};

Delite.NAV_ITEMS = Delite.NAV_ITEMS || [
{ label: "Dashboard", icon: "fa-home", route: ["management-dashboard"] },
{ label: "CRM", icon: "fa-users", route: ["crm-dashboard"] },
{ label: "Menu Setup", icon: "fa-cutlery", route: ["menu-setup-dashboard"] },
{ label: "Sales & Orders", icon: "fa-shopping-cart", route: ["sales-dashboard"] },
{ label: "Scheduling", icon: "fa-calendar", route: ["scheduling-dashboard"] },
{ label: "MRP", icon: "fa-cogs", route: ["mrp-dashboard"] },
{ label: "Procurement", icon: "fa-shopping-bag", route: ["procurement-dashboard"] },
{ label: "Inventory", icon: "fa-cubes", route: ["inventory-dashboard"] },
{ label: "Production / Cooking", icon: "fa-fire", route: ["List", "Work Order"] },
{ label: "Delivery & Billing", icon: "fa-truck", route: ["List", "Delivery Note"] },
{ label: "Finance", icon: "fa-money", route: ["List", "Sales Invoice"] },
{ label: "HR & Payroll", icon: "fa-id-card", route: ["List", "Employee"] },
{ label: "Reports", icon: "fa-bar-chart", route: ["List", "Report"] },
];

Delite.MenuSetup = class DeliteMenuSetup {
constructor(wrapper) {
this.wrapper = $(wrapper);
this.page = this.wrapper.find(".layout-main-section");
this.active_tab = "items";
this.search = "";
this.render();
}

render() {
this.wrapper.find(".page-head").hide();
$("body").addClass("teampro-fullscreen");
this.bind_route_cleanup();

this.page.empty();
this.page.html(`
<div class="teampro-shell">
<aside class="teampro-sidebar">${this.get_sidebar_html()}</aside>
<div class="teampro-main">
<header class="teampro-topbar">${this.get_topbar_html()}</header>
<div class="teampro-content">
<div class="teampro-loading" style="padding: 80px 0;">
<div class="teampro-spinner"></div>
<p style="margin-top: 16px; color: #888;">Loading Menu Setup...</p>
</div>
</div>
</div>
<div class="teampro-drawer-overlay" style="display:none;"></div>
<div class="teampro-drawer" style="display:none;"></div>
</div>
`);
this.bind_shell_events();
this.load_kpis();
this.load_active_tab();
}

bind_route_cleanup() {
if (Delite._menu_setup_cleanup_bound) return;
Delite._menu_setup_cleanup_bound = true;

const apply = () => {
const route = frappe.get_route_str();
if (route === "menu-setup-dashboard" || route === "management-dashboard" || route === "crm-dashboard" || route === "sales-dashboard" || route === "scheduling-dashboard") {
$("body").addClass("teampro-fullscreen");
$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head, .layout-side-section").hide();
} else {
$("body").removeClass("teampro-fullscreen");
$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head, .layout-side-section").show();
}
};

frappe.router.on("change", apply);
$(window).on("popstate", () => setTimeout(apply, 100));
apply();
}

get_sidebar_html() {
return `
<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
<nav class="teampro-nav">
${Delite.NAV_ITEMS.map((item) => `
<div class="teampro-nav-item ${item.label === "Menu Setup" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
<i class="fa ${item.icon}"></i> <span>${item.label}</span>
</div>
`).join("")}
</nav>
<div class="teampro-nav-item teampro-settings-item" data-route='["Workspaces"]'>
<i class="fa fa-cog"></i> <span>Settings</span>
</div>
`;
}

get_topbar_html() {
const user = frappe.session.user_fullname || frappe.session.user;
const initials = frappe.utils.escape_html(user).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

return `
<div class="teampro-topbar-left">
<div class="teampro-title">Menu Setup</div>
<div class="teampro-subtitle">Items, recipes (BOM) and menus/bundles</div>
</div>
<div class="teampro-topbar-right">
<div class="teampro-profile">
<div class="teampro-avatar">${initials}</div>
<div class="teampro-profile-text">
<div class="teampro-profile-name">${frappe.utils.escape_html(user)}</div>
</div>
</div>
</div>
`;
}

bind_shell_events() {
this.page.find(".teampro-nav-item").on("click", function () {
const route = JSON.parse($(this).attr("data-route"));
frappe.set_route(...route);
});
this.page.find(".teampro-profile").on("click", () => {
frappe.set_route("Form", "User", frappe.session.user);
});
}

load_kpis() {
		frappe.call({
			method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_dashboard_data",
			callback: (r) => {
				this.page.find(".teampro-loading").remove();
				if (r.message) this.render_kpis(r.message.kpis);
			},
			error: () => {
				this.page.find(".teampro-loading").remove();
			},
		});
	}

render_kpis(k) {
const cards = [
{ label: "Total Items", data: k.total_items, icon: "fa-cube", color: "#4f7cac", route: "Item", filters: {"disabled": 0} },
{ label: "Raw Materials", data: k.raw_materials, icon: "fa-shopping-basket", color: "#2a9d8f", route: "Item", filters: {"disabled": 0, "item_group": "Raw Material"} },
{ label: "Active Recipes (BOM)", data: k.total_boms, icon: "fa-book", color: "#7c3aed", route: "BOM", filters: {"docstatus": 1, "is_active": 1} },
{ label: "Menus / Bundles", data: k.total_menus, icon: "fa-cutlery", color: "#f4a261", route: "Product Bundle", filters: {} },
{ label: "Missing Recipe", data: k.missing_bom, icon: "fa-exclamation-triangle", color: "#e63946", route: "Item", filters: {"disabled": 0, "item_group": "Dish"} },
];
const html = `
<div class="teampro-kpi-row">
${cards.map((c) => `
<div class="teampro-kpi-card" data-route="${c.route}" data-filters='${JSON.stringify(c.filters || {})}'>
<div class="teampro-kpi-top">
<div class="teampro-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
<i class="fa ${c.icon}"></i>
</div>
<div class="teampro-kpi-label">${c.label}</div>
</div>
<div class="teampro-kpi-value">${c.data.value}</div>
<div class="teampro-kpi-trend teampro-trend-flat">${c.data.trend_label}</div>
</div>
`).join("")}
</div>
`;
if (this.page.find(".teampro-kpi-row").length) {
this.page.find(".teampro-kpi-row").replaceWith(html);
} else {
this.page.find(".teampro-content").prepend(html);
}
this.bind_kpi_events();
}

bind_kpi_events() {
		this.page.find(".teampro-kpi-card").on("click", function () {
			const route = $(this).data("route");
			let filters = {};
			try { filters = JSON.parse($(this).attr("data-filters") || "{}"); } catch(e) {}
			if (route) {
				frappe.route_options = filters;
				frappe.set_route("List", route);
			}
		});
	}

	load_active_tab() {
const $content = this.page.find(".teampro-content");
if (!$content.find(".teampro-crm-body").length) {
$content.append(`<div class="teampro-crm-body">${this.get_tabs_html()}<div class="teampro-crm-list-wrap"></div></div>`);
this.bind_tab_events();
} else {
$content.find(".teampro-crm-tab").removeClass("active");
$content.find(`.teampro-crm-tab[data-tab="${this.active_tab}"]`).addClass("active");
}
this.fetch_list();
}

get_tabs_html() {
const tabs = [
{ key: "items", label: "Items", icon: "fa-cube" },
{ key: "boms", label: "BOM / Recipes", icon: "fa-book" },
{ key: "bundles", label: "Menu / Bundles", icon: "fa-cutlery" },
];
return `
<div class="teampro-crm-toolbar">
<div class="teampro-crm-tabs">
${tabs.map((t) => `
<div class="teampro-crm-tab ${t.key === this.active_tab ? "active" : ""}" data-tab="${t.key}">
<i class="fa ${t.icon}"></i> ${t.label}
</div>
`).join("")}
</div>
<div class="teampro-crm-toolbar-right">
<div class="teampro-search teampro-crm-search">
<i class="fa fa-search"></i>
<input type="text" placeholder="Search..." class="teampro-search-input" />
</div>
<button class="btn btn-sm teampro-btn-primary teampro-new-btn"><i class="fa fa-plus"></i> New</button>
</div>
</div>
`;
}

bind_tab_events() {
const $content = this.page.find(".teampro-content");

$content.on("click", ".teampro-new-btn", () => {
		const doctype_map = { items: "Item", boms: "BOM", bundles: "Product Bundle" };
		const doctype = doctype_map[this.active_tab];
		if (doctype === "Item") {
			frappe.ui.form.make_quick_entry(doctype, null, (doc) => {
				this.load_kpis();
				this.fetch_list();
			});
		} else {
			const d = frappe.model.get_new_doc(doctype);
			frappe.set_route("Form", doctype, d.name);
			const check_return = setInterval(() => {
				if (frappe.get_route_str() === "menu-setup-dashboard") {
					clearInterval(check_return);
					this.load_kpis();
					this.fetch_list();
				}
			}, 500);
		}
	});

	$content.on("click", ".teampro-crm-tab", (e) => {
this.active_tab = $(e.currentTarget).data("tab");
this.search = "";
$content.find(".teampro-crm-tab").removeClass("active");
$(e.currentTarget).addClass("active");
$content.find(".teampro-search-input").val("");
this.fetch_list();
});

let debounce;
$content.on("keyup", ".teampro-crm-search .teampro-search-input", (e) => {
clearTimeout(debounce);
const val = e.target.value;
debounce = setTimeout(() => {
this.search = val;
this.fetch_list();
}, 300);
});


}

fetch_list() {
const $wrap = this.page.find(".teampro-crm-list-wrap");
$wrap.html(`<div class="teampro-loading" style="padding: 60px 0;"><div class="teampro-spinner"></div></div>`);

const method_map = { items: "get_items", boms: "get_boms", bundles: "get_bundles" };

frappe.call({
method: `delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.${method_map[this.active_tab]}`,
args: { search: this.search },
callback: (r) => {
if (!r.message) return;
if (this.active_tab === "items") this.render_items(r.message.rows);
if (this.active_tab === "boms") this.render_boms(r.message.rows);
if (this.active_tab === "bundles") this.render_bundles(r.message.rows);
},
error: () => {
$wrap.html(`<div class="teampro-recent-empty">Couldn't load this list. Please try again.</div>`);
},
});
}

render_items(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No items found.</div>`);
return;
}
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Item</th><th>Group</th><th>UOM</th><th>Rate</th><th>Recipe</th></tr>
</thead>
<tbody>
${rows.map((i) => `
<tr class="teampro-table-row" data-doctype="Item" data-name="${i.name}">
<td><strong>${frappe.utils.escape_html(i.item_name)}</strong><div class="teampro-table-subtext">${i.name}</div></td>
<td>${frappe.utils.escape_html(i.item_group || "-")}</td>
<td>${frappe.utils.escape_html(i.stock_uom || "-")}</td>
<td>${frappe.format(i.standard_rate || 0, { fieldtype: "Currency" })}</td>
<td>${i.has_bom
? `<span class="teampro-status-badge" style="background:#2a9d8f;">Has Recipe</span>`
: `<span class="teampro-status-badge" style="background:#ccc;">No Recipe</span>`}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
this.bind_row_open($wrap);
}

render_boms(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No BOMs found.</div>`);
return;
}
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>BOM</th><th>Dish</th><th>Qty</th><th>Cost</th><th>Status</th></tr>
</thead>
<tbody>
${rows.map((b) => `
<tr class="teampro-table-row" data-bom="${b.name}">
<td><strong>${b.name}</strong></td>
<td>${frappe.utils.escape_html(b.item_name || b.item)}</td>
<td>${b.quantity} ${frappe.utils.escape_html(b.uom || "")}</td>
<td>${frappe.format(b.total_cost || 0, { fieldtype: "Currency" })}</td>
<td>
${b.docstatus === 0 ? `<span class="teampro-status-badge" style="background:#999;">Draft</span>` : ""}
${b.docstatus === 1 && b.is_active ? `<span class="teampro-status-badge" style="background:#2a9d8f;">Active</span>` : ""}
${b.docstatus === 1 && !b.is_active ? `<span class="teampro-status-badge" style="background:#999;">Inactive</span>` : ""}
${b.is_default ? `<span class="teampro-status-badge" style="background:#f4a261; margin-left:4px;">Default</span>` : ""}
</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
$wrap.find(".teampro-table-row").on("click", (e) => {
frappe.set_route("Form", "BOM", $(e.currentTarget).data("bom"));
});
}

open_bom_detail(bom) {
const $shell = this.page.closest(".teampro-shell");
const $overlay = $shell.find(".teampro-drawer-overlay");
const $drawer = $shell.find(".teampro-drawer");

$drawer.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div></div>`);
$overlay.fadeIn(120);
$drawer.fadeIn(120);
$overlay.off("click").on("click", () => this.close_drawer());

frappe.call({
method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_bom_detail",
args: { bom },
callback: (r) => {
if (r.message) this.render_bom_drawer(r.message);
},
error: () => {
$drawer.html(`<div class="teampro-recent-empty" style="padding:60px 20px;">Couldn't load recipe.</div>`);
},
});
}

render_bom_drawer(d) {
const $drawer = this.page.closest(".teampro-shell").find(".teampro-drawer");
$drawer.html(`
<div class="teampro-drawer-header">
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(d.item_name)}</div>
<div class="teampro-drawer-subtitle">${d.name} · Makes ${d.quantity} ${frappe.utils.escape_html(d.uom || "")}</div>
</div>
<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
</div>
<div class="teampro-drawer-body">
<div class="teampro-drawer-stats" style="grid-template-columns: 1fr 1fr;">
<div><span>Total Cost</span><strong>${frappe.format(d.total_cost || 0, { fieldtype: "Currency" })}</strong></div>
<div><span>Status</span><strong>${d.is_active ? "Active" : "Inactive"}</strong></div>
</div>
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-shopping-basket"></i> Raw Materials</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Material</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
<tbody>
${d.items.map((i) => `
<tr>
<td>${frappe.utils.escape_html(i.item_name)}</td>
<td>${i.qty} ${frappe.utils.escape_html(i.uom || "")}</td>
<td>${frappe.format(i.rate, { fieldtype: "Currency" })}</td>
<td>${frappe.format(i.amount, { fieldtype: "Currency" })}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
<button class="btn btn-sm teampro-btn-primary teampro-edit-bom-btn"><i class="fa fa-pencil"></i> Edit in ERPNext</button>
</div>
`);
$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-edit-bom-btn").on("click", () => frappe.set_route("Form", "BOM", d.name));
}

render_bundles(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No menus/bundles found.</div>`);
return;
}
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Menu / Bundle</th><th># Items</th><th>Rate</th><th>Description</th></tr>
</thead>
<tbody>
${rows.map((b) => `
<tr class="teampro-table-row" data-bundle="${b.name}">
<td><strong>${frappe.utils.escape_html(b.item_name)}</strong></td>
<td>${b.item_count}</td>
<td>${frappe.format(b.rate || 0, { fieldtype: "Currency" })}</td>
<td>${frappe.utils.escape_html(b.description || "-")}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
$wrap.find(".teampro-table-row").on("click", (e) => {
frappe.set_route("Form", "Product Bundle", $(e.currentTarget).data("bundle"));
});
}

open_bundle_detail(bundle) {
const $shell = this.page.closest(".teampro-shell");
const $overlay = $shell.find(".teampro-drawer-overlay");
const $drawer = $shell.find(".teampro-drawer");

$drawer.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div></div>`);
$overlay.fadeIn(120);
$drawer.fadeIn(120);
$overlay.off("click").on("click", () => this.close_drawer());

frappe.call({
method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_bundle_detail",
args: { bundle },
callback: (r) => {
if (r.message) this.render_bundle_drawer(r.message);
},
error: () => {
$drawer.html(`<div class="teampro-recent-empty" style="padding:60px 20px;">Couldn't load menu.</div>`);
},
});
}

render_bundle_drawer(d) {
const $drawer = this.page.closest(".teampro-shell").find(".teampro-drawer");
$drawer.html(`
<div class="teampro-drawer-header">
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(d.item_name)}</div>
<div class="teampro-drawer-subtitle">${d.new_item_code} · ${frappe.format(d.rate || 0, { fieldtype: "Currency" })}</div>
</div>
<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
</div>
<div class="teampro-drawer-body">
${d.description ? `<div class="teampro-drawer-section"><div class="teampro-drawer-section-title"><i class="fa fa-info-circle"></i> Description</div><p style="font-size:12.5px; color:#555; margin:0;">${frappe.utils.escape_html(d.description)}</p></div>` : ""}
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-cutlery"></i> Dishes in this Menu</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Dish</th><th>Qty</th></tr></thead>
<tbody>
${d.items.map((i) => `
<tr>
<td>${frappe.utils.escape_html(i.item_code)}${i.description ? `<div class="teampro-table-subtext">${frappe.utils.escape_html(i.description)}</div>` : ""}</td>
<td>${i.qty}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
<button class="btn btn-sm teampro-btn-primary teampro-edit-bundle-btn"><i class="fa fa-pencil"></i> Edit in ERPNext</button>
</div>
`);
$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-edit-bundle-btn").on("click", () => frappe.set_route("Form", "Product Bundle", d.name));
}

bind_row_open($wrap) {
$wrap.find(".teampro-table-row").on("click", function () {
const doctype = $(this).data("doctype");
const name = $(this).data("name");
if (doctype && name) frappe.set_route("Form", doctype, name);
});
}

close_drawer() {
const $shell = this.page.closest(".teampro-shell");
$shell.find(".teampro-drawer-overlay").fadeOut(120);
$shell.find(".teampro-drawer").fadeOut(120);
}
};
