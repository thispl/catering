frappe.pages["inventory-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("DELITE Inventory"),
		single_column: true,
	});

	new Delite.Inventory(wrapper);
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

Delite.Inventory = class DeliteInventory {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.search = "";
		this.render();
	}

	render() {
		this.wrapper.find(".page-head").hide();
		$("body").addClass("delite-fullscreen");
		this.bind_route_cleanup();

		this.page.empty();
		this.page.html(`
			<div class="delite-shell">
				<aside class="delite-sidebar">${this.get_sidebar_html()}</aside>
				<div class="delite-main">
					<header class="delite-topbar">${this.get_topbar_html()}</header>
					<div class="delite-content">
						<div class="delite-loading" style="padding: 80px 0;">
							<div class="delite-spinner"></div>
							<p style="margin-top: 16px; color: #888;">Loading Inventory...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.load_kpis();
		this.load_body();
	}

	bind_route_cleanup() {
		if (Delite._inv_cleanup_bound) return;
		Delite._inv_cleanup_bound = true;
		frappe.router.on("change", () => {
			if (frappe.get_route_str() !== "inventory-dashboard") {
				$("body").removeClass("delite-fullscreen");
			} else {
				$("body").addClass("delite-fullscreen");
			}
		});
	}

	// -----------------------------------------------------------------
	// shell
	// -----------------------------------------------------------------

	get_sidebar_html() {
		return `
			<div class="delite-logo">DELITE<span>.</span></div>
			<nav class="delite-nav">
				${Delite.NAV_ITEMS.map((item) => `
					<div class="delite-nav-item ${item.label === "Inventory" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
						<i class="fa ${item.icon}"></i> <span>${item.label}</span>
					</div>
				`).join("")}
			</nav>
			<div class="delite-nav-item delite-settings-item" data-route='["Workspaces"]'>
				<i class="fa fa-cog"></i> <span>Settings</span>
			</div>
		`;
	}

	get_topbar_html() {
		const user = frappe.session.user_fullname || frappe.session.user;
		const today_fmt = frappe.datetime.str_to_user(frappe.datetime.get_today());
		const role = (frappe.user_roles || []).find((r) => !["All", "Guest"].includes(r)) || "User";
		const initials = frappe.utils.escape_html(user).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

		return `
			<div class="delite-topbar-left">
				<div class="delite-title">Inventory</div>
				<div class="delite-subtitle">Raw material status and stock-arrival notifications</div>
			</div>
			<div class="delite-topbar-right">
				<div class="delite-date-chip"><i class="fa fa-calendar"></i> ${today_fmt}</div>
				<div class="delite-icon-btn" title="Help"><i class="fa fa-question-circle-o"></i></div>
				<div class="delite-profile">
					<div class="delite-avatar">${initials}</div>
					<div class="delite-profile-text">
						<div class="delite-profile-name">${frappe.utils.escape_html(user)}</div>
						<div class="delite-profile-role">${frappe.utils.escape_html(role)}</div>
					</div>
				</div>
			</div>
		`;
	}

	bind_shell_events() {
		this.page.find(".delite-nav-item").on("click", function () {
			const route = JSON.parse($(this).attr("data-route"));
			frappe.set_route(...route);
		});
		this.page.find(".delite-profile").on("click", () => {
			frappe.set_route("Form", "User", frappe.session.user);
		});
	}

	// -----------------------------------------------------------------
	// KPIs
	// -----------------------------------------------------------------

	load_kpis() {
		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_dashboard_data",
			callback: (r) => {
				if (r.message) this.render_kpis(r.message.kpis);
			},
			error: () => {},
		});
	}

	render_kpis(k) {
		const cards = [
			{ label: "Total Items", data: k.total_items, icon: "fa-cube", color: "#4f7cac" },
			{ label: "Raw Materials", data: k.raw_materials, icon: "fa-shopping-basket", color: "#7c3aed" },
			{ label: "Available Stock", data: k.available_stock, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "Reserved Stock", data: k.reserved_stock, icon: "fa-lock", color: "#f4a261" },
			{ label: "Low Stock", data: k.low_stock, icon: "fa-arrow-down", color: "#e63946" },
			{ label: "Stock Value", data: k.stock_value, icon: "fa-inr", color: "#4f7cac" },
		];
		const html = `
			<div class="delite-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="delite-kpi-card">
						<div class="delite-kpi-top">
							<div class="delite-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
								<i class="fa ${c.icon}"></i>
							</div>
							<div class="delite-kpi-label">${c.label}</div>
						</div>
						<div class="delite-kpi-value">${c.data.is_currency ? frappe.format(c.data.value, { fieldtype: "Currency" }) : c.data.value}</div>
						<div class="delite-kpi-trend delite-trend-flat">${c.data.trend_label}</div>
					</div>
				`).join("")}
			</div>
		`;
		if (this.page.find(".delite-kpi-row").length) {
			this.page.find(".delite-kpi-row").replaceWith(html);
		} else {
			this.page.find(".delite-content").prepend(html);
		}
	}

	// -----------------------------------------------------------------
	// Two-column body: Raw Material Status | RM Notifications
	// -----------------------------------------------------------------

	load_body() {
		const $content = this.page.find(".delite-content");
		$content.append(`
			<div class="delite-inv-body">
				<div class="delite-inv-main">
					<div class="delite-sched-header" style="padding: 0 0 12px 0;">
						<div class="delite-sched-title"><i class="fa fa-shopping-basket"></i> Raw Material Status</div>
						<div class="delite-search delite-crm-search">
							<i class="fa fa-search"></i>
							<input type="text" placeholder="Search material..." class="delite-search-input" />
						</div>
					</div>
					<div class="delite-inv-table-wrap"></div>
				</div>
				<div class="delite-inv-side">
					<div class="delite-sched-header" style="padding: 0 0 12px 0;">
						<div class="delite-sched-title"><i class="fa fa-bell"></i> RM Notifications</div>
					</div>
					<div class="delite-inv-notifications"></div>
				</div>
			</div>
		`);
		this.bind_body_events();
		this.fetch_material_status();
		this.fetch_notifications();
	}

	bind_body_events() {
		let debounce;
		this.page.find(".delite-inv-main .delite-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.fetch_material_status();
			}, 300);
		});
	}

	// -----------------------------------------------------------------
	// Raw Material Status table
	// -----------------------------------------------------------------

	fetch_material_status() {
		const $wrap = this.page.find(".delite-inv-table-wrap");
		$wrap.html(`<div class="delite-loading" style="padding: 60px 0;"><div class="delite-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_raw_material_status",
			args: { search: this.search },
			callback: (r) => {
				if (r.message) this.render_material_table(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="delite-recent-empty">Couldn't load raw material status.</div>`);
			},
		});
	}

	render_material_table(rows) {
		const $wrap = this.page.find(".delite-inv-table-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="delite-section delite-recent-empty">No upcoming scheduled demand to check stock against.</div>`);
			return;
		}
		const status_meta = {
			green: { color: "#2a9d8f", label: "Ready" },
			orange: { color: "#f4a261", label: "Partial" },
			red: { color: "#e63946", label: "Shortage" },
		};
		$wrap.html(`
			<div class="delite-section delite-table-section">
				<table class="delite-table">
					<thead>
						<tr><th>Material</th><th>Required</th><th>Available</th><th>Reserved</th><th>Shortage</th><th>Status</th></tr>
					</thead>
					<tbody>
						${rows.map((m) => {
							const meta = status_meta[m.status];
							return `
								<tr>
									<td><strong>${frappe.utils.escape_html(m.item_name)}</strong><div class="delite-table-subtext">${m.item_code} · ${frappe.utils.escape_html(m.warehouse || "-")}</div></td>
									<td>${m.required_qty} ${frappe.utils.escape_html(m.uom || "")}</td>
									<td>${m.available_qty}</td>
									<td>${m.reserved_qty}</td>
									<td class="${m.shortage_qty > 0 ? "delite-text-danger" : ""}"><strong>${m.shortage_qty}</strong></td>
									<td><span class="delite-status-badge" style="background:${meta.color};">${meta.label}</span></td>
								</tr>
							`;
						}).join("")}
					</tbody>
				</table>
			</div>
		`);
	}

	// -----------------------------------------------------------------
	// RM Notifications
	// -----------------------------------------------------------------

	fetch_notifications() {
		const $wrap = this.page.find(".delite-inv-notifications");
		$wrap.html(`<div class="delite-loading" style="padding: 40px 0;"><div class="delite-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_rm_notifications",
			callback: (r) => {
				if (r.message) this.render_notifications(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="delite-recent-empty">Couldn't load notifications.</div>`);
			},
		});
	}

	render_notifications(rows) {
		const $wrap = this.page.find(".delite-inv-notifications");
		if (!rows.length) {
			$wrap.html(`<div class="delite-section delite-recent-empty">No orders are fully stocked yet.</div>`);
			return;
		}
		$wrap.html(
			rows.map((n) => `
				<div class="delite-notif-card">
					<div class="delite-notif-header">
						<span class="delite-status-badge" style="background:#2a9d8f;">RM READY</span>
						<span class="delite-notif-date">${frappe.datetime.str_to_user(n.schedule_date)}</span>
					</div>
					<div class="delite-notif-order">${n.sales_order} · ${frappe.utils.escape_html(n.customer_name)}</div>
					<div class="delite-notif-dish">${frappe.utils.escape_html(n.dish)}</div>
					<div class="delite-notif-meta">
						<span>Required Qty: <strong>${n.qty}</strong></span>
						<span>${frappe.utils.escape_html(n.project_warehouse || "-")}</span>
					</div>
					<button class="btn btn-sm delite-btn-primary delite-start-cooking-btn" data-so="${n.sales_order}">
						<i class="fa fa-fire"></i> Start Cooking
					</button>
				</div>
			`).join("")
		);
		$wrap.find(".delite-start-cooking-btn").on("click", (e) => {
			// Production/Cooking module isn't a dedicated DELITE page yet -
			// route into the Work Order list scoped to this Sales Order.
			frappe.set_route("List", "Work Order", { sales_order: $(e.currentTarget).data("so") });
		});
	}
};
