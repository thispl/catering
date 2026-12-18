frappe.pages["menu-setup-dashboard"].on_page_load = function (wrapper) {
frappe.ui.make_app_page({
parent: wrapper,
title: __("TEAMPRO Menu Setup"),
single_column: true,
});

new TeamproMenuSetup(wrapper);
};



window.TeamproNavItems = window.TeamproNavItems || [
{ label: "Dashboard", icon: "fa-home", route: ["management-dashboard"] },
{ label: "CRM", icon: "fa-users", route: ["crm-dashboard"] },
{ label: "Menu Setup", icon: "fa-cutlery", route: ["menu-setup-dashboard"] },
{ label: "Sales & Orders", icon: "fa-shopping-cart", route: ["sales-dashboard"] },
{ label: "Scheduling", icon: "fa-calendar", route: ["scheduling-dashboard"] },
{ label: "MRP", icon: "fa-cogs", route: ["mrp-dashboard"] },
{ label: "Procurement", icon: "fa-shopping-bag", route: ["procurement-dashboard"] },
{ label: "Inventory", icon: "fa-cubes", route: ["inventory-dashboard"] },
{ label: "Production / Cooking", icon: "fa-fire", route: ["cooking-dashboard"] },
{ label: "Delivery & Billing", icon: "fa-truck", route: ["delivery-billing-dashboard"] },
{ label: "Finance", icon: "fa-money", route: ["finance-dashboard"] },
{ label: "HR & Payroll", icon: "fa-id-card", route: ["hr-payroll-dashboard"] },
{ label: "Reports", icon: "fa-bar-chart", route: ["reports-dashboard"] },
];

TeamproMenuSetup = class TeamproMenuSetup {
constructor(wrapper) {
this.wrapper = $(wrapper);
this.page = this.wrapper.find(".layout-main-section");
this.active_tab = "raw";
this.bom_status = "Active";
this.search = "";
this.view_mode = "card";
this.menu_type = null;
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
if (window._teampro_menu_setup_cleanup_bound) return;
window._teampro_menu_setup_cleanup_bound = true;

const DASHBOARDS = ["management-dashboard", "crm-dashboard", "menu-setup-dashboard", "sales-dashboard", "scheduling-dashboard", "mrp-dashboard", "procurement-dashboard", "inventory-dashboard", "cooking-dashboard", "delivery-billing-dashboard", "finance-dashboard", "hr-payroll-dashboard", "reports-dashboard", "settings-dashboard"];

const ensure_list_style = () => {
	if (!$("#teampro-list-style").length) {
		$("<style id='teampro-list-style'>")
			.text(`
				body.teampro-list-fullscreen .body-sidebar-container,
				body.teampro-list-fullscreen .body-sidebar,
				body.teampro-list-fullscreen .workspace-sidebar,
				body.teampro-list-fullscreen .standard-sidebar-wrapper {
					display: none !important;
				}
			`)
			.appendTo("head");
	}
};

const apply = () => {
const route = frappe.get_route_str();
const is_dashboard = DASHBOARDS.includes(route);
ensure_list_style();

if (is_dashboard) {
$("body").removeClass("teampro-list-fullscreen").addClass("teampro-fullscreen");
$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head, .layout-side-section").hide();
} else if (route.startsWith("List/") || route.startsWith("Form/")) {
$("body").removeClass("teampro-fullscreen").addClass("teampro-list-fullscreen");
$("#navbar, .navbar, .page-head, .layout-side-section").show();
$(".body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper").hide();
} else {
$("body").removeClass("teampro-fullscreen teampro-list-fullscreen");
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
${window.TeamproNavItems.map((item) => `
<div class="teampro-nav-item ${item.label === "Menu Setup" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
<i class="fa ${item.icon}"></i> <span>${item.label}</span>
</div>
`).join("")}
</nav>
<div class="teampro-nav-item teampro-settings-item" data-route='["settings-dashboard"]'>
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
{ key: "raw", label: "Raw Material", icon: "fa-shopping-basket" },
{ key: "dishes", label: "Dishes", icon: "fa-spoon" },
{ key: "boms", label: "Recipes", icon: "fa-book" },
{ key: "bundles", label: "Menus", icon: "fa-cutlery" },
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
<select class="teampro-bom-status form-control" style="width:auto; margin-right:8px;${this.active_tab === "boms" ? "" : " display:none;"}">
<option value="Active" ${this.bom_status === "Active" ? "selected" : ""}>Active</option>
<option value="Draft" ${this.bom_status === "Draft" ? "selected" : ""}>Draft</option>
<option value="Inactive" ${this.bom_status === "Inactive" ? "selected" : ""}>Inactive</option>
<option value="All" ${this.bom_status === "All" ? "selected" : ""}>All</option>
</select>
<div class="teampro-search teampro-crm-search">
<i class="fa fa-search"></i>
<input type="text" placeholder="Search..." class="teampro-search-input" />
</div>
<div class="teampro-view-toggle">
<button class="teampro-view-btn ${this.view_mode === "card" ? "active" : ""}" data-view="card" title="Card view"><i class="fa fa-th-large"></i></button>
<button class="teampro-view-btn ${this.view_mode === "list" ? "active" : ""}" data-view="list" title="List view"><i class="fa fa-list"></i></button>
</div>
<button class="btn btn-sm teampro-btn-primary teampro-new-btn"><i class="fa fa-plus"></i> New</button>
</div>
</div>
`;
}

bind_tab_events() {
const $content = this.page.find(".teampro-content");

$content.on("click", ".teampro-new-btn", () => {
		this.open_quick_entry();
	});

	$content.on("click", ".teampro-view-btn", (e) => {
this.view_mode = $(e.currentTarget).data("view");
$content.find(".teampro-view-btn").removeClass("active");
$(e.currentTarget).addClass("active");
this.fetch_list();
});

	$content.on("click", ".teampro-crm-tab", (e) => {
this.active_tab = $(e.currentTarget).data("tab");
this.search = "";
this.menu_type = null;
$content.find(".teampro-crm-tab").removeClass("active");
$(e.currentTarget).addClass("active");
$content.find(".teampro-search-input").val("");
$content.find(".teampro-bom-status").toggle(this.active_tab === "boms");
this.fetch_list();
});

$content.on("change", ".teampro-bom-status", (e) => {
	this.bom_status = e.target.value;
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

const method_map = { raw: "get_items", dishes: "get_items", boms: "get_boms", bundles: "get_bundles" };

const item_group_map = { raw: "Raw Material", dishes: "Dish" };
const args = { search: this.search };
if (item_group_map[this.active_tab]) args.item_group = item_group_map[this.active_tab];
if (this.active_tab === "boms") args.status = this.bom_status || "Active";

frappe.call({
method: `delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.${method_map[this.active_tab]}`,
args: args,
callback: (r) => {
if (!r.message) return;
if (this.active_tab === "raw" || this.active_tab === "dishes") this.render_items(r.message.rows);
if (this.active_tab === "boms") this.render_boms(r.message.rows);
if (this.active_tab === "bundles") this.render_bundles(r.message.rows);
},
error: () => {
$wrap.html(`<div class="teampro-recent-empty">Couldn't load this list. Please try again.</div>`);
},
});
}

