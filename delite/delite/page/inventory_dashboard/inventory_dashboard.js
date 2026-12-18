frappe.pages["inventory-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Inventory"),
		single_column: true,
	});

	new TeamproInventory(wrapper);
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

TeamproInventory = class TeamproInventory {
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
							<p style="margin-top: 16px; color: #888;">Loading Inventory...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.init_datepickers();
		this.load_kpis();
		this.load_body();
	}

	bind_route_cleanup() {
		if (window._teampro_inventory_cleanup_bound) return;
		window._teampro_inventory_cleanup_bound = true;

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
					<div class="teampro-nav-item ${item.label === "Inventory" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Inventory & RM Notification</div>
				<div class="teampro-subtitle">Raw material status and stock-arrival notifications</div>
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

	refresh() {
		this.fetch_material_status();
		this.fetch_notifications();
	}

	// -----------------------------------------------------------------
	// KPIs
	// -----------------------------------------------------------------

	load_kpis() {
		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_dashboard_data",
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

	fmt_trend(trend, label) {
		if (!trend || trend === 0) {
			return `<div class="teampro-kpi-trend teampro-trend-flat"><i class="fa fa-minus"></i> ${label || ""}</div>`;
		}
		const positive = trend > 0;
		const cls = positive ? "teampro-trend-up" : "teampro-trend-down";
		const icon = positive ? "fa-arrow-up" : "fa-arrow-down";
		return `<div class="teampro-kpi-trend ${cls}"><i class="fa ${icon}"></i> ${Math.abs(trend)}% ${label || ""}</div>`;
	}

	render_kpis(k) {
		const cards = [
			{ label: "Total Items", data: k.total_items, icon: "fa-cube", color: "#4f7cac" },
			{ label: "Raw Materials", data: k.raw_materials, icon: "fa-shopping-basket", color: "#7c3aed" },
			{ label: "Stock Value", data: k.stock_value, icon: "fa-inr", color: "#2a9d8f", is_currency: true },
			{ label: "Low Stock", data: k.low_stock, icon: "fa-arrow-down", color: "#e63946" },
		];
		const html = `
			<div class="teampro-kpi-grid">
				${cards.map((c) => `
					<div class="teampro-kpi-card">
						<div class="teampro-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
							<i class="fa ${c.icon}"></i>
						</div>
						<div class="teampro-kpi-label">${c.label}</div>
						<div class="teampro-kpi-value">${c.is_currency ? frappe.format(c.data.value, { fieldtype: "Currency" }) : c.data.value}</div>
						${this.fmt_trend(c.data.trend, c.data.trend_label)}
					</div>
				`).join("")}
			</div>
		`;
		if (this.page.find(".teampro-kpi-grid").length) {
			this.page.find(".teampro-kpi-grid").replaceWith(html);
		} else {
			this.page.find(".teampro-content").prepend(html);
		}
	}

	// -----------------------------------------------------------------
	// Two-column body: Raw Material Status | RM Notifications
	// -----------------------------------------------------------------

	load_body() {
		const $content = this.page.find(".teampro-content");
		$content.append(`
			<div class="teampro-inv-body">
				<div class="teampro-inv-main">
					<div class="teampro-inv-header">
						<div class="teampro-section-title"><i class="fa fa-shopping-basket"></i> Raw Material Status</div>
						<div class="teampro-search teampro-inv-search">
							<i class="fa fa-search"></i>
							<input type="text" placeholder="Search material..." class="teampro-search-input" />
						</div>
					</div>
					<div class="teampro-inv-table-wrap"></div>
				</div>
				<div class="teampro-inv-side">
					<div class="teampro-inv-header">
						<div class="teampro-section-title"><i class="fa fa-bell"></i> RM Notifications</div>
					</div>
					<div class="teampro-inv-notifications"></div>
				</div>
			</div>
		`);
		this.bind_body_events();
		this.fetch_material_status();
		this.fetch_notifications();
	}

	bind_body_events() {
		let debounce;
		this.page.find(".teampro-inv-search .teampro-search-input").on("keyup", (e) => {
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
		const $wrap = this.page.find(".teampro-inv-table-wrap");
		$wrap.html(`<div class="teampro-loading" style="padding: 60px 0;"><div class="teampro-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_raw_material_status",
			args: { search: this.search, from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) this.render_material_table(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="teampro-empty">Couldn't load raw material status.</div>`);
			},
		});
	}

	render_material_table(rows) {
		const $wrap = this.page.find(".teampro-inv-table-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-empty">No upcoming scheduled demand to check stock against.</div>`);
			return;
		}
		const status_meta = {
			green: { color: "#2a9d8f", label: "Ready" },
			orange: { color: "#f4a261", label: "Partial" },
			red: { color: "#e63946", label: "Shortage" },
		};
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Material</th>
							<th>Required</th>
							<th>Available</th>
							<th>Reserved</th>
							<th>Shortage</th>
							<th>Status</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((m) => {
							const meta = status_meta[m.status];
							return `
								<tr>
									<td><strong>${frappe.utils.escape_html(m.item_name)}</strong><div class="teampro-table-subtext">${m.item_code} · ${frappe.utils.escape_html(m.warehouse || "-")}</div></td>
									<td>${Number(m.required_qty || 0).toFixed(2)} ${frappe.utils.escape_html(m.uom || "")}</td>
									<td>${Number(m.available_qty || 0).toFixed(2)}</td>
									<td>${Number(m.reserved_qty || 0).toFixed(2)}</td>
									<td class="${m.shortage_qty > 0 ? "teampro-text-danger" : ""}"><strong>${Number(m.shortage_qty || 0).toFixed(2)}</strong></td>
									<td><span class="teampro-status-badge" style="background:${meta.color};">${meta.label}</span></td>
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
		const $wrap = this.page.find(".teampro-inv-notifications");
		$wrap.html(`<div class="teampro-loading" style="padding: 40px 0;"><div class="teampro-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.inventory_dashboard.inventory_dashboard.get_rm_notifications",
			args: { from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) this.render_notifications(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="teampro-empty">Couldn't load notifications.</div>`);
			},
		});
	}

	render_notifications(rows) {
		const $wrap = this.page.find(".teampro-inv-notifications");
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-empty">No orders are fully stocked yet.</div>`);
			return;
		}
		$wrap.html(
			rows.map((n) => `
				<div class="teampro-notif-card">
					<div class="teampro-notif-header">
						<span class="teampro-status-badge" style="background:#2a9d8f;">RM READY</span>
						<span class="teampro-notif-date">${frappe.datetime.str_to_user(n.schedule_date)}</span>
					</div>
					<div class="teampro-notif-order">${n.sales_order} · ${frappe.utils.escape_html(n.customer_name)}</div>
					<div class="teampro-notif-dish">${frappe.utils.escape_html(n.dish)}</div>
					<div class="teampro-notif-meta">
						<span>Required Qty: <strong>${n.qty}</strong></span>
						<span>${frappe.utils.escape_html(n.project_warehouse || "-")}</span>
					</div>
					<button class="btn btn-sm teampro-btn-primary teampro-start-cooking-btn"
						data-sales-order="${frappe.utils.escape_html(n.sales_order)}"
						data-sales-order-item="${frappe.utils.escape_html(n.sales_order_item || "")}"
						data-dish="${frappe.utils.escape_html(n.dish)}"
						data-qty="${n.qty}"
						data-warehouse="${frappe.utils.escape_html(n.project_warehouse || "")}"
						data-customer-name="${frappe.utils.escape_html(n.customer_name || "")}">
						<i class="fa fa-fire"></i> Start Cooking
					</button>
				</div>
			`).join("")
		);
		$wrap.find(".teampro-start-cooking-btn").on("click", (e) => {
			const $btn = $(e.currentTarget);
			this.open_cooking_dialog({
				sales_order: $btn.data("sales-order"),
				sales_order_item: $btn.data("sales-order-item"),
				item_code: $btn.data("dish"),
				qty: $btn.data("qty"),
				warehouse: $btn.data("warehouse"),
				customer_name: $btn.data("customer-name") || "",
			});
		});
	}

	open_cooking_dialog(row) {
		const dialog = new frappe.ui.Dialog({
			title: __("Start Cooking"),
			fields: [
				{
					fieldtype: "Link",
					fieldname: "sales_order",
					label: __("Sales Order"),
					options: "Sales Order",
					default: row.sales_order,
					reqd: 1,
					change: () => {
						const so = dialog.get_value("sales_order");
						if (so) {
							frappe.db.get_value("Sales Order", so, "customer_name", (r) => {
								if (r && r.customer_name) {
									dialog.set_value("customer_name", r.customer_name);
								}
							});
						}
					},
				},
				{
					fieldtype: "Data",
					fieldname: "customer_name",
					label: __("Customer"),
					read_only: 1,
					default: row.customer_name || "",
				},
				{
					fieldtype: "Link",
					fieldname: "item_code",
					label: __("Item / Dish"),
					options: "Item",
					default: row.item_code,
					reqd: 1,
				},
				{
					fieldtype: "Float",
					fieldname: "qty",
					label: __("Quantity (Meals)"),
					default: row.qty,
					reqd: 1,
				},
				{
					fieldtype: "Read Only",
					fieldname: "warehouse",
					label: __("Project Warehouse"),
					default: row.warehouse || "",
				},
				{
					fieldtype: "Section Break",
				},
				{
					fieldtype: "HTML",
					fieldname: "rm_preview",
					options: `<div class="teampro-cook-rm-preview" style="color:#888; font-size:12px; padding:8px 0;">
						<i class="fa fa-info-circle"></i> On submit, a Work Order and Manufacture Stock Entry will be created automatically.
					</div>`,
				},
			],
			primary_action_label: __("Cook & Create Stock Entry"),
			primary_action: (values) => {
				dialog.hide();
				frappe.call({
					method: "delite.delite.page.cooking_dashboard.cooking_dashboard.cook_dish",
					args: {
						sales_order: values.sales_order,
						sales_order_item: row.sales_order_item,
						item_code: values.item_code,
						qty: values.qty,
						warehouse: values.warehouse,
					},
					freeze: true,
					freeze_message: __("Cooking and creating stock entry..."),
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({
								message: __("Cooked — Work Order: {0}, Stock Entry: {1}", [r.message.work_order, r.message.stock_entry]),
								indicator: "green",
							});
							this.fetch_material_status();
							this.fetch_notifications();
						}
					},
					error: () => {
						frappe.show_alert({ message: __("Could not cook the dish"), indicator: "red" });
					},
				});
			},
		});
		dialog.show();
	}
};
