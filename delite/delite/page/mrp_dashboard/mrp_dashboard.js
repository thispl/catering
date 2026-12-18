frappe.pages["mrp-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO MRP"),
		single_column: true,
	});

	new TeamproMRP(wrapper);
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

TeamproMRP = class TeamproMRP {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.from_date = frappe.datetime.get_today();
		this.to_date = frappe.datetime.get_today();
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
							<p style="margin-top: 16px; color: #888;">Running MRP...</p>
						</div>
					</div>
				</div>
				<div class="teampro-drawer-overlay" style="display:none;"></div>
				<div class="teampro-drawer" style="display:none;"></div>
			</div>
		`);
		this.bind_shell_events();
		this.init_datepickers();
		this.load_mrp();
	}

	bind_route_cleanup() {
		if (window._teampro_mrp_cleanup_bound) return;
		window._teampro_mrp_cleanup_bound = true;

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
					<div class="teampro-nav-item ${item.label === "MRP" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">MRP Dashboard</div>
				<div class="teampro-subtitle">Material requirement, availability and shortage for scheduled production</div>
			</div>
			<div class="teampro-topbar-right">
				<div class="teampro-date-range">
					<div class="teampro-date-field">
						<label>From Date</label>
						<input type="date" class="teampro-date-input teampro-date-from" value="${this.from_date}" />
					</div>
					<div class="teampro-date-field">
						<label>To Date</label>
						<input type="date" class="teampro-date-input teampro-date-to" value="${this.to_date}" />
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
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_mrp(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_mrp(); });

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

	// -----------------------------------------------------------------
	// Load + render
	// -----------------------------------------------------------------

	load_mrp() {
		frappe.call({
			method: "delite.delite.page.mrp_dashboard.mrp_dashboard.get_dashboard_data",
			args: { from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.from_date = r.message.from_date;
					this.to_date = r.message.to_date;
					this.page.find(".teampro-date-from").val(this.from_date);
					this.page.find(".teampro-date-to").val(this.to_date);
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-empty" style="padding:80px 0;">Couldn't run MRP. Please try again.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			${this.get_control_bar_html()}
			${this.get_kpi_html()}
			${this.get_material_and_actions_html()}
		`);
		this.bind_page_events();
		this.bind_kpi_events();
	}

	bind_kpi_events() {
		this.page.find(".teampro-kpi-card[data-route]").on("click", function () {
			const route = $(this).data("route");
			let filters = {};
			try { filters = JSON.parse($(this).attr("data-filters") || "{}"); } catch (e) {}
			if (route) {
				frappe.route_options = filters;
				frappe.set_route("List", route);
			}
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

	fmt_qty(v) {
		const n = frappe.utils.flt ? frappe.utils.flt(v) : parseFloat(v) || 0;
		return n.toFixed(2);
	}

	get_control_bar_html() {
		return `
			<div class="teampro-mrp-controlbar">
				<div class="teampro-mrp-actions">
					<button class="btn btn-sm teampro-btn-primary teampro-view-ready-btn"><i class="fa fa-check-circle-o"></i> Ready</button>
					<button class="btn btn-sm teampro-btn-primary teampro-view-shortage-btn"><i class="fa fa-exclamation-triangle"></i> Shortage</button>
					<button class="btn btn-sm teampro-btn-primary teampro-create-mr-btn"><i class="fa fa-file-text-o"></i> Create MR</button>
					<button class="btn btn-sm teampro-btn-primary teampro-run-mrp-btn"><i class="fa fa-refresh"></i> Run MRP</button>
				</div>
			</div>
		`;
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const date_filter = this.from_date && this.to_date
			? ["between", [this.from_date, this.to_date]]
			: (this.from_date ? [">=", this.from_date] : (this.to_date ? ["<=", this.to_date] : null));
		const cards = [
			{ label: "Scheduled Orders", data: k.scheduled_orders, icon: "fa-calendar-check-o", color: "#4f7cac" },
			{ label: "RM Required", data: k.rm_required, icon: "fa-cubes", color: "#7c3aed" },
			{ label: "RM Available", data: k.rm_available, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "RM Shortage", data: k.rm_shortage, icon: "fa-exclamation-triangle", color: "#e63946" },
			{ label: "Ready for Cooking", data: k.ready_for_cooking, icon: "fa-fire", color: "#f4a261" },
			{ label: "Material Requests", data: k.material_requests, icon: "fa-file-text-o", color: "#4f7cac", route: "Material Request", filters: date_filter ? { transaction_date: date_filter } : {} },
		];
		return `
			<div class="teampro-kpi-grid teampro-kpi-grid-6">
				${cards.map((c) => `
					<div class="teampro-kpi-card ${c.route ? "teampro-kpi-clickable" : ""}" data-route="${c.route || ""}" data-filters='${JSON.stringify(c.filters || {})}'>
						<div class="teampro-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
							<i class="fa ${c.icon}"></i>
						</div>
						<div class="teampro-kpi-label">${c.label}</div>
						<div class="teampro-kpi-value">${c.data.value}</div>
						${this.fmt_trend(c.data.trend, c.data.trend_label)}
					</div>
				`).join("")}
			</div>
		`;
	}

	get_material_and_actions_html() {
		return `
			<div class="teampro-mrp-body">
				${this.get_material_table_html()}
			</div>
		`;
	}

	get_material_table_html() {
		const materials = this.data.materials;
		const status_meta = {
			green: { color: "#2a9d8f", label: "Available" },
			blue: { color: "#4f7cac", label: "In Draft" },
			purple: { color: "#7c3aed", label: "Ordered" },
			orange: { color: "#f4a261", label: "Partial" },
			red: { color: "#e63946", label: "Shortage" },
		};

		if (!materials.length) {
			const period_label = this.from_date === this.to_date
				? frappe.datetime.str_to_user(this.from_date)
				: `${frappe.datetime.str_to_user(this.from_date)} - ${frappe.datetime.str_to_user(this.to_date)}`;
			return `<div class="teampro-section teampro-empty">No scheduled demand for ${period_label}. Schedule some orders first.</div>`;
		}

		return `
			<div class="teampro-section teampro-table-section teampro-mrp-table-wrap">
				<div class="teampro-section-title"><i class="fa fa-cubes"></i> Material Requirement</div>
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Material</th>
							<th>Warehouse</th>
							<th>Required Qty</th>
							<th>Available Qty</th>
							<th>MR Qty</th>
							<th>Total Stock</th>
							<th>Shortage Qty</th>
							<th>Status</th>
						</tr>
					</thead>
					<tbody>
						${materials.map((m) => {
							const meta = status_meta[m.status];
							const stock_data = encodeURIComponent(JSON.stringify(m.stock_by_warehouse || []));
							return `
								<tr>
									<td><strong>${frappe.utils.escape_html(m.item_name)}</strong><div class="teampro-table-subtext">${m.item_code}</div></td>
									<td>${frappe.utils.escape_html(m.warehouse || "-")}</td>
									<td>${this.fmt_qty(m.display_required_qty)} ${frappe.utils.escape_html(m.display_uom || m.uom || "")}</td>
									<td>${this.fmt_qty(m.display_available_qty)}</td>
									<td>${this.fmt_qty(m.display_mr_qty)}</td>
									<td><span class="teampro-total-stock" data-item-name="${frappe.utils.escape_html(m.item_name)}" data-warehouse-stock="${stock_data}" title="Click to view stock by warehouse">${this.fmt_qty(m.display_total_stock)}</span></td>
									<td class="${m.balance_shortage > 0 ? "teampro-text-danger" : ""}"><strong>${this.fmt_qty(m.display_balance_shortage)}</strong></td>
									<td><span class="teampro-status-badge" style="background:${meta.color};">${meta.label}</span></td>
								</tr>
							`;
						}).join("")}
					</tbody>
				</table>
			</div>
		`;
	}

	show_stock_dialog(item_name, stock_by_warehouse) {
		const rows = stock_by_warehouse.length
			? stock_by_warehouse.map((s) => `
				<tr>
					<td>${frappe.utils.escape_html(s.warehouse)}</td>
					<td style="text-align:right;">${this.fmt_qty(s.actual_qty)}</td>
					<td style="text-align:right;">${this.fmt_qty(s.reserved_qty)}</td>
					<td style="text-align:right;">${this.fmt_qty(s.free_qty)}</td>
				</tr>
			`).join("")
			: `<tr><td colspan="4" style="text-align:center; color:#999;">No stock found</td></tr>`;

		const dialog = new frappe.ui.Dialog({
			title: __("Total Stock: {0}", [frappe.utils.escape_html(item_name)]),
			fields: [
				{
					fieldtype: "HTML",
					fieldname: "stock_table",
					options: `
						<table class="table table-bordered table-hover table-condensed" style="margin:0; font-size:12px;">
							<thead>
								<tr>
									<th>Warehouse</th>
									<th style="text-align:right;">Actual Qty</th>
									<th style="text-align:right;">Reserved Qty</th>
									<th style="text-align:right;">Free Qty</th>
								</tr>
							</thead>
							<tbody>${rows}</tbody>
						</table>
					`,
				},
			],
		});
		dialog.show();
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");

		$content.find(".teampro-run-mrp-btn").on("click", () => {
			$content.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div><p style="margin-top:16px; color:#888;">Running MRP...</p></div>`);
			this.load_mrp();
		});

		$content.find(".teampro-view-ready-btn").on("click", () => this.open_orders_drawer("ready"));
		$content.find(".teampro-view-shortage-btn").on("click", () => this.open_orders_drawer("short"));
		$content.find(".teampro-create-mr-btn").on("click", () => this.create_material_requests());

		$content.find(".teampro-total-stock").on("click", (e) => {
			const $el = $(e.currentTarget);
			const stock_data = JSON.parse(decodeURIComponent($el.attr("data-warehouse-stock"))) || [];
			const item_name = $el.data("item-name") || "";
			this.show_stock_dialog(item_name, stock_data);
		});
	}

	// -----------------------------------------------------------------
	// Orders drawer (Ready for Cooking / Shortage)
	// -----------------------------------------------------------------

	open_orders_drawer(kind) {
		const $shell = this.page.find(".teampro-shell");
		const $overlay = $shell.find(".teampro-drawer-overlay");
		const $drawer = $shell.find(".teampro-drawer");

		const orders = kind === "ready" ? this.data.ready_orders : this.data.short_orders;
		const title = kind === "ready" ? "Ready for Cooking" : "Shortage Orders";
		const icon = kind === "ready" ? "fa-fire" : "fa-exclamation-triangle";

		$drawer.html(`
			<div class="teampro-drawer-header">
				<div>
					<div class="teampro-drawer-title"><i class="fa ${icon}"></i> ${title}</div>
					<div class="teampro-drawer-subtitle">${orders.length} order${orders.length === 1 ? "" : "s"} for the selected period</div>
				</div>
				<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
			</div>
			<div class="teampro-drawer-body">
				${orders.length ? orders.map((o) => `
					<div class="teampro-drawer-section teampro-order-card" data-so="${o.sales_order}">
						<div class="teampro-drawer-section-title">
							<i class="fa fa-shopping-bag"></i> ${o.sales_order}
							${kind === "ready" ? '<span class="teampro-status-badge" style="background:#2a9d8f; margin-left:auto;">Ready</span>' : '<span class="teampro-status-badge" style="background:#e63946; margin-left:auto;">Short</span>'}
						</div>
						<div class="teampro-drawer-contact-grid">
							<div><span>Customer</span><strong>${frappe.utils.escape_html(o.customer_name)}</strong></div>
							<div><span>Dish</span><strong>${frappe.utils.escape_html(o.dish)}</strong></div>
							<div><span>Qty</span><strong>${o.qty}</strong></div>
						</div>
						${o.reason ? `<p style="font-size:11.5px; color:#e63946; margin: 10px 0 0;">${frappe.utils.escape_html(o.reason)}</p>` : ""}
					</div>
				`).join("") : `<div class="teampro-empty">Nothing here yet.</div>`}
			</div>
		`);

		$overlay.fadeIn(120);
		$drawer.fadeIn(120);
		$overlay.off("click").on("click", () => this.close_drawer());
		$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
		$drawer.find(".teampro-order-card").on("click", function () {
			frappe.set_route("Form", "Sales Order", $(this).data("so"));
		});
	}

	close_drawer() {
		const $shell = this.page.find(".teampro-shell");
		$shell.find(".teampro-drawer-overlay").fadeOut(120);
		$shell.find(".teampro-drawer").fadeOut(120);
	}

	// -----------------------------------------------------------------
	// Create Material Request
	// -----------------------------------------------------------------
	render_mr_items(dialog, items) {
		const rows = items.map((m, idx) => `
			<tr>
				<td style="text-align:center;">
					<input
						type="checkbox"
						class="teampro-mr-check"
						data-item-index="${idx}"
						checked
					/>
				</td>

				<td>
					<strong>
						${frappe.utils.escape_html(m.item_name)}
					</strong>

					<div class="teampro-table-subtext">
						${frappe.utils.escape_html(m.item_code)}
					</div>
				</td>

				<td>
					${frappe.utils.escape_html(
						m.warehouse || "-"
					)}
				</td>

				<td style="text-align:right;">
					${this.fmt_qty(
						m.display_balance_shortage
					)}
					${frappe.utils.escape_html(
						m.display_uom || m.uom || ""
					)}
				</td>
			</tr>
		`).join("");

		dialog.$wrapper
			.find(".teampro-mr-items-body")
			.html(
				rows ||
				`
				<tr>
					<td
						colspan="4"
						style="
							text-align:center;
							color:#999;
							padding:20px;
						"
					>
						No shortage items found
						for this Sales Order.
					</td>
				</tr>
				`
			);

		// Always reset select all after filtering
		dialog.$wrapper
			.find(".teampro-mr-check-all")
			.prop("checked", items.length > 0);
	}

	// create_material_requests() {
	// 	const short_items = this.data.materials.filter((m) => m.balance_shortage > 0);
	// 	const sales_orders = [
	// 		...new Set(
	// 			short_items.flatMap((m) => m.sales_orders || [])
	// 		)
	// 	].sort();
	// 	if (!short_items.length) {
	// 		frappe.msgprint(__("No shortage right now - nothing to request."));
	// 		return;
	// 	}

	// 	const rows = short_items.map((m, idx) => `
	// 		<tr>
	// 			<td style="text-align:center;"><input type="checkbox" class="teampro-mr-check" data-idx="${idx}" checked /></td>
	// 			<td><strong>${frappe.utils.escape_html(m.item_name)}</strong><div class="teampro-table-subtext">${m.item_code}</div></td>
	// 			<td>${frappe.utils.escape_html(m.warehouse || "-")}</td>
	// 			<td style="text-align:right;">${this.fmt_qty(m.display_balance_shortage)} ${frappe.utils.escape_html(m.display_uom || m.uom || "")}</td>
	// 		</tr>
	// 	`).join("");

	// 	const dialog = new frappe.ui.Dialog({
	// 		title: __("Create Material Requests"),
	// 		size: "large",
	// 		fields: [
	// 			{
	// 				fieldtype: "Link",
	// 				fieldname: "sales_order",
	// 				label: "Sales Order",
	// 				options: "Sales Order",
	// 				description: "Select a Sales Order to filter materials",
	// 			},
	// 			{
	// 				fieldtype: "HTML",
	// 				fieldname: "items_html",
	// 				options: `
	// 					<div class="teampro-mr-items-container">
	// 						<table class="table table-bordered table-condensed" style="margin:0; font-size:12px;">
	// 							<thead>
	// 								<tr>
	// 									<th style="width:30px; text-align:center;">
	// 										<input type="checkbox" class="teampro-mr-check-all" checked />
	// 									</th>
	// 									<th>Material</th>
	// 									<th>Warehouse</th>
	// 									<th style="text-align:right;">Shortage Qty</th>
	// 								</tr>
	// 							</thead>
	// 							<tbody class="teampro-mr-items-body">
	// 							</tbody>
	// 						</table>
	// 					</div>
	// 				`,
	// 			},
	// 		],
	// 		primary_action_label: __("Create Selected MR(s)"),
	// 		primary_action: () => {
	// 			const selected = [];
	// 			dialog.$wrapper.find(".teampro-mr-check:checked").each((_, el) => {
	// 				selected.push(short_items[$(el).data("idx")]);
	// 			});
	// 			if (!selected.length) {
	// 				frappe.msgprint(__("Select at least one item."));
	// 				return;
	// 			}
	// 			this.submit_create_mr(dialog, selected);
	// 		},
	// 	});

	// 	dialog.show();
	// 	dialog.$wrapper.find(".teampro-mr-check-all").on("change", function () {
	// 		dialog.$wrapper.find(".teampro-mr-check").prop("checked", this.checked);
	// 	});
	// }
	create_material_requests() {
	const all_items = this.data.materials || [];

	if (!all_items.length) {
		frappe.msgprint("No materials available.");
		return;
	}

	const sales_orders = [
		...new Set(
			all_items.flatMap((m) => m.sales_orders || [])
		)
	].sort();

	const dialog = new frappe.ui.Dialog({
		title: "Create Material Request",
		size: "extra-large",

		fields: [
			{
				fieldtype: "Link",
				fieldname: "sales_order",
				label: "Sales Order",
				options: "Sales Order",
				description: "Select a Sales Order to filter materials"
			},
			{
				fieldtype: "HTML",
				fieldname: "mr_items_html",
				options: `
					<div class="teampro-mr-items-container">
						<table class="table table-bordered table-condensed"
							style="margin:0; font-size:12px; width:100%;">

							<thead>
								<tr>
									<th style="width:30px; text-align:center;">
										<input type="checkbox"
											class="teampro-mr-check-all"
											checked />
									</th>

									<th>Material</th>
									<th>Warehouse</th>
									<th style="text-align:right;">
										Shortage Qty
									</th>
								</tr>
							</thead>

							<tbody class="teampro-mr-items-body">
							</tbody>

						</table>
					</div>
				`
			}
		],

		primary_action_label: "Create Selected MR",

		primary_action: () => {
			const selected = [];

			dialog.$wrapper
				.find(".teampro-mr-check:checked")
				.each(function () {

					const index = $(this).data("item-index");

					const item =
						dialog._mr_filtered_items[index];

					if (item) {
						selected.push(item);
					}
				});

			if (!selected.length) {
				frappe.msgprint(
					"Please select at least one material."
				);
				return;
			}

			this.submit_create_mr(dialog, selected);
		}
	});

	dialog.show();

	// ---------------------------------------
	// Sales Order query
	// ---------------------------------------

	const sales_order_field =
		dialog.fields_dict.sales_order;

	sales_order_field.get_query = function () {
		return {
			filters: {
				name: ["in", sales_orders]
			}
		};
	};

	// ---------------------------------------
	// Initially show ALL items
	// ---------------------------------------

	dialog._mr_filtered_items = all_items;

	this.render_mr_items(
		dialog,
		all_items
	);

	// ---------------------------------------
	// Sales Order filter
	// ---------------------------------------

	sales_order_field.df.onchange = () => {

		const selected_so =
			dialog.get_value("sales_order");

		console.log("Selected SO:", selected_so);

		// -----------------------------------
		// No filter → ALL items
		// -----------------------------------

		if (!selected_so) {

			dialog._mr_filtered_items = all_items;

			this.render_mr_items(
				dialog,
				all_items
			);

			return;
		}

		// -----------------------------------
		// Filter selected → SO items only
		// -----------------------------------

		const filtered_items = all_items.filter((m) => {

			const so_list = m.sales_orders || [];

			return so_list.includes(selected_so);
		});

		console.log(
			"Filtered Items:",
			filtered_items
		);

		dialog._mr_filtered_items =
			filtered_items;

		this.render_mr_items(
			dialog,
			filtered_items
		);
	};

	// ---------------------------------------
	// Select All
	// ---------------------------------------

	dialog.$wrapper
		.find(".teampro-mr-check-all")
		.on("change", function () {

			dialog.$wrapper
				.find(".teampro-mr-check")
				.prop(
					"checked",
					this.checked
				);
		});
}

	submit_create_mr(dialog, selected) {
		frappe.call({
			method: "delite.delite.page.mrp_dashboard.mrp_dashboard.create_material_requests",
			args: {
				from_date: this.from_date,
				to_date: this.to_date,
				items: JSON.stringify(selected),
			},
			freeze: true,
			freeze_message: __("Creating Material Requests..."),
			callback: (r) => {
				dialog.hide();
				if (r.message && r.message.created && r.message.created.length) {
					frappe.show_alert({ message: __("Created {0} Material Request(s)", [r.message.created.length]), indicator: "green" });
					this.load_mrp();
				} else {
					frappe.show_alert({ message: r.message.message || __("Nothing to request"), indicator: "orange" });
				}
			},
			error: () => {
				dialog.hide();
				frappe.show_alert({ message: __("Couldn't create Material Requests"), indicator: "red" });
			},
		});
	}
};