menu_mono(name) {
const initials = (name || "?")
.split(/[^a-zA-Z]+/)
.filter(Boolean)
.map((w) => w[0].toUpperCase())
.slice(0, 2)
.join("") || "?";
const palette = ["#2a9d8f", "#e76f51", "#4f7cac", "#f4a261", "#7c3aed", "#e63946", "#2d6a4f", "#bc6c25"];
let h = 0;
for (const c of name || "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
return `<span class="teampro-menu-mono" style="background:${palette[h % palette.length]};">${initials}</span>`;
}

item_thumb(name, image, group) {
if (image) return `<img class="teampro-item-thumb" src="${frappe.utils.escape_html(image)}" alt="" />`;
const src = `/api/method/delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.item_image?name=${encodeURIComponent(name || "")}&v=9`;
return `<span class="teampro-item-thumb"><img class="teampro-thumb-photo" src="${src}" alt="" loading="lazy" onerror="this.style.display='none'" /></span>`;
}

render_items(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No items found.</div>`);
return;
}
const show_recipe = this.active_tab !== "raw";
if (this.view_mode === "card") {
$wrap.html(`<div class="teampro-card-grid">${rows.map((i) => this.item_card_html(i, show_recipe)).join("")}</div>`);
this.bind_row_open($wrap);
return;
}
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Item</th><th>Group</th><th>UOM</th><th>Rate</th>${show_recipe ? "<th>Recipe</th>" : ""}</tr>
</thead>
<tbody>
${rows.map((i) => `
<tr class="teampro-table-row" data-doctype="Item" data-name="${i.name}">
<td><div class="teampro-item-cell">${this.item_thumb(i.item_name, i.image, i.item_group)}<div class="teampro-item-cell-text"><strong>${frappe.utils.escape_html(i.item_name)}</strong><div class="teampro-table-subtext">${i.name}</div></div></div></td>
<td>${frappe.utils.escape_html(i.item_group || "-")}</td>
<td>${frappe.utils.escape_html(i.stock_uom || "-")}</td>
<td>${frappe.format(i.standard_rate || 0, { fieldtype: "Currency" })}</td>
${show_recipe ? `<td>${i.has_bom
? `<span class="teampro-status-badge" style="background:#2a9d8f;">Has Recipe</span>`
: `<span class="teampro-status-badge" style="background:#ccc;">No Recipe</span>`}</td>` : ""}
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
this.bind_row_open($wrap);
}

item_card_html(i, show_recipe) {
return `
<div class="teampro-card" data-doctype="Item" data-name="${i.name}">
<div class="teampro-card-img">${this.item_thumb(i.item_name, i.image, i.item_group)}</div>
<div class="teampro-card-body">
<strong class="teampro-card-title">${frappe.utils.escape_html(i.item_name)}</strong>
<div class="teampro-card-sub">${i.name}</div>
<div class="teampro-card-meta">
<span class="teampro-card-chip">${frappe.utils.escape_html(i.stock_uom || "-")}</span>
<span class="teampro-card-rate">${frappe.format(i.standard_rate || 0, { fieldtype: "Currency" })}</span>
</div>
${show_recipe ? `<div class="teampro-card-meta">${i.has_bom
? `<span class="teampro-status-badge" style="background:#2a9d8f;">Has Recipe</span>`
: `<span class="teampro-status-badge" style="background:#ccc;">No Recipe</span>`}</div>` : ""}
</div>
</div>`;
}

render_boms(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No BOMs found.</div>`);
return;
}
if (this.view_mode === "card") {
$wrap.html(`<div class="teampro-card-grid">${rows.map((b) => this.bom_card_html(b)).join("")}</div>`);
$wrap.find(".teampro-card").on("click", (e) => {
this.open_bom_detail($(e.currentTarget).data("bom"));
});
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
<td><div class="teampro-item-cell">${this.item_thumb(b.item_name || b.item, b.item_image, "Dish")}<div class="teampro-item-cell-text"><strong>${b.name}</strong></div></div></td>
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
$wrap.find(".teampro-table-row, .teampro-card").on("click", (e) => {
this.open_bom_detail($(e.currentTarget).data("bom"));
});
}

bom_card_html(b) {
const status = b.docstatus === 0
? `<span class="teampro-status-badge" style="background:#999;">Draft</span>`
: b.is_active
? `<span class="teampro-status-badge" style="background:#2a9d8f;">Active</span>`
: `<span class="teampro-status-badge" style="background:#999;">Inactive</span>`;
return `
<div class="teampro-card" data-bom="${b.name}">
<div class="teampro-card-img">${this.item_thumb(b.item_name || b.item, b.item_image, "Dish")}</div>
<div class="teampro-card-body">
<strong class="teampro-card-title">${frappe.utils.escape_html(b.item_name || b.item)}</strong>
<div class="teampro-card-sub">${b.name}</div>
<div class="teampro-card-meta">
<span class="teampro-card-chip">Makes ${b.quantity} ${frappe.utils.escape_html(b.uom || "")}</span>
<span class="teampro-card-rate">${frappe.format(b.total_cost || 0, { fieldtype: "Currency" })}</span>
</div>
<div class="teampro-card-meta">${status}${b.is_default ? `<span class="teampro-status-badge" style="background:#f4a261;">Default</span>` : ""}</div>
</div>
</div>`;
}

open_bom_detail(bom) {
const $shell = this.page.find(".teampro-shell");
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
const $drawer = this.page.find(".teampro-shell").find(".teampro-drawer");
$drawer.html(`
<div class="teampro-drawer-header">
<div class="teampro-drawer-head-main">
<div class="teampro-drawer-icon teampro-img-editable" title="Click to change image">${this.item_thumb(d.item_name, d.image, "Dish")}</div>
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(d.item_name)}</div>
<div class="teampro-drawer-subtitle">${d.name} &middot; Makes ${d.quantity} ${frappe.utils.escape_html(d.uom || "")}</div>
</div>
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
<thead><tr><th>Material</th><th class="teampro-num">Qty</th><th class="teampro-num">UOM</th></tr></thead>
<tbody>
${d.items.map((i) => `
<tr>
<td>${frappe.utils.escape_html(i.item_name)}</td>
<td class="teampro-num">${i.qty}</td>
<td class="teampro-num">${frappe.utils.escape_html(i.uom || "-")}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
<button class="btn btn-sm teampro-btn-primary teampro-edit-bom-btn"><i class="fa fa-external-link"></i> Open Record</button>
</div>
`);
$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-edit-bom-btn").on("click", () => frappe.set_route("Form", "BOM", d.name));
$drawer.find(".teampro-img-editable").on("click", () => {
this.pick_item_image(d.item, () => {
this.open_bom_detail(d.name);
this.fetch_list();
});
});
}

menu_type_of(name) {
const n = (name || "").toLowerCase();
if (n.includes("breakfast")) return "Breakfast";
if (n.includes("lunch")) return "Lunch";
if (n.includes("dinner")) return "Dinner";
if (n.includes("snack")) return "Snacks";
if (n.includes("mid night") || n.includes("midnight") || n.includes("mid-night")) return "Midnight";
return "Other";
}

menu_type_defs() {
return [
{ key: "Breakfast", icon: "fa-coffee", color: "#f4a261" },
{ key: "Lunch", icon: "fa-cutlery", color: "#2a9d8f" },
{ key: "Dinner", icon: "fa-moon-o", color: "#4f7cac" },
{ key: "Snacks", icon: "fa-birthday-cake", color: "#e76f51" },
{ key: "Midnight", icon: "fa-star-half-o", color: "#7c3aed" },
];
}

menu_type_cards_html(rows) {
const counts = {};
rows.forEach((b) => {
const t = this.menu_type_of(b.item_name);
counts[t] = (counts[t] || 0) + 1;
});
let types = this.menu_type_defs();
if (counts["Other"]) types = types.concat([{ key: "Other", icon: "fa-ellipsis-h", color: "#64748b" }]);
return `
<div class="teampro-mtype-grid">
${types.map((t) => `
<div class="teampro-mtype-card ${this.menu_type === t.key ? "active" : ""}" data-mtype="${t.key}" style="--ac:${t.color};">
<div class="teampro-mtype-icon" style="background:${t.color}1f;color:${t.color};"><i class="fa ${t.icon}"></i></div>
<div class="teampro-mtype-name">${t.key}</div>
<div class="teampro-mtype-count">${counts[t.key] || 0} menu${(counts[t.key] || 0) === 1 ? "" : "s"}</div>
</div>`).join("")}
</div>`;
}

bind_menu_type_clicks($wrap) {
$wrap.find(".teampro-mtype-card").on("click", (e) => {
const t = $(e.currentTarget).data("mtype");
this.menu_type = this.menu_type === t ? null : t;
this.render_bundles(this._last_bundle_rows || []);
});
}

render_bundles(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
this._last_bundle_rows = rows;
if (!rows.length) {
$wrap.html(`<div class="teampro-recent-empty">No menus/bundles found.</div>`);
return;
}
if (this.search) {
this.render_bundle_list(rows, $wrap, "");
return;
}
const strip = this.menu_type_cards_html(rows);
if (!this.menu_type) {
$wrap.html(strip);
this.bind_menu_type_clicks($wrap);
return;
}
const list = rows.filter((b) => this.menu_type_of(b.item_name) === this.menu_type);
const head = `${strip}<div class="teampro-mtype-head"><button class="btn btn-xs teampro-mtype-back"><i class="fa fa-arrow-left"></i> All</button><span class="teampro-mtype-title">${this.menu_type} &middot; ${list.length} menu${list.length === 1 ? "" : "s"}</span></div>`;
this.render_bundle_list(list, $wrap, head);
this.bind_menu_type_clicks($wrap);
}

render_bundle_list(rows, $wrap, head) {
if (!rows.length) {
$wrap.html(`${head}<div class="teampro-recent-empty">No menus in this type.</div>`);
$wrap.find(".teampro-mtype-back").on("click", () => {
this.menu_type = null;
this.render_bundles(this._last_bundle_rows || []);
});
return;
}
if (this.view_mode === "card") {
$wrap.html(`${head}<div class="teampro-card-grid">${rows.map((b) => this.bundle_card_html(b)).join("")}</div>`);
$wrap.find(".teampro-card").on("click", (e) => {
this.open_bundle_detail($(e.currentTarget).data("bundle"));
});
$wrap.find(".teampro-mtype-back").on("click", () => {
this.menu_type = null;
this.render_bundles(this._last_bundle_rows || []);
});
return;
}
$wrap.html(`${head}
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Menu / Bundle</th><th># Items</th><th>Rate</th><th>Description</th></tr>
</thead>
<tbody>
${rows.map((b) => `
<tr class="teampro-table-row" data-bundle="${b.name}">
<td><div class="teampro-item-cell">${b.item_image ? this.item_thumb(b.item_name, b.item_image, "Menu") : this.menu_mono(b.item_name)}<div class="teampro-item-cell-text"><strong>${frappe.utils.escape_html(b.item_name)}</strong></div></div></td>
<td>${b.item_count}</td>
<td>${frappe.format(b.rate || 0, { fieldtype: "Currency" })}</td>
<td>${frappe.utils.escape_html(b.description || "-")}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
$wrap.find(".teampro-table-row, .teampro-card").on("click", (e) => {
this.open_bundle_detail($(e.currentTarget).data("bundle"));
});
$wrap.find(".teampro-mtype-back").on("click", () => {
this.menu_type = null;
this.render_bundles(this._last_bundle_rows || []);
});
}

bundle_card_html(b) {
return `
<div class="teampro-card" data-bundle="${b.name}">
<div class="teampro-card-img">${b.item_image ? this.item_thumb(b.item_name, b.item_image, "Menu") : this.menu_mono(b.item_name)}</div>
<div class="teampro-card-body">
<strong class="teampro-card-title">${frappe.utils.escape_html(b.item_name)}</strong>
<div class="teampro-card-sub">${b.item_count} item${b.item_count === 1 ? "" : "s"}</div>
<div class="teampro-card-meta">
<span class="teampro-card-rate">${frappe.format(b.rate || 0, { fieldtype: "Currency" })}</span>
</div>
</div>
</div>`;
}

open_bundle_detail(bundle) {
const $shell = this.page.find(".teampro-shell");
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
const $drawer = this.page.find(".teampro-shell").find(".teampro-drawer");
$drawer.html(`
<div class="teampro-drawer-header">
<div class="teampro-drawer-head-main">
<div class="teampro-drawer-icon teampro-img-editable" title="Click to change image">${d.image ? this.item_thumb(d.item_name, d.image, "Menu") : this.menu_mono(d.item_name)}</div>
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(d.item_name)}</div>
<div class="teampro-drawer-subtitle">${d.new_item_code} &middot; ${frappe.format(d.rate || 0, { fieldtype: "Currency" })}</div>
</div>
</div>
<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
</div>
<div class="teampro-drawer-body">
${d.description ? `<div class="teampro-drawer-section"><div class="teampro-drawer-section-title"><i class="fa fa-info-circle"></i> Description</div><p style="font-size:12.5px; color:#555; margin:0;">${frappe.utils.escape_html(d.description)}</p></div>` : ""}
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-cutlery"></i> Dishes in this Menu</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Dish</th><th class="teampro-num">Qty</th></tr></thead>
<tbody>
${d.items.map((i) => `
<tr>
<td>${frappe.utils.escape_html(i.item_code)}${i.description ? `<div class="teampro-table-subtext">${frappe.utils.escape_html(i.description)}</div>` : ""}</td>
<td class="teampro-num">${i.qty}</td>
</tr>
`).join("")}
</tbody>
</table>
</div>
<button class="btn btn-sm teampro-btn-primary teampro-edit-bundle-btn"><i class="fa fa-external-link"></i> Open Record</button>
</div>
`);
$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-edit-bundle-btn").on("click", () => frappe.set_route("Form", "Product Bundle", d.name));
$drawer.find(".teampro-img-editable").on("click", () => {
this.pick_item_image(d.new_item_code, () => {
this.open_bundle_detail(d.name);
this.fetch_list();
});
});
}

bind_row_open($wrap) {
$wrap.find(".teampro-table-row, .teampro-card").on("click", (e) => {
const name = $(e.currentTarget).data("name");
if (name) this.open_item_detail(name);
});
}

open_item_detail(item) {
const $shell = this.page.find(".teampro-shell");
const $overlay = $shell.find(".teampro-drawer-overlay");
const $drawer = $shell.find(".teampro-drawer");

$drawer.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div></div>`);
$overlay.fadeIn(120);
$drawer.fadeIn(120);
$overlay.off("click").on("click", () => this.close_drawer());

frappe.call({
method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_item_detail",
args: { item },
callback: (r) => {
if (r.message) this.render_item_drawer(r.message);
},
error: () => {
$drawer.html(`<div class="teampro-recent-empty" style="padding:60px 20px;">Couldn't load item details.</div>`);
},
});
}

