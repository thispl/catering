frappe.pages["management-dashboard"].on_page_load = function (wrapper) {
var page = frappe.ui.make_app_page({
parent: wrapper,
title: __("TEAMPRO Management Dashboard"),
single_column: true,
});

new TeamproDashboard(wrapper);
};

TeamproDashboard = class TeamproDashboard {
constructor(wrapper) {
this.wrapper = $(wrapper);
this.page = this.wrapper.find(".layout-main-section");
this.refresh = this.refresh.bind(this);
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
<p style="margin-top: 16px; color: #888;">Loading TEAMPRO Dashboard...</p>
</div>
</div>
</div>
</div>
`);
this.bind_shell_events();
this.init_datepickers();
this.refresh();
}

bind_route_cleanup() {
if (window._teampro_cleanup_bound) return;
window._teampro_cleanup_bound = true;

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

// Also handle browser back/forward via popstate
$(window).on("popstate", () => {
setTimeout(apply, 100);
});

// Initial apply
apply();
}

refresh() {
frappe.call({
method: "delite.delite.page.management_dashboard.management_dashboard.get_dashboard_data",
args: { from_date: this.from_date, to_date: this.to_date },
callback: (r) => {
if (r.message) {
this.data = r.message;
this.render_dashboard();
}
},
error: () => {
this.page.find(".teampro-content").html(`
<div class="teampro-empty" style="padding: 80px 0; text-align: center;">
<i class="fa fa-exclamation-circle" style="font-size: 24px; color: #e63946;"></i>
<p style="margin-top: 12px;">Couldn't load the dashboard. Please refresh.</p>
</div>
`);
},
});
}

get_sidebar_html() {
return `
<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
<nav class="teampro-nav">
<div class="teampro-nav-item active"><i class="fa fa-home"></i> <span>Dashboard</span></div>
<div class="teampro-nav-item" data-route='["crm-dashboard"]'><i class="fa fa-users"></i> <span>CRM</span></div>
<div class="teampro-nav-item" data-route='["menu-setup-dashboard"]'><i class="fa fa-cutlery"></i> <span>Menu Setup</span></div>
<div class="teampro-nav-item" data-route='["sales-dashboard"]'><i class="fa fa-shopping-cart"></i> <span>Sales & Orders</span></div>
<div class="teampro-nav-item" data-route='["scheduling-dashboard"]'><i class="fa fa-calendar"></i> <span>Scheduling</span></div>
<div class="teampro-nav-item" data-route='["mrp-dashboard"]'><i class="fa fa-cogs"></i> <span>MRP</span></div>
<div class="teampro-nav-item" data-route='["procurement-dashboard"]'><i class="fa fa-shopping-bag"></i> <span>Procurement</span></div>
<div class="teampro-nav-item" data-route='["inventory-dashboard"]'><i class="fa fa-cubes"></i> <span>Inventory</span></div>
<div class="teampro-nav-item" data-route='["cooking-dashboard"]'><i class="fa fa-fire"></i> <span>Production / Cooking</span></div>
<div class="teampro-nav-item" data-route='["delivery-billing-dashboard"]'><i class="fa fa-truck"></i> <span>Delivery & Billing</span></div>
<div class="teampro-nav-item" data-route='["finance-dashboard"]'><i class="fa fa-money"></i> <span>Finance</span></div>
<div class="teampro-nav-item" data-route='["hr-payroll-dashboard"]'><i class="fa fa-id-card"></i> <span>HR & Payroll</span></div>
<div class="teampro-nav-item" data-route='["reports-dashboard"]'><i class="fa fa-bar-chart"></i> <span>Reports</span></div>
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
<div class="teampro-title">Management Dashboard</div>
<div class="teampro-subtitle">Welcome back, <span>${frappe.utils.escape_html(user)}</span>!</div>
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

}

init_datepickers() {
		const $from = this.page.find(".teampro-date-from");
		const $to = this.page.find(".teampro-date-to");
		if (!$from.length) return;
		$from.on("change", (e) => { this.from_date = e.target.value; this.refresh(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.refresh(); });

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

render_dashboard() {
const $container = this.page.find(".teampro-content");
$container.empty();

$container.append(this.get_kpi_cards_html());
$container.append(this.get_middle_section_html());
$container.append(this.get_bottom_section_html());
$container.append(this.get_secondary_stats_html());
$container.append(this.get_footer_html());

this.bind_content_events();
this.render_sales_chart();
}

fmt_money(v) {
if (!v) return frappe.format(0, { fieldtype: "Currency" });
return frappe.format(v, { fieldtype: "Currency" });
}

fmt_trend(trend, label) {
if (!trend || trend === 0) {
return `<div class="teampro-kpi-trend teampro-trend-flat"><i class="fa fa-minus"></i> No change ${label}</div>`;
}
const positive = trend > 0;
const cls = positive ? "teampro-trend-up" : "teampro-trend-down";
const icon = positive ? "fa-arrow-up" : "fa-arrow-down";
return `
<div class="teampro-kpi-trend ${cls}">
<i class="fa ${icon}"></i> ${Math.abs(trend)}% ${label}
</div>
`;
}

get_kpi_cards_html() {
const k = this.data.kpis;
const cards = [
{ label: "Total Orders", data: k.total_orders, icon: "fa-shopping-bag", color: "#000081", route: "sales-order", filters: {"docstatus": ["!=", 2], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})}, money: false },
{ label: "Open Orders", data: k.open_orders, icon: "fa-folder-open-o", color: "#f4a261", route: "sales-order", filters: {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})}, money: false },
{ label: "Scheduled Orders", data: k.scheduled_orders, icon: "fa-calendar-check-o", color: "#2a9d8f", route: "delite-order-schedule", filters: this.from_date || this.to_date ? {"schedule_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {}, money: false },
{ label: "RM Pending", data: k.rm_pending, icon: "fa-hourglass-half", color: "#e63946", route: "material-request", filters: {"docstatus": 0, "material_request_type": "Purchase", ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})}, money: false },
{ label: "Cooking Today", data: k.cooking_today, icon: "fa-fire", color: "#f4a261", route: "work-order", filters: {"docstatus": 1, "status": "In Process", "planned_start_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date || frappe.datetime.get_today()]}, money: false },
{ label: "Deliveries Today", data: k.deliveries_today, icon: "fa-truck", color: "#000081", route: "delivery-note", filters: {"docstatus": 1, "posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date || frappe.datetime.get_today()]}, money: false },
{ label: "Sales (This Month)", data: k.sales_total, icon: "fa-line-chart", color: "#7c3aed", route: "sales-order", filters: {"docstatus": 1, "transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : [">=", frappe.datetime.month_start()]}, money: true },
{ label: "Receivables", data: k.receivables, icon: "fa-credit-card", color: "#f4a261", route: "sales-invoice", filters: {"docstatus": 1, "outstanding_amount": [">", 0]}, money: true },
];

return `
<div class="teampro-kpi-grid">
${cards.map((c) => `
<div class="teampro-kpi-card" data-route="${c.route}" data-filters='${JSON.stringify(c.filters || {})}'>
<div class="teampro-kpi-icon" style="background: ${c.color}15; color: ${c.color};">
<i class="fa ${c.icon}"></i>
</div>
<div class="teampro-kpi-label">${c.label}</div>
<div class="teampro-kpi-value">${c.money ? this.fmt_money(c.data.value) : c.data.value}</div>
${this.fmt_trend(c.data.trend, c.data.trend_label)}
</div>
`).join("")}
</div>
`;
}

get_middle_section_html() {
return `
<div class="teampro-middle-grid">
${this.get_business_flow_html()}
${this.get_sales_overview_html()}
</div>
`;
}

get_business_flow_html() {
const f = this.data.business_flow;
const _dateFilter = this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _woDateFilter = this.from_date || this.to_date ? {"planned_start_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _dnDateFilter = this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _invDateFilter = this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _peDateFilter = this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _mrDateFilter = this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _prDateFilter = this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};
	const _ppDateFilter = this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {};

	const stages = [
{ label: "Sales Order", count: f.sales_order, icon: "fa-shopping-bag", route: ["sales-dashboard"] },
{ label: "Scheduling", count: f.scheduling, icon: "fa-calendar", route: ["scheduling-dashboard"] },
{ label: "MRP", count: f.mrp, icon: "fa-cogs", route: ["mrp-dashboard"] },
{ label: "Procurement", count: f.procurement, icon: "fa-shopping-cart", route: ["procurement-dashboard"] },
{ label: "Inventory", count: f.stock, icon: "fa-cubes", route: ["inventory-dashboard"] },
{ label: "Cooking", count: f.cooking, icon: "fa-fire", route: ["List", "Work Order"] },
{ label: "Delivery", count: f.delivery, icon: "fa-truck", route: ["List", "Delivery Note"] },
{ label: "Billing", count: f.invoice, icon: "fa-file-text-o", route: ["List", "Sales Invoice"] },
{ label: "Finance", count: f.payment, icon: "fa-inr", route: ["List", "Payment Entry"] },
];

return `
<div class="teampro-section teampro-flow-section">
<div class="teampro-section-title"><i class="fa fa-random"></i> Business Flow</div>
<div class="teampro-flow-container">
${stages.map((s, i) => `
<div class="teampro-flow-step" data-route='${JSON.stringify(s.route)}' data-filters='${JSON.stringify(s.filters || {})}' title="${s.count || 0} active">
<div class="teampro-flow-icon"><i class="fa ${s.icon}"></i></div>
<div class="teampro-flow-label">${s.label}</div>
${i < stages.length - 1 ? '<div class="teampro-flow-arrow"><i class="fa fa-arrow-right"></i></div>' : ""}
</div>
`).join("")}
</div>
</div>
`;
}

get_actions_html() {
const a = this.data.actions;
const items = [
{ label: "RM Shortage", count: a.rm_shortage, icon: "fa-exclamation-triangle", color: "#e63946", route: ["procurement-dashboard"] },
{ label: "RM Available for Cooking", count: a.rm_ready, icon: "fa-check-circle", color: "#2a9d8f", route: ["cooking-dashboard"] },
{ label: "Cooking Pending", count: a.cooking_pending, icon: "fa-clock-o", color: "#f4a261", route: ["cooking-dashboard"] },
{ label: "Delivery Pending", count: a.delivery_pending, icon: "fa-truck", color: "#000081", route: ["delivery-billing-dashboard"] },
{ label: "Invoice Pending", count: a.invoice_pending, icon: "fa-file-text-o", color: "#7c3aed", route: ["finance-dashboard"] },
];

return `
<div class="teampro-section teampro-action-section">
<div class="teampro-section-title"><i class="fa fa-bolt"></i> Action Required</div>
<div class="teampro-list">
${items.map((item) => `
<div class="teampro-list-row" data-route='${JSON.stringify(item.route)}'>
<div class="teampro-list-left">
<div class="teampro-list-icon" style="background: ${item.color}15; color: ${item.color};">
<i class="fa ${item.icon}"></i>
</div>
<div class="teampro-list-label">${item.label}</div>
</div>
<div class="teampro-list-badge" style="background: ${item.color}15; color: ${item.color};">${item.count || 0}</div>
</div>
`).join("")}
</div>
</div>
`;
}

get_recent_activity_html() {
const events = this.data.recent_activity || [];
const icon_map = {
"Sales Order": "fa-shopping-bag",
"Production Plan": "fa-cogs",
"Purchase Receipt": "fa-truck",
"Work Order": "fa-fire",
"Delivery Note": "fa-truck",
};
const status_colors = {
"Draft": "#999", "Submitted": "#000081", "Completed": "#2a9d8f",
"In Process": "#f4a261", "Not Started": "#f4a261", "Cancelled": "#e63946",
"Closed": "#999", "Pending": "#f4a261",
};

const rows = events.length
? events.map((e) => {
const color = status_colors[e.status] || "#999";
return `
<div class="teampro-activity-row" data-doctype="${e.doctype}" data-name="${e.name}">
<div class="teampro-activity-icon"><i class="fa ${icon_map[e.doctype] || "fa-file-o"}"></i></div>
<div class="teampro-activity-body">
<div class="teampro-activity-title">${e.title}</div>
<div class="teampro-activity-ref">${e.reference}</div>
</div>
<div class="teampro-activity-right">
<span class="teampro-status-badge" style="background:${color};">${e.status || ""}</span>
<div class="teampro-activity-date">${comment_when(e.date)}</div>
</div>
</div>
`;
}).join("")
: `<div class="teampro-empty">No recent activity</div>`;

return `
<div class="teampro-section teampro-activity-section">
<div class="teampro-section-title-row">
<div class="teampro-section-title"><i class="fa fa-history"></i> Recent Activities</div>
</div>
<div class="teampro-activity-list">${rows}</div>
</div>
`;
}

get_bottom_section_html() {
return `
<div class="teampro-bottom-grid">
${this.get_actions_html()}
${this.get_recent_activity_html()}
${this.get_top_customers_html()}
</div>
`;
}

get_sales_overview_html() {
return `
<div class="teampro-section">
<div class="teampro-section-title-row">
<div class="teampro-section-title"><i class="fa fa-line-chart"></i> Sales Overview <span class="teampro-muted">(This Month)</span></div>
<select class="teampro-period-select">
<option value="this_month">This Month</option>
<option value="last_month">Last Month</option>
</select>
</div>
<div id="teampro-sales-chart"></div>
</div>
`;
}

get_top_customers_html() {
const customers = this.data.top_customers || [];
const rows = customers.length
? customers.map((c, i) => `
<div class="teampro-customer-row" data-customer="${c.customer}">
<div class="teampro-customer-rank">${i + 1}.</div>
<div class="teampro-customer-name">${frappe.utils.escape_html(c.customer_name)}</div>
<div class="teampro-customer-amount">${this.fmt_money(c.total)}</div>
</div>
`).join("")
: `<div class="teampro-empty">No sales yet this month</div>`;

return `
<div class="teampro-section">
<div class="teampro-section-title-row">
<div class="teampro-section-title"><i class="fa fa-trophy"></i> Top Customers <span class="teampro-muted">(This Month)</span></div>
<button class="btn btn-xs btn-default teampro-view-all-customers">View All</button>
</div>
<div class="teampro-customer-list">${rows}</div>
</div>
`;
}

get_secondary_stats_html() {
const s = this.data.secondary_stats;
const items = [
{ label: "MR Pending", data: s.mr_pending, icon: "fa-file-text-o", color: "#e63946", filters: {"docstatus": 1, "status": ["in", ["Pending", "Partially Ordered"]], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "RFQ Pending", data: s.rfq_pending, icon: "fa-envelope-o", color: "#7c3aed", filters: {"docstatus": 1, "status": ["!=", "Cancelled"], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "PO Pending", data: s.po_pending, icon: "fa-shopping-cart", color: "#2a9d8f", filters: {"docstatus": 1, "status": ["not in", ["Completed", "Closed", "Cancelled"]], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "PR Pending", data: s.pr_pending, icon: "fa-truck", color: "#000081", filters: {"docstatus": 0,"status":["in","Draft"],...(this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Cooking In Progress", data: s.cooking_in_progress, icon: "fa-fire", color: "#f4a261", filters: {"docstatus": 1, "status": "In Process", ...(this.from_date || this.to_date ? {"planned_start_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Ready for Delivery", data: s.ready_for_delivery, icon: "fa-truck", color: "#000081", filters: {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], "per_delivered": ["<", 100], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
{ label: "Payments Received", data: s.payments_received, icon: "fa-inr", color: "#2a9d8f", money: true, filters: {"docstatus": 1, "payment_type": "Receive", ...(this.from_date || this.to_date ? {"posting_date": this.from_date && this.to_date ? ["Between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
];

return `
<div class="teampro-secondary-row">
${items.map((item) => `
<div class="teampro-secondary-card" data-route="${item.data.route}" data-filters='${JSON.stringify(item.filters || {})}'>
<div class="teampro-secondary-icon" style="background: ${item.color}15; color: ${item.color};">
<i class="fa ${item.icon}"></i>
</div>
<div class="teampro-secondary-body">
<div class="teampro-secondary-label">${item.label}</div>
<div class="teampro-secondary-value">${item.money ? this.fmt_money(item.data.value) : item.data.value}</div>
<div class="teampro-secondary-link">View Details</div>
</div>
</div>
`).join("")}
</div>
`;
}

get_footer_html() {
return `
<div class="teampro-footer">
<div>© 2025 TEAMPRO. All rights reserved.</div>
<div>v1.0.0</div>
</div>
`;
}

render_sales_chart() {
const overview = this.data.sales_overview;
const $el = this.page.find("#teampro-sales-chart");
if (!$el.length || !overview || typeof frappe.Chart === "undefined") return;

new frappe.Chart($el[0], {
data: {
labels: overview.labels,
datasets: [{ name: "Sales", values: overview.values }],
},
type: "line",
height: 220,
colors: ["#000081"],
lineOptions: { regionFill: 1, hideDots: 0 },
axisOptions: { xAxisMode: "tick", xIsSeries: 1 },
});
}

bind_content_events() {
// this.page.find(".teampro-kpi-card").on("click", function () {
// 			const route = $(this).data("route");
// 			let filters = {};
// 			try { filters = JSON.parse($(this).attr("data-filters") || "{}"); } catch(e) {}
// 			frappe.route_options = filters;
// 			frappe.set_route("List", route);
// 		});
this.page.find(".teampro-kpi-card").on("click", (e) => {
    const $card = $(e.currentTarget);
    const route = $card.data("route");

    let filters = {};

    try {
        filters = JSON.parse(
            $card.attr("data-filters") || "{}"
        );
    } catch (e) {
        console.error("Invalid filters:", e);
    }

    if (route === "material-request") {
        frappe.route_options = {
            docstatus: 0,
            material_request_type: "Purchase",
            transaction_date: ["Between", [this.from_date || frappe.datetime.get_today(), this.to_date || frappe.datetime.get_today()]],
        };
        frappe.set_route("List", "material-request");
        return;
    }

    frappe.route_options = filters;
    frappe.set_route("List", route);
});

this.page.find(".teampro-flow-step").on("click", function () {
			const route = $(this).data("route");
			let filters = {};
			try { filters = JSON.parse($(this).attr("data-filters") || "{}"); } catch(e) {}
			frappe.route_options = filters;
			if (Array.isArray(route) && route.length) {
				frappe.set_route(...route);
			} else if (typeof route === "string" && route.endsWith("-dashboard")) {
				frappe.set_route(route);
			} else {
				frappe.set_route("List", route);
			}
		});

this.page.find(".teampro-list-row").on("click", function () {
			const route = $(this).data("route");
			if (Array.isArray(route) && route.length) {
				frappe.set_route(...route);
			} else if (route) {
				frappe.set_route("List", route);
			}
		});

this.page.find(".teampro-secondary-card").on("click", function () {
			const route = $(this).data("route");
			let filters = {};
			try { filters = JSON.parse($(this).attr("data-filters") || "{}"); } catch(e) {}
			if (route) {
				frappe.route_options = filters;
				frappe.set_route("List", route);
			}
		});

this.page.find(".teampro-activity-row").on("click", function () {
const doctype = $(this).data("doctype");
const name = $(this).data("name");
if (doctype && name) frappe.set_route("Form", doctype, name);
});

this.page.find(".teampro-customer-row").on("click", function () {
const customer = $(this).data("customer");
if (customer) frappe.set_route("Form", "Customer", customer);
});

this.page.find(".teampro-view-all-customers").on("click", () => {
frappe.set_route("List", "Customer");
});

this.page.find(".teampro-period-select").on("change", (e) => {
this.sales_period = e.target.value;
this.refresh_sales_chart();
});
}

refresh_sales_chart() {
frappe.call({
method: "delite.delite.page.management_dashboard.management_dashboard.get_sales_overview",
args: { period: this.sales_period || "this_month" },
callback: (r) => {
if (r.message) {
this.data.sales_overview = r.message;
this.render_sales_chart();
}
},
});
}
};
