frappe.pages["delivery-billing-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Delivery & Billing"),
		single_column: true,
	});

	new TeamproDeliveryBilling(wrapper);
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

TeamproDeliveryBilling = class TeamproDeliveryBilling {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.search = "";
		this.from_date = "";
		this.to_date = "";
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
							<p style="margin-top: 16px; color: #888;">Loading Delivery & Billing...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.init_datepickers();
		this.load_dashboard();
	}

	bind_route_cleanup() {
		if (window._teampro_db_cleanup_bound) return;
		window._teampro_db_cleanup_bound = true;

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

	// -----------------------------------------------------------------
	// shell
	// -----------------------------------------------------------------

	get_sidebar_html() {
		return `
			<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
			<nav class="teampro-nav">
				${window.TeamproNavItems.map((item) => `
					<div class="teampro-nav-item ${item.label === "Delivery & Billing" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Delivery & Billing</div>
				<div class="teampro-subtitle">From cooked and ready to delivered and paid</div>
			</div>
			<div class="teampro-topbar-right">
				<div class="teampro-date-range">
					<div class="teampro-date-field">
						<label>From Date</label>
						<input type="date" class="teampro-date-input teampro-date-from" value="${this.from_date || ""}" />
					</div>
					<div class="teampro-date-field">
						<label>To Date</label>
						<input type="date" class="teampro-date-input teampro-date-to" value="${this.to_date || ""}" />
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
		this.page.find(".teampro-nav-item").on("click", function () {
			const route = JSON.parse($(this).attr("data-route"));
			frappe.set_route(...route);
		});
		this.page.find(".teampro-profile").on("click", () => {
			frappe.set_route("Form", "User", frappe.session.user);
		});
	}

	// -----------------------------------------------------------------
	// Load + render
	// -----------------------------------------------------------------

	init_datepickers() {
		const $from = this.page.find(".teampro-date-from");
		const $to = this.page.find(".teampro-date-to");
		if (!$from.length) return;
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_dashboard(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_dashboard(); });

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

	load_dashboard() {
		frappe.call({
			method: "delite.delite.page.delivery_billing_dashboard.delivery_billing_dashboard.get_dashboard_data",
			args: { search: this.search, from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load Delivery & Billing.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			<div class="teampro-mr-header" style="padding: 0; margin-bottom: 12px;">
				<div class="teampro-mrp-actions">
					<button class="btn btn-sm btn-default teampro-open-pos-btn"><i class="fa fa-desktop"></i> Open POS</button>
				</div>
			</div>
			${this.get_kpi_html()}
			<div class="teampro-section teampro-mr-header">
				<div class="teampro-sched-title"><i class="fa fa-truck"></i> Delivery List</div>
				<div class="teampro-mrp-actions">
					<div class="teampro-search teampro-crm-search">
						<i class="fa fa-search"></i>
						<input type="text" placeholder="Search customer..." class="teampro-search-input" />
					</div>
				</div>
			</div>
			<div class="teampro-delivery-table-wrap"></div>
		`);
		this.bind_page_events();
		this.render_delivery_table(this.data.rows);
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ label: "Ready", data: k.ready, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "DN Draft", data: k.dn_draft, icon: "fa-file-text-o", color: "#f4a261" },
			{ label: "Dispatched", data: k.dispatched, icon: "fa-truck", color: "#4f7cac" },
			{ label: "Delivered", data: k.delivered, icon: "fa-check-circle", color: "#7c3aed" },
			{ label: "Pending", data: k.pending, icon: "fa-clock-o", color: "#e63946" },
			{ label: "Invoice Pending", data: k.invoice_pending, icon: "fa-inr", color: "#000081" },
		];
		return `
			<div class="teampro-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="teampro-kpi-card">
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
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");

		$content.find(".teampro-open-pos-btn").on("click", () => {
			// Native ERPNext POS screen - not rebuilt here.
			frappe.set_route("point-of-sale");
		});

		let debounce;
		$content.find(".teampro-mr-header .teampro-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.load_dashboard();
			}, 300);
		});
	}

	// -----------------------------------------------------------------
	// Delivery table
	// -----------------------------------------------------------------

	render_delivery_table(rows) {
		const $wrap = this.page.find(".teampro-delivery-table-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No confirmed orders yet.</div>`);
			return;
		}
		const status_colors = {
			Pending: "#999",
			Ready: "#2a9d8f",
			"DN Draft": "#f4a261",
			Dispatched: "#4f7cac",
			"Invoice Pending": "#000081",
			Completed: "#7c3aed",
		};

		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Sales Order</th><th>Customer</th><th>Project Warehouse</th>
							<th>Quantity</th><th>Delivery Date</th><th>Status</th><th>Actions</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((r) => `
							<tr>
								<td><strong>${r.sales_order}</strong></td>
								<td>${frappe.utils.escape_html(r.customer_name)}</td>
								<td>${r.project_warehouse ? frappe.utils.escape_html(r.project_warehouse) : `<span class="teampro-table-subtext">-</span>`}</td>
								<td>${r.quantity}</td>
								<td>${frappe.datetime.str_to_user(r.delivery_date)}</td>
								<td><span class="teampro-status-badge" style="background:${status_colors[r.status] || "#999"};">${r.status}</span></td>
								<td>${this.get_row_actions(r)}</td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);

		$wrap.find(".teampro-create-dn-btn").on("click", (e) => this.create_delivery_note($(e.currentTarget).data("so")));
		$wrap.find(".teampro-create-inv-btn").on("click", (e) => this.create_invoice($(e.currentTarget).data("so")));
		$wrap.find(".teampro-view-dn-btn").on("click", (e) => {
			frappe.set_route("Form", "Delivery Note", $(e.currentTarget).data("dn"));
		});
	}

	get_row_actions(r) {
		if (r.status === "Ready") {
			return `<button class="btn btn-xs teampro-row-action-btn teampro-create-dn-btn" data-so="${r.sales_order}"><i class="fa fa-truck"></i> Create DN</button>`;
		}
		if (r.status === "DN Draft" && r.draft_dn) {
			return `<button class="btn btn-xs teampro-row-action-btn teampro-view-dn-btn" data-dn="${r.draft_dn}"><i class="fa fa-eye"></i> View DN</button>`;
		}
		if (r.status === "Invoice Pending") {
			return `<button class="btn btn-xs teampro-row-action-btn teampro-create-inv-btn" data-so="${r.sales_order}"><i class="fa fa-file-text-o"></i> Create Invoice</button>`;
		}
		if (r.status === "Completed") {
			return `<span class="teampro-table-subtext">Done</span>`;
		}
		return `<span class="teampro-table-subtext">-</span>`;
	}

	// -----------------------------------------------------------------
	// Native mapped-doc creation - reuses ERPNext's own logic
	// -----------------------------------------------------------------

	create_delivery_note(sales_order) {
		frappe.model.open_mapped_doc({
			method: "erpnext.selling.doctype.sales_order.sales_order.make_delivery_note",
			frm: null,
			source_name: sales_order,
		});
	}

	create_invoice(sales_order) {
		frappe.model.open_mapped_doc({
			method: "erpnext.selling.doctype.sales_order.sales_order.make_sales_invoice",
			frm: null,
			source_name: sales_order,
		});
	}
};