render_item_drawer(d) {
const $drawer = this.page.find(".teampro-shell").find(".teampro-drawer");
const meta = {
"Raw Material": { icon: "fa-shopping-basket", accent: "#2a9d8f" },
"Dish": { icon: "fa-spoon", accent: "#4f7cac" },
"Menu": { icon: "fa-cutlery", accent: "#f4a261" },
}[d.item_group] || { icon: "fa-cube", accent: "#64748b" };

const status_badge = d.disabled
? `<span class="teampro-status-badge" style="background:#e63946;">Disabled</span>`
: `<span class="teampro-status-badge" style="background:${meta.accent};">${frappe.utils.escape_html(d.item_group)}</span>`;

const recipes_html = d.recipes.length ? `
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-book"></i> Recipes</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>BOM</th><th class="teampro-num">Makes</th><th class="teampro-num">Cost</th><th>Status</th></tr></thead>
<tbody>
${d.recipes.map((b) => `
<tr class="teampro-link-row" data-bom="${b.name}">
<td><strong>${b.name}</strong></td>
<td class="teampro-num">${b.quantity} ${frappe.utils.escape_html(b.uom || "")}</td>
<td class="teampro-num">${frappe.format(b.total_cost || 0, { fieldtype: "Currency" })}</td>
<td>${b.docstatus === 0
? `<span class="teampro-status-badge" style="background:#999;">Draft</span>`
: b.is_active
? `<span class="teampro-status-badge" style="background:#2a9d8f;">Active</span>`
: `<span class="teampro-status-badge" style="background:#999;">Inactive</span>`}</td>
</tr>`).join("")}
</tbody>
</table>
</div>` : "";

const used_in_html = d.used_in_recipes.length ? `
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-book"></i> Used in Recipes</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Recipe</th><th>Dish</th><th class="teampro-num">Qty</th></tr></thead>
<tbody>
${d.used_in_recipes.map((b) => `
<tr class="teampro-link-row" data-bom="${b.name}">
<td><strong>${b.name}</strong></td>
<td>${frappe.utils.escape_html(b.item_name || b.item)}</td>
<td class="teampro-num">${b.qty} ${frappe.utils.escape_html(b.uom || "")}</td>
</tr>`).join("")}
</tbody>
</table>
</div>` : "";

const menus_html = d.in_menus.length ? `
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-cutlery"></i> In Menus</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Menu</th><th class="teampro-num">Qty</th></tr></thead>
<tbody>
${d.in_menus.map((m) => `
<tr class="teampro-link-row" data-bundle="${m.name}">
<td><strong>${frappe.utils.escape_html(m.item_name || m.new_item_code)}</strong><div class="teampro-table-subtext">${m.name}</div></td>
<td class="teampro-num">${m.qty}</td>
</tr>`).join("")}
</tbody>
</table>
</div>` : "";

const stock_html = d.is_stock_item && d.stock_by_warehouse && d.stock_by_warehouse.length ? `
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-building-o"></i> Stock by Warehouse</div>
<table class="teampro-table teampro-table-compact">
<thead><tr><th>Warehouse</th><th class="teampro-num">Qty</th><th class="teampro-num">UOM</th></tr></thead>
<tbody>
${d.stock_by_warehouse.map((w) => `
<tr>
<td><strong>${frappe.utils.escape_html(w.warehouse_name || w.warehouse)}</strong><div class="teampro-table-subtext">${frappe.utils.escape_html(w.warehouse)}</div></td>
<td class="teampro-num">${w.actual_qty}</td>
<td class="teampro-num">${frappe.utils.escape_html(d.stock_uom || "")}</td>
</tr>`).join("")}
</tbody>
</table>
</div>` : "";

const empty_html = !d.recipes.length && !d.used_in_recipes.length && !d.in_menus.length && !d.description && !(d.stock_by_warehouse || []).length
? `<div class="teampro-drawer-section"><p style="font-size:12px;color:#94a3b8;margin:0;text-align:center;">No recipes, menus or extra details yet.</p></div>` : "";

$drawer.html(`
<div class="teampro-drawer-header">
<div class="teampro-drawer-head-main">
<div class="teampro-drawer-icon teampro-img-editable" title="Click to change image">${d.item_group === "Menu" && !d.image ? this.menu_mono(d.item_name) : this.item_thumb(d.item_name, d.image, d.item_group)}</div>
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(d.item_name)}</div>
<div class="teampro-drawer-subtitle">${d.name} &middot; ${status_badge}</div>
</div>
</div>
<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
</div>
<div class="teampro-drawer-body">
<div class="teampro-drawer-stats">
<div><span>Rate</span><strong>${frappe.format(d.standard_rate || 0, { fieldtype: "Currency" })}</strong></div>
<div><span>UOM</span><strong>${frappe.utils.escape_html(d.stock_uom || "-")}</strong></div>
<div><span>Stock Qty</span><strong>${d.is_stock_item ? d.actual_qty : "Non-stock"}</strong></div>
</div>
${stock_html}
${d.description ? `<div class="teampro-drawer-section"><div class="teampro-drawer-section-title"><i class="fa fa-align-left"></i> Description</div><p style="font-size:12.5px; color:#555; margin:0;">${frappe.utils.escape_html(d.description)}</p></div>` : ""}
${recipes_html}
${used_in_html}
${menus_html}
${empty_html}
<button class="btn btn-sm teampro-btn-primary teampro-edit-item-btn"><i class="fa fa-external-link"></i> Open Record</button>
</div>
`);

$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-edit-item-btn").on("click", () => frappe.set_route("Form", "Item", d.name));
$drawer.find(".teampro-img-editable").on("click", () => {
this.pick_item_image(d.name, () => {
this.open_item_detail(d.name);
this.fetch_list();
});
});
$drawer.find(".teampro-link-row[data-bom]").on("click", (e) => {
this.open_bom_detail($(e.currentTarget).data("bom"));
});
$drawer.find(".teampro-link-row[data-bundle]").on("click", (e) => {
this.open_bundle_detail($(e.currentTarget).data("bundle"));
});
}

