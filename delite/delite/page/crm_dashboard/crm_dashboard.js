frappe.pages["crm-dashboard"].on_page_load = function (wrapper) {
var page = frappe.ui.make_app_page({
parent: wrapper,
title: __("TEAMPRO CRM"),
single_column: true,
});

new TeamproCRM(wrapper);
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

TeamproCRM = class TeamproCRM {
constructor(wrapper) {
this.wrapper = $(wrapper);
this.page = this.wrapper.find(".layout-main-section");
this.active_tab = "leads";
this.search = "";
this.status_filter = "All";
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
<p style="margin-top: 16px; color: #888;">Loading TEAMPRO CRM...</p>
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
if (window._teampro_crm_cleanup_bound) return;
window._teampro_crm_cleanup_bound = true;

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

$(window).on("popstate", () => {
setTimeout(apply, 100);
});

apply();
}

get_sidebar_html() {
return `
<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
<nav class="teampro-nav">
${window.TeamproNavItems.map((item) => `
<div class="teampro-nav-item ${item.label === "CRM" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
<div class="teampro-title">CRM & Customers</div>
<div class="teampro-subtitle">Leads, opportunities and customers in one place</div>
</div>
<div class="teampro-topbar-right">
<div class="teampro-date-range">
<div class="teampro-date-field">
<label>From Date</label>
<input type="date" class="teampro-date-input teampro-date-from" value="${this.from_date || ''}" />
</div>
<div class="teampro-date-field">
<label>To Date</label>
<input type="date" class="teampro-date-input teampro-date-to" value="${this.to_date || ''}" />
</div>
</div>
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
this.page.find(".teampro-nav-item[data-route]").on("click", function () {
const route = JSON.parse($(this).attr("data-route"));
frappe.set_route(...route);
});
this.page.find(".teampro-profile").on("click", () => {
frappe.set_route("Form", "User", frappe.session.user);
});
this.init_datepickers();
}

init_datepickers() {
		const $from = this.page.find(".teampro-date-from");
		const $to = this.page.find(".teampro-date-to");
		if (!$from.length) return;
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_kpis(); this.fetch_list(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_kpis(); this.fetch_list(); });

		const today = frappe.datetime.get_today();
		frappe.db.get_list("Fiscal Year", {
			filters: {
				year_start_date: ["<=", today],
				year_end_date: [">=", today]
			},
			fields: ["year_start_date"],
			limit: 1
		}).then((r) => {
			const fy = r && r[0];
			this.from_date = fy ? fy.year_start_date : today;
			this.to_date = today;
			$from.val(this.from_date);
			$to.val(this.to_date).trigger("change");
		});
	}

load_kpis() {
frappe.call({
method: "delite.delite.page.crm_dashboard.crm_dashboard.get_dashboard_data",
args: { from_date: this.from_date, to_date: this.to_date },
callback: (r) => {
if (r.message) {
this.page.find(".teampro-content > .teampro-loading").remove();
this.render_kpis(r.message.kpis);
}
},
error: () => {
this.page.find(".teampro-content > .teampro-loading").remove();
},
});
}

render_kpis(k) {
const cards = [
{ label: "Total Leads", data: k.total_leads, icon: "fa-user-plus", color: "#7c3aed", route: "Lead", filters: this.from_date || this.to_date ? {"creation": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {} },
{ label: "New Leads", data: k.new_leads, icon: "fa-star-o", color: "#f4a261", route: "Lead", filters: {"creation": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : this.to_date ? ["<=", this.to_date] : [">=", frappe.datetime.month_start()]} },
{ label: "Opportunities", data: k.opportunities, icon: "fa-bullseye", color: "#4f7cac", route: "Opportunity", filters: {"status": ["not in", ["Lost", "Closed"]], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Quotations", data: k.quotations, icon: "fa-file-text-o", color: "#7c3aed", route: "Quotation", filters: {"status": ["not in", ["Lost", "Cancelled"]], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Customers", data: k.customers, icon: "fa-users", color: "#2a9d8f", route: "Customer", filters: {"disabled": 0, ...(this.from_date || this.to_date ? {"creation": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Conversion Rate", data: k.conversion_rate, icon: "fa-line-chart", color: "#e63946", suffix: "%", route: "Lead", filters: {"status": "Converted", "creation": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : this.to_date ? ["<=", this.to_date] : [">=", frappe.datetime.month_start()]} },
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
<div class="teampro-kpi-value">${c.data.value}${c.suffix || ""}</div>
${this.fmt_trend(c.data.trend, c.data.trend_label)}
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

	fmt_trend(trend, label) {
if (!trend) {
return `<div class="teampro-kpi-trend teampro-trend-flat"><i class="fa fa-minus"></i> ${label}</div>`;
}
const positive = trend > 0;
const cls = positive ? "teampro-trend-up" : "teampro-trend-down";
const icon = positive ? "fa-arrow-up" : "fa-arrow-down";
return `<div class="teampro-kpi-trend ${cls}"><i class="fa ${icon}"></i> ${Math.abs(trend)}${typeof trend === "number" && label.includes("month") ? "%" : ""} ${label}</div>`;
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
{ key: "leads", label: "Leads", icon: "fa-user-plus" },
{ key: "opportunities", label: "Opportunities", icon: "fa-bullseye" },
{ key: "quotations", label: "Quotations", icon: "fa-file-text-o" },
{ key: "customers", label: "Customers", icon: "fa-users" },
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

$content.on("click", ".teampro-crm-tab", (e) => {
this.active_tab = $(e.currentTarget).data("tab");
this.search = "";
$content.find(".teampro-crm-tab").removeClass("active");
$(e.currentTarget).addClass("active");
$content.find(".teampro-crm-search-input, .teampro-search-input").val("");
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

$content.on("click", ".teampro-new-btn", () => {
		const doctype_map = { customers: "Customer", opportunities: "Opportunity", quotations: "Quotation", leads: "Lead" };
		const doctype = doctype_map[this.active_tab];
		frappe.new_doc(doctype, {
			onload: () => {},
		});
		// Watch for when the user returns to this page after creating/saving
		const check_return = setInterval(() => {
			if (frappe.get_route_str() === "crm-dashboard") {
				clearInterval(check_return);
				this.load_kpis();
				this.fetch_list();
			}
		}, 500);
	});
}

	fetch_list() {
const $wrap = this.page.find(".teampro-crm-list-wrap");
$wrap.html(`<div class="teampro-loading" style="padding: 60px 0;"><div class="teampro-spinner"></div></div>`);

const method_map = {
customers: "get_customers",
opportunities: "get_opportunities",
quotations: "get_quotations",
leads: "get_leads",
};
const args = { search: this.search, from_date: this.from_date, to_date: this.to_date };

frappe.call({
method: `delite.delite.page.crm_dashboard.crm_dashboard.${method_map[this.active_tab]}`,
args,
callback: (r) => {
if (!r.message) return;
if (this.active_tab === "customers") this.render_customers(r.message.rows);
if (this.active_tab === "opportunities") this.render_opportunities(r.message.rows);
if (this.active_tab === "quotations") this.render_quotations(r.message.rows);
if (this.active_tab === "leads") this.render_leads(r.message.rows);
},
error: () => {
$wrap.html(`<div class="teampro-empty">Couldn't load this list. Please try again.</div>`);
},
});
}

render_customers(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-empty">No customers found.</div>`);
return;
}
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr>
<th>Customer Name</th><th>Customer Group</th><th>Phone</th><th>Email</th><th>Status</th><th></th>
</tr>
</thead>
<tbody>
${rows.map((c) => `
<tr class="teampro-table-row" data-customer="${frappe.utils.escape_html(c.name)}">
<td><strong>${frappe.utils.escape_html(c.customer_name)}</strong></td>
<td>${frappe.utils.escape_html(c.customer_group || "-")}</td>
<td>${frappe.utils.escape_html(c.mobile_no || "-")}</td>
<td>${frappe.utils.escape_html(c.email_id || "-")}</td>
<td><span class="teampro-status-badge" style="background:${c.disabled ? "#999" : "#2a9d8f"};">${c.disabled ? "Inactive" : "Active"}</span></td>
<td class="teampro-table-action"><i class="fa fa-chevron-right"></i></td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
$wrap.find(".teampro-table-row").on("click", function () {
		const customer = $(this).data("customer");
		if (customer) frappe.set_route("Form", "Customer", customer);
	});
}

render_opportunities(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-empty">No opportunities found.</div>`);
return;
}
const status_colors = { Open: "#4f7cac", Quotation: "#f4a261", "Converted": "#2a9d8f", Lost: "#e63946", Closed: "#999", Replied: "#7c3aed" };
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Opportunity</th><th>Party</th><th>Amount</th><th>Date</th><th>Status</th></tr>
</thead>
<tbody>
${rows.map((o) => `
<tr class="teampro-table-row" data-doctype="Opportunity" data-name="${o.name}">
<td><strong>${o.name}</strong></td>
<td>${frappe.utils.escape_html(o.customer_name || o.party_name || "-")}</td>
<td>${frappe.format(o.opportunity_amount || 0, { fieldtype: "Currency" })}</td>
<td>${frappe.datetime.str_to_user(o.transaction_date)}</td>
<td><span class="teampro-status-badge" style="background:${status_colors[o.status] || "#999"};">${o.status}</span></td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
this.bind_row_open($wrap);
}

render_quotations(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-empty">No quotations found.</div>`);
return;
}
const status_colors = { Open: "#4f7cac", "Replied": "#7c3aed", "Partially Ordered": "#f4a261", "Ordered": "#2a9d8f", "Lost": "#e63946", Cancelled: "#999" };
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Quotation</th><th>Customer</th><th>Amount</th><th>Date</th><th>Status</th></tr>
</thead>
<tbody>
${rows.map((q) => `
<tr class="teampro-table-row" data-doctype="Quotation" data-name="${q.name}">
<td><strong>${q.name}</strong></td>
<td>${frappe.utils.escape_html(q.customer_name || "-")}</td>
<td>${frappe.format(q.grand_total || 0, { fieldtype: "Currency" })}</td>
<td>${frappe.datetime.str_to_user(q.transaction_date)}</td>
<td><span class="teampro-status-badge" style="background:${status_colors[q.status] || "#999"};">${q.status}</span></td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
this.bind_row_open($wrap);
}

render_leads(rows) {
const $wrap = this.page.find(".teampro-crm-list-wrap");
if (!rows.length) {
$wrap.html(`<div class="teampro-empty">No leads found.</div>`);
return;
}
const status_colors = { Lead: "#4f7cac", Open: "#4f7cac", Interested: "#f4a261", Converted: "#2a9d8f", "Do Not Contact": "#e63946" };
$wrap.html(`
<div class="teampro-section teampro-table-section">
<table class="teampro-table">
<thead>
<tr><th>Lead</th><th>Company</th><th>Phone</th><th>Source</th><th>Status</th></tr>
</thead>
<tbody>
${rows.map((l) => `
<tr class="teampro-table-row" data-doctype="Lead" data-name="${l.name}">
<td><strong>${frappe.utils.escape_html(l.lead_name || l.name)}</strong></td>
<td>${frappe.utils.escape_html(l.company_name || "-")}</td>
<td>${frappe.utils.escape_html(l.mobile_no || "-")}</td>
<td>${frappe.utils.escape_html(l.utm_source || "-")}</td>
<td><span class="teampro-status-badge" style="background:${status_colors[l.status] || "#999"};">${l.status}</span></td>
</tr>
`).join("")}
</tbody>
</table>
</div>
`);
this.bind_row_open($wrap);
}

bind_row_open($wrap) {
$wrap.find(".teampro-table-row").on("click", function (e) {
const doctype = $(e.currentTarget).data("doctype");
const name = $(e.currentTarget).data("name");
if (doctype && name) frappe.set_route("Form", doctype, name);
});
}

open_customer_detail(customer) {
const $overlay = this.page.closest(".teampro-shell").find(".teampro-drawer-overlay");
const $drawer = this.page.closest(".teampro-shell").find(".teampro-drawer");

$drawer.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div></div>`);
$overlay.fadeIn(120);
$drawer.fadeIn(120);

frappe.call({
method: "delite.delite.page.crm_dashboard.crm_dashboard.get_customer_detail",
args: { customer },
callback: (r) => {
if (r.message) this.render_customer_detail(r.message);
},
error: () => {
$drawer.html(`<div class="teampro-empty" style="padding:60px 20px;">Couldn't load customer details.</div>`);
},
});

$overlay.off("click").on("click", () => this.close_drawer());
}

close_drawer() {
const $shell = this.page.closest(".teampro-shell");
$shell.find(".teampro-drawer-overlay").fadeOut(120);
$shell.find(".teampro-drawer").fadeOut(120);
}

render_customer_detail(d) {
const $drawer = this.page.closest(".teampro-shell").find(".teampro-drawer");
const c = d.customer;
const contact = d.contact;

const row_table = (title, icon, rows, cols) => `
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa ${icon}"></i> ${title}</div>
${rows.length ? `
<table class="teampro-table teampro-table-compact">
<thead><tr>${cols.map((c) => `<th>${c.label}</th>`).join("")}</tr></thead>
<tbody>
${rows.map((row) => `
<tr class="teampro-table-row" data-doctype="${row.__doctype}" data-name="${row.name}">
${cols.map((c) => `<td>${c.fmt ? c.fmt(row) : (row[c.field] ?? "-")}</td>`).join("")}
</tr>
`).join("")}
</tbody>
</table>
` : `<div class="teampro-empty">No records yet.</div>`}
</div>
`;

d.orders.forEach((o) => (o.__doctype = "Sales Order"));
d.deliveries.forEach((o) => (o.__doctype = "Delivery Note"));
d.invoices.forEach((o) => (o.__doctype = "Sales Invoice"));
d.payments.forEach((o) => (o.__doctype = "Payment Entry"));

$drawer.html(`
<div class="teampro-drawer-header">
<div>
<div class="teampro-drawer-title">${frappe.utils.escape_html(c.customer_name)}</div>
<div class="teampro-drawer-subtitle">${frappe.utils.escape_html(c.customer_group || "")} ${c.territory ? "· " + frappe.utils.escape_html(c.territory) : ""}</div>
</div>
<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
</div>
<div class="teampro-drawer-body">
<div class="teampro-drawer-section">
<div class="teampro-drawer-section-title"><i class="fa fa-address-card-o"></i> Contact Information</div>
<div class="teampro-drawer-contact-grid">
<div><span>Phone</span><strong>${frappe.utils.escape_html((contact && contact.mobile_no) || c.mobile_no || "-")}</strong></div>
<div><span>Email</span><strong>${frappe.utils.escape_html((contact && contact.email_id) || c.email_id || "-")}</strong></div>
<div><span>Customer Type</span><strong>${frappe.utils.escape_html(c.customer_type || "-")}</strong></div>
</div>
</div>

<div class="teampro-drawer-stats">
<div><span>Total Orders</span><strong>${d.summary.total_orders}</strong></div>
<div><span>Order Value</span><strong>${frappe.format(d.summary.total_order_value, { fieldtype: "Currency" })}</strong></div>
<div><span>Outstanding</span><strong class="${d.summary.outstanding ? "teampro-text-danger" : ""}">${frappe.format(d.summary.outstanding, { fieldtype: "Currency" })}</strong></div>
</div>

${row_table("Orders", "fa-shopping-bag", d.orders, [
{ label: "Order", field: "name" },
{ label: "Date", fmt: (r) => frappe.datetime.str_to_user(r.transaction_date) },
{ label: "Amount", fmt: (r) => frappe.format(r.grand_total, { fieldtype: "Currency" }) },
{ label: "Status", fmt: (r) => `<span class="teampro-status-badge" style="background:#4f7cac;">${r.status}</span>` },
])}

${row_table("Deliveries", "fa-truck", d.deliveries, [
{ label: "Delivery Note", field: "name" },
{ label: "Date", fmt: (r) => frappe.datetime.str_to_user(r.posting_date) },
{ label: "Status", fmt: (r) => `<span class="teampro-status-badge" style="background:#2a9d8f;">${r.status}</span>` },
])}

${row_table("Invoices", "fa-file-text-o", d.invoices, [
{ label: "Invoice", field: "name" },
{ label: "Date", fmt: (r) => frappe.datetime.str_to_user(r.posting_date) },
{ label: "Amount", fmt: (r) => frappe.format(r.grand_total, { fieldtype: "Currency" }) },
{ label: "Outstanding", fmt: (r) => frappe.format(r.outstanding_amount, { fieldtype: "Currency" }) },
])}

${row_table("Payments", "fa-inr", d.payments, [
{ label: "Payment", field: "name" },
{ label: "Date", fmt: (r) => frappe.datetime.str_to_user(r.posting_date) },
{ label: "Amount", fmt: (r) => frappe.format(r.paid_amount, { fieldtype: "Currency" }) },
{ label: "Mode", field: "mode_of_payment" },
])}
</div>
`);

$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
$drawer.find(".teampro-table-row").on("click", function () {
const doctype = $(this).data("doctype");
const name = $(this).data("name");
if (doctype && name) frappe.set_route("Form", doctype, name);
});
}
};