qe_config() {
return {
raw: {
method: "create_raw_material",
icon: "fa-shopping-basket",
accent: "#2a9d8f",
side_label: "MENU SETUP &middot; ITEMS",
title: "New Raw Material",
subtitle: "Add a raw material item to your inventory",
group_badge: "Raw Material",
code_prefix: "RM-",
save_label: "Create Raw Material",
success_noun: "Raw Material",
uploads_image: 1,
pv: { name: "item_name", code: "item_code", code_hint: "RM-..." },
fields: [
{ name: "item_name", label: "Item Name", icon: "fa-tag", reqd: 1, placeholder: "e.g. Atta" },
{ name: "item_code", label: "Item Code", icon: "fa-barcode", reqd: 1, placeholder: "RM-Atta" },
{ name: "stock_uom", label: "UOM", icon: "fa-balance-scale", reqd: 1, type: "uom" },
{ name: "standard_rate", label: "Standard Rate", icon: "fa-inr", type: "number", placeholder: "0.00" },
{ name: "__image", label: "Photo", icon: "fa-image", type: "image" },
{ name: "description", label: "Description", icon: "fa-align-left", type: "textarea", placeholder: "Optional description" },
],
},
dishes: {
method: "create_dish",
icon: "fa-spoon",
accent: "#4f7cac",
side_label: "MENU SETUP &middot; ITEMS",
title: "New Dish",
subtitle: "Add a dish you prepare and sell",
group_badge: "Dish",
code_prefix: "DISH-",
save_label: "Create Dish",
success_noun: "Dish",
uploads_image: 1,
pv: { name: "item_name", code: "item_code", code_hint: "DISH-..." },
fields: [
{ name: "item_name", label: "Dish Name", icon: "fa-tag", reqd: 1, placeholder: "e.g. Channa Masala" },
{ name: "item_code", label: "Item Code", icon: "fa-barcode", reqd: 1, placeholder: "DISH-Channa-Masala" },
{ name: "stock_uom", label: "UOM", icon: "fa-balance-scale", reqd: 1, type: "uom" },
{ name: "standard_rate", label: "Selling Rate", icon: "fa-inr", type: "number", placeholder: "0.00" },
{ name: "__image", label: "Photo", icon: "fa-image", type: "image" },
{ name: "description", label: "Description", icon: "fa-align-left", type: "textarea", placeholder: "Optional description" },
],
},
boms: {
method: "create_recipe",
icon: "fa-book",
accent: "#7c3aed",
side_label: "MENU SETUP &middot; RECIPES",
title: "New Recipe",
subtitle: "Define the raw materials that make a dish",
group_badge: "Recipe",
save_label: "Create Recipe",
success_noun: "Recipe",
pv: { name: "item", code: "item", code_hint: "BOM-..." },
fields: [
{ name: "item", label: "Dish", icon: "fa-spoon", reqd: 1, type: "link", item_group: "Dish", placeholder: "Search dishes..." },
{ name: "quantity", label: "Makes (Qty)", icon: "fa-sort-numeric-asc", reqd: 1, type: "number", placeholder: "1", default_value: "1" },
],
grid: { title: "Ingredients", icon: "fa-shopping-basket", add_label: "Add Ingredient", item_group: "Raw Material", placeholder: "Search raw materials..." },
},
bundles: {
method: "create_menu",
icon: "fa-cutlery",
accent: "#f4a261",
side_label: "MENU SETUP &middot; MENUS",
title: "New Menu / Bundle",
subtitle: "Bundle dishes into a sellable menu",
group_badge: "Menu",
code_prefix: "MENU-",
save_label: "Create Menu",
success_noun: "Menu",
uploads_image: 1,
pv: { name: "item_name", code: "item_code", code_hint: "MENU-..." },
fields: [
{ name: "item_name", label: "Menu Name", icon: "fa-tag", reqd: 1, placeholder: "e.g. Lunch Combo" },
{ name: "item_code", label: "Item Code", icon: "fa-barcode", reqd: 1, placeholder: "MENU-Lunch-Combo" },
{ name: "standard_rate", label: "Menu Rate", icon: "fa-inr", type: "number", placeholder: "0.00" },
{ name: "__image", label: "Photo", icon: "fa-image", type: "image" },
{ name: "description", label: "Description", icon: "fa-align-left", type: "textarea", placeholder: "What's included" },
],
grid: { title: "Dishes in this Menu", icon: "fa-spoon", add_label: "Add Dish", item_group: "Dish", placeholder: "Search dishes..." },
},
}[this.active_tab];
}

qe_field_html(f) {
const label = `<label><i class="fa ${f.icon}"></i> ${f.label} ${f.reqd ? '<span class="teampro-qe-req">*</span>' : ""}</label>`;
let input;
if (f.type === "textarea") {
input = `<textarea class="teampro-qe-input teampro-qe-textarea" data-field="${f.name}" rows="2" placeholder="${f.placeholder || ""}"></textarea>`;
} else if (f.type === "uom") {
input = `<select class="teampro-qe-input" data-field="${f.name}"><option value="">Loading...</option></select><div class="teampro-qe-chips"></div>`;
} else if (f.type === "link") {
input = `<input type="text" class="teampro-qe-input teampro-qe-combo" data-field="${f.name}" placeholder="${f.placeholder || ""}" autocomplete="off" />`;
} else if (f.type === "number") {
input = `<input type="number" min="0" step="any" class="teampro-qe-input" data-field="${f.name}" placeholder="${f.placeholder || ""}" ${f.default_value ? `value="${f.default_value}"` : ""} />`;
} else if (f.type === "image") {
input = `
<div class="teampro-qe-imgpick">
<div class="teampro-qe-imgpick-thumb"><i class="fa fa-cloud-upload"></i></div>
<div class="teampro-qe-imgpick-info">
<button type="button" class="btn btn-xs teampro-qe-imgbtn">Choose image</button>
<div class="teampro-qe-imgname">No file &middot; auto photo if empty</div>
</div>
<input type="file" accept="image/*" data-field="${f.name}" style="display:none" />
</div>`;
} else {
input = `<input type="text" class="teampro-qe-input" data-field="${f.name}" placeholder="${f.placeholder || ""}" />`;
}
return `<div class="teampro-qe-field" data-fname="${f.name}">${label}${input}</div>`;
}

qe_grid_html(grid) {
return `
<div class="teampro-qe-field" data-fname="__grid">
<label><i class="fa ${grid.icon}"></i> ${grid.title} <span class="teampro-qe-req">*</span></label>
<div class="teampro-qe-grid">
<div class="teampro-qe-grid-rows"></div>
<button type="button" class="teampro-qe-addrow"><i class="fa fa-plus"></i> ${grid.add_label}</button>
</div>
</div>`;
}

open_quick_entry() {
const cfg = this.qe_config();
if (!cfg) return;

const $shell = this.page.find(".teampro-shell");
$shell.find(".teampro-qe-overlay, .teampro-qe-modal").remove();

const $overlay = $(`<div class="teampro-qe-overlay"></div>`);
const $modal = $(`
<div class="teampro-qe-modal">
<div class="teampro-qe-close"><i class="fa fa-times"></i></div>
<div class="teampro-qe-side">
<div class="teampro-qe-side-label">${cfg.side_label}</div>
<div class="teampro-qe-side-icon" style="background:${cfg.accent}26;color:${cfg.accent};"><i class="fa ${cfg.icon}"></i></div>
<div class="teampro-qe-side-title">${cfg.title}</div>
<div class="teampro-qe-side-sub">${cfg.subtitle}</div>
<div class="teampro-qe-pv">
<div class="teampro-qe-pv-top">
<div class="teampro-qe-pv-avatar" style="background:${cfg.accent};"><i class="fa ${cfg.icon}"></i></div>
<div>
<div class="teampro-qe-pv-name">Untitled</div>
<div class="teampro-qe-pv-code">${cfg.pv.code_hint || "-"}</div>
</div>
</div>
<div class="teampro-qe-pv-badges">
<span class="teampro-qe-pv-badge group" style="background:${cfg.accent};">${cfg.group_badge}</span>
<span class="teampro-qe-pv-badge teampro-qe-pv-uom" style="display:none"></span>
<span class="teampro-qe-pv-badge teampro-qe-pv-rate" style="display:none"></span>
</div>
</div>
<div class="teampro-qe-side-hint"><i class="fa fa-keyboard-o"></i> Enter to save &middot; Esc to close</div>
</div>
<div class="teampro-qe-main">
<div class="teampro-qe-body">
${cfg.fields.map((f) => this.qe_field_html(f)).join("")}
${cfg.grid ? this.qe_grid_html(cfg.grid) : ""}
<div class="teampro-qe-error" style="display:none;"></div>
</div>
<div class="teampro-qe-foot">
<span class="teampro-qe-req-note"><span class="teampro-qe-req">*</span> Required</span>
<button class="btn btn-sm teampro-qe-cancel">Cancel</button>
<button class="btn btn-sm teampro-btn-primary teampro-qe-save"><i class="fa fa-check"></i> ${cfg.save_label}</button>
</div>
</div>
</div>
`);
$shell.append($overlay, $modal);

const close = () => this.close_quick_entry();
$overlay.on("click", close);
$modal.find(".teampro-qe-close, .teampro-qe-cancel").on("click", close);
$(document).off("keydown.teampro_qe").on("keydown.teampro_qe", (e) => {
if (e.key === "Escape") close();
});

const $pv_name = $modal.find(".teampro-qe-pv-name");
const $pv_code = $modal.find(".teampro-qe-pv-code");
const $pv_uom = $modal.find(".teampro-qe-pv-uom");
const $pv_rate = $modal.find(".teampro-qe-pv-rate");
const $pv_avatar = $modal.find(".teampro-qe-pv-avatar");
const clear_error = ($el) => $el.closest(".teampro-qe-field").removeClass("has-error");

this._qe_options = {};
this._qe_file = null;
this._qe_uploaded_img = false;

const $imgfile = $modal.find('input[type="file"][data-field="__image"]');
$modal.find(".teampro-qe-imgbtn, .teampro-qe-imgpick-thumb").on("click", () => $imgfile.trigger("click"));
$imgfile.on("change", () => {
const file = $imgfile[0].files && $imgfile[0].files[0];
if (!file) return;
this._qe_file = file;
this._qe_uploaded_img = true;
const url = URL.createObjectURL(file);
$modal.find(".teampro-qe-imgpick-thumb").html(`<img src="${url}" alt="">`).addClass("has-img");
$modal.find(".teampro-qe-imgname").text(file.name);
$pv_avatar.html(`<img src="${url}" alt="">`).addClass("has-img");
});

cfg.fields.forEach((f) => {
const $input = $modal.find(`[data-field="${f.name}"]`);
if (f.type === "uom") {
this.load_uom_options($modal, $input, $pv_uom);
$input.on("change", () => {
clear_error($input);
const u = $input.val();
$modal.find(".teampro-qe-chip").removeClass("active");
$modal.find(`.teampro-qe-chip[data-uom="${CSS.escape(u)}"]`).addClass("active");
u ? $pv_uom.text(u).show() : $pv_uom.hide();
});
return;
}
if (f.type === "link") return;
$input.on("input", () => {
clear_error($input);
const v = ($input.val() || "").trim();
if (f.name === cfg.pv.name) {
$pv_name.text(v || "Untitled");
clearTimeout(this._pv_timer);
if (!this._qe_uploaded_img) {
if (!v) $pv_avatar.html(`<i class="fa ${cfg.icon}"></i>`);
else this._pv_timer = setTimeout(() => $pv_avatar.html(cfg.group_badge === "Menu" ? this.menu_mono(v) : this.item_thumb(v, null, cfg.group_badge)), 600);
}
}
if (f.name === cfg.pv.code) $pv_code.text(v || cfg.pv.code_hint || "-");
if (f.name === "standard_rate") {
const n = parseFloat(v);
isNaN(n) ? $pv_rate.hide() : $pv_rate.text(frappe.format(n, { fieldtype: "Currency" })).show();
}
if (f.name === "quantity") {
v ? $pv_uom.text(`Makes ${v}`).show() : $pv_uom.hide();
}
});
$input.trigger("input");
});

if (cfg.code_prefix) {
const $name = $modal.find('[data-field="item_name"]');
const $code = $modal.find('[data-field="item_code"]');
let code_touched = false;
$code.on("input", () => { code_touched = true; });
$name.on("input", () => {
if (!code_touched) {
const n = $name.val().trim();
const code = n ? cfg.code_prefix + n.replace(/\s+/g, "-") : "";
$code.val(code);
$pv_code.text(code || cfg.pv.code_hint || "-");
clear_error($code);
}
});
}

const groups = new Set();
cfg.fields.forEach((f) => f.type === "link" && groups.add(f.item_group));
if (cfg.grid) groups.add(cfg.grid.item_group);
Promise.all([...groups].map((g) => this.load_item_options(g))).then(() => {
cfg.fields.filter((f) => f.type === "link").forEach((f) => {
const $input = $modal.find(`[data-field="${f.name}"]`);
this.qe_combo($input, f.item_group, (value, label) => {
clear_error($input);
if (f.name === cfg.pv.name) {
$pv_name.text(label || "Untitled");
clearTimeout(this._pv_timer);
if (!this._qe_uploaded_img) {
$pv_avatar.html(label ? (cfg.group_badge === "Menu" ? this.menu_mono(label) : this.item_thumb(label, null, cfg.group_badge)) : `<i class="fa ${cfg.icon}"></i>`);
}
}
if (f.name === cfg.pv.code) $pv_code.text(value || cfg.pv.code_hint || "-");
});
});
if (cfg.grid) {
$modal.find(".teampro-qe-addrow").on("click", () => this.add_qe_row($modal, cfg));
this.add_qe_row($modal, cfg);
}
});

$modal.find(".teampro-qe-input").on("keydown", (e) => {
if (e.key === "Enter" && e.target.tagName === "INPUT" && !$(e.target).hasClass("teampro-qe-combo")) {
e.preventDefault();
$modal.find(".teampro-qe-save").trigger("click");
}
});

$modal.find(".teampro-qe-save").on("click", () => this.save_quick_entry($modal, cfg));
$modal.find('[data-field]').first().trigger("focus");
}

load_item_options(group) {
return new Promise((resolve) => {
if (this._qe_options[group]) return resolve();
frappe.call({
method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_item_options",
args: { item_group: group },
callback: (r) => { this._qe_options[group] = r.message || []; resolve(); },
error: () => { this._qe_options[group] = []; resolve(); },
});
});
}

qe_combo($input, item_group, on_select) {
const options = this._qe_options[item_group] || [];
const aw = new Awesomplete($input[0], {
list: options.map((o) => ({ label: o.item_name || o.name, value: o.name })),
minChars: 0,
maxItems: 10,
autoFirst: true,
sort: false,
filter: (text, input) =>
(`${text.label} ${text.value}`).toLowerCase().includes((input || "").trim().toLowerCase()),
item: (text) => {
const li = document.createElement("li");
li.innerHTML = `<span>${frappe.utils.escape_html(text.label)}</span><span class="teampro-qe-combo-code">${frappe.utils.escape_html(text.value)}</span>`;
return li;
},
});
$input.on("focus", () => aw.evaluate());
$input.on("awesomplete-selectcomplete", (e) => {
$input.data("value", e.text.value);
if (on_select) on_select(e.text.value, e.text.label);
});
$input.on("input", () => {
$input.removeData("value");
$input.closest(".teampro-qe-field").removeClass("has-error");
});
}

resolve_combo($input, item_group) {
const options = this._qe_options[item_group] || [];
const typed = ($input.val() || "").trim();
const stored = $input.data("value");
if (stored) {
const opt = options.find((o) => o.name === stored);
if (opt && (opt.item_name || opt.name) === typed) return stored;
}
if (!typed) return null;
const exact = options.find((o) => o.name === typed || (o.item_name || "") === typed);
return exact ? exact.name : null;
}

add_qe_row($modal, cfg) {
const $row = $(`
<div class="teampro-qe-row">
<input type="text" class="teampro-qe-input teampro-qe-combo" placeholder="${cfg.grid.placeholder}" autocomplete="off" />
<input type="number" min="0" step="any" class="teampro-qe-input teampro-qe-qty" placeholder="Qty" />
<span class="teampro-qe-row-uom"></span>
<button type="button" class="teampro-qe-row-del"><i class="fa fa-times"></i></button>
</div>`);
$modal.find(".teampro-qe-grid-rows").append($row);
const $combo = $row.find(".teampro-qe-combo");
this.qe_combo($combo, cfg.grid.item_group, (value) => {
const opt = (this._qe_options[cfg.grid.item_group] || []).find((o) => o.name === value);
$row.find(".teampro-qe-row-uom").text(opt && opt.stock_uom ? opt.stock_uom : "");
$row.removeClass("row-error");
});
$row.find(".teampro-qe-qty").on("input", () => $row.removeClass("row-error"));
$row.find(".teampro-qe-row-del").on("click", () => $row.remove());
}

load_uom_options($modal, $sel) {
frappe.call({
method: "delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.get_uoms",
callback: (r) => {
const uoms = r.message || [];
$sel.empty().append(`<option value="">Select UOM</option>`);
uoms.forEach((u) => {
$sel.append(`<option value="${frappe.utils.escape_html(u)}">${frappe.utils.escape_html(u)}</option>`);
});

const preferred = ["Kilogram", "Gram", "Litre", "Millilitre", "Nos", "Packet", "Box", "Unit"];
const $chips = $modal.find(".teampro-qe-chips").empty();
preferred.filter((u) => uoms.includes(u)).slice(0, 6).forEach((u) => {
$chips.append(`<button type="button" class="teampro-qe-chip" data-uom="${frappe.utils.escape_html(u)}">${frappe.utils.escape_html(u)}</button>`);
});
$chips.find(".teampro-qe-chip").on("click", function () {
$sel.val($(this).data("uom")).trigger("change");
});
},
error: () => {
$sel.empty().append(`<option value="">Couldn't load UOMs</option>`);
},
});
}

save_quick_entry($modal, cfg) {
const $err = $modal.find(".teampro-qe-error").hide();
$modal.find(".teampro-qe-field").removeClass("has-error");
$modal.find(".teampro-qe-row").removeClass("row-error");
const mark = (f) => $modal.find(`[data-field="${f}"]`).closest(".teampro-qe-field").addClass("has-error");

const data = {};
const missing = [];
cfg.fields.forEach((f) => {
if (f.type === "image") return;
let v;
if (f.type === "link") {
v = this.resolve_combo($modal.find(`[data-field="${f.name}"]`), f.item_group);
} else {
v = (($modal.find(`[data-field="${f.name}"]`).val() || "") + "").trim();
}
data[f.name] = v;
if (f.reqd && !v) { missing.push(f.label); mark(f.name); }
});

const items = [];
if (cfg.grid) {
let grid_error = false;
$modal.find(".teampro-qe-row").each((i, el) => {
const $r = $(el);
const code = this.resolve_combo($r.find(".teampro-qe-combo"), cfg.grid.item_group);
const qty = ($r.find(".teampro-qe-qty").val() || "").trim();
const typed = ($r.find(".teampro-qe-combo").val() || "").trim();
if (!code && !typed && !qty) return;
if (!code || !qty || parseFloat(qty) <= 0) { $r.addClass("row-error"); grid_error = true; return; }
items.push({ item_code: code, qty: parseFloat(qty) });
});
if (grid_error) {
missing.push(`${cfg.grid.title}: check highlighted rows`);
$modal.find('[data-fname="__grid"]').addClass("has-error");
} else if (!items.length) {
missing.push(cfg.grid.title);
$modal.find('[data-fname="__grid"]').addClass("has-error");
}
}

if (missing.length) {
$err.html(`<i class="fa fa-exclamation-circle"></i> Please fill: ${missing.join(", ")}`).show();
return;
}

const args = Object.assign({}, data);
if (cfg.grid) args.items = items;

const $btn = $modal.find(".teampro-qe-save").prop("disabled", true);
$btn.html(`<i class="fa fa-spinner fa-spin"></i> Creating...`);
frappe.call({
method: `delite.delite.page.menu_setup_dashboard.menu_setup_dashboard.${cfg.method}`,
args,
callback: (r) => {
if (!r.message) return;
const finish = () => {
this.close_quick_entry();
frappe.show_alert(
{ message: __("{0} {1} created", [cfg.success_noun, String(r.message.item_name || r.message.name || "").bold()]), indicator: "green" },
5
);
this.load_kpis();
this.fetch_list();
};
const img_target = cfg.uploads_image && (r.message.item_code || r.message.name);
if (this._qe_file && img_target) {
$btn.html(`<i class="fa fa-spinner fa-spin"></i> Uploading photo...`);
this.upload_item_image(img_target, this._qe_file).then(finish, finish);
} else {
finish();
}
},
error: () => {
$btn.prop("disabled", false).html(`<i class="fa fa-check"></i> ${cfg.save_label}`);
$err.text("Couldn't save. Please try again.").show();
},
});
}

upload_item_image(item_code, file) {
const fd = new FormData();
fd.append("file", file, file.name);
fd.append("is_private", 0);
fd.append("doctype", "Item");
fd.append("docname", item_code);
fd.append("fieldname", "image");
return fetch("/api/method/upload_file", {
method: "POST",
headers: { "X-Frappe-CSRF-Token": frappe.csrf_token },
body: fd,
}).then((r) => r.json()).then((r) => {
const url = r.message && r.message.file_url;
if (!url) return null;
return new Promise((resolve) => {
frappe.call({
method: "frappe.client.set_value",
args: { doctype: "Item", name: item_code, fieldname: "image", value: url },
callback: () => resolve(url),
error: () => resolve(null),
});
});
});
}

pick_item_image(item_code, on_done) {
const $input = $('<input type="file" accept="image/*" style="display:none">');
this.page.find(".teampro-shell").append($input);
$input.on("change", () => {
const file = $input[0].files && $input[0].files[0];
$input.remove();
if (!file) return;
frappe.show_alert({ message: __("Uploading photo..."), indicator: "blue" }, 3);
this.upload_item_image(item_code, file).then((url) => {
if (url) {
frappe.show_alert({ message: __("Photo updated"), indicator: "green" }, 4);
if (on_done) on_done(url);
} else {
frappe.show_alert({ message: __("Upload failed"), indicator: "red" }, 4);
}
});
});
$input.trigger("click");
}

close_quick_entry() {
$(document).off("keydown.teampro_qe");
this.page.find(".teampro-qe-overlay, .teampro-qe-modal").remove();
}

close_drawer() {
const $shell = this.page.find(".teampro-shell");
$shell.find(".teampro-drawer-overlay").fadeOut(120);
$shell.find(".teampro-drawer").fadeOut(120);
}
};
