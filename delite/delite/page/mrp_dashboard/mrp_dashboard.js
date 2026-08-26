frappe.pages["mrp-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("DELITE MRP"),
		single_column: true,
	});

	new Delite.MRP(wrapper);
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

Delite.MRP = class DeliteMRP {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.planning_date = frappe.datetime.get_today();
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
							<p style="margin-top: 16px; color: #888;">Running MRP...</p>
						</div>
					</div>
				</div>
				<div class="delite-drawer-overlay" style="display:none;"></div>
				<div class="delite-drawer" style="display:none;"></div>
			</div>
		`);
		this.bind_shell_events();
		this.load_mrp();
	}

	bind_route_cleanup() {
		if (Delite._mrp_cleanup_bound) return;
		Delite._mrp_cleanup_bound = true;
		frappe.router.on("change", () => {
			if (frappe.get_route_str() !== "mrp-dashboard") {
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
					<div class="delite-nav-item ${item.label === "MRP" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
		const role = (frappe.user_roles || []).find((r) => !["All", "Guest"].includes(r)) || "User";
		const initials = frappe.utils.escape_html(user).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

		return `
			<div class="delite-topbar-left">
				<div class="delite-title">MRP Dashboard</div>
				<div class="delite-subtitle">Material requirement, availability and shortage for scheduled production</div>
			</div>
			<div class="delite-topbar-right">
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
	// Load + render
	// -----------------------------------------------------------------

	load_mrp() {
		frappe.call({
			method: "delite.delite.page.mrp_dashboard.mrp_dashboard.get_dashboard_data",
			args: { planning_date: this.planning_date },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".delite-content").html(
					`<div class="delite-recent-empty" style="padding:80px 0;">Couldn't run MRP. Please try again.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".delite-content");
		$content.html(`
			${this.get_control_bar_html()}
			${this.get_kpi_html()}
			${this.get_material_table_html()}
		`);
		this.bind_page_events();
	}

	get_control_bar_html() {
		return `
			<div class="delite-section delite-mrp-controlbar">
				<div class="delite-mrp-planning">
					<label>Planning Date</label>
					<input type="date" class="form-control delite-planning-date" value="${this.planning_date}" />
				</div>
				<div class="delite-mrp-actions">
					<button class="btn btn-sm btn-default delite-view-ready-btn"><i class="fa fa-check-circle-o"></i> View Cooking Ready</button>
					<button class="btn btn-sm btn-default delite-view-shortage-btn"><i class="fa fa-exclamation-triangle"></i> View Shortage Orders</button>
					<button class="btn btn-sm delite-btn-primary delite-create-mr-btn"><i class="fa fa-file-text-o"></i> Create Material Request</button>
					<button class="btn btn-sm delite-btn-primary delite-run-mrp-btn"><i class="fa fa-refresh"></i> Run MRP</button>
				</div>
			</div>
		`;
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ label: "Scheduled Orders", data: k.scheduled_orders, icon: "fa-calendar-check-o", color: "#4f7cac" },
			{ label: "RM Required", data: k.rm_required, icon: "fa-cubes", color: "#7c3aed" },
			{ label: "RM Available", data: k.rm_available, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "RM Shortage", data: k.rm_shortage, icon: "fa-exclamation-triangle", color: "#e63946" },
			{ label: "Ready for Cooking", data: k.ready_for_cooking, icon: "fa-fire", color: "#f4a261" },
			{ label: "Material Requests", data: k.material_requests, icon: "fa-file-text-o", color: "#4f7cac" },
		];
		return `
			<div class="delite-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="delite-kpi-card">
						<div class="delite-kpi-top">
							<div class="delite-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
								<i class="fa ${c.icon}"></i>
							</div>
							<div class="delite-kpi-label">${c.label}</div>
						</div>
						<div class="delite-kpi-value">${c.data.value}</div>
						<div class="delite-kpi-trend delite-trend-flat">${c.data.trend_label}</div>
					</div>
				`).join("")}
			</div>
		`;
	}

	get_material_table_html() {
		const materials = this.data.materials;
		const status_meta = {
			green: { color: "#2a9d8f", label: "Available" },
			orange: { color: "#f4a261", label: "Partial" },
			red: { color: "#e63946", label: "Shortage" },
		};

		if (!materials.length) {
			return `<div class="delite-section delite-recent-empty">No scheduled demand for ${frappe.datetime.str_to_user(this.planning_date)}. Schedule some orders first.</div>`;
		}

		return `
			<div class="delite-section delite-table-section">
				<table class="delite-table">
					<thead>
						<tr>
							<th>Material</th><th>Warehouse</th><th>Required Qty</th>
							<th>Available Qty</th><th>Reserved Qty</th><th>Shortage Qty</th><th>Status</th>
						</tr>
					</thead>
					<tbody>
						${materials.map((m) => {
							const meta = status_meta[m.status];
							return `
								<tr>
									<td><strong>${frappe.utils.escape_html(m.item_name)}</strong><div class="delite-table-subtext">${m.item_code}</div></td>
									<td>${frappe.utils.escape_html(m.warehouse || "-")}</td>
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
		`;
	}

	bind_page_events() {
		const $content = this.page.find(".delite-content");

		$content.find(".delite-planning-date").on("change", (e) => {
			this.planning_date = e.target.value;
		});

		$content.find(".delite-run-mrp-btn").on("click", () => {
			$content.html(`<div class="delite-loading" style="padding: 80px 0;"><div class="delite-spinner"></div><p style="margin-top:16px; color:#888;">Running MRP...</p></div>`);
			this.load_mrp();
		});

		$content.find(".delite-view-ready-btn").on("click", () => this.open_orders_drawer("ready"));
		$content.find(".delite-view-shortage-btn").on("click", () => this.open_orders_drawer("short"));
		$content.find(".delite-create-mr-btn").on("click", () => this.create_material_requests());
	}

	// -----------------------------------------------------------------
	// Orders drawer (Ready for Cooking / Shortage)
	// -----------------------------------------------------------------

	open_orders_drawer(kind) {
		const $shell = this.page.closest(".delite-shell");
		const $overlay = $shell.find(".delite-drawer-overlay");
		const $drawer = $shell.find(".delite-drawer");

		const orders = kind === "ready" ? this.data.ready_orders : this.data.short_orders;
		const title = kind === "ready" ? "Ready for Cooking" : "Shortage Orders";
		const icon = kind === "ready" ? "fa-fire" : "fa-exclamation-triangle";

		$drawer.html(`
			<div class="delite-drawer-header">
				<div>
					<div class="delite-drawer-title"><i class="fa ${icon}"></i> ${title}</div>
					<div class="delite-drawer-subtitle">${orders.length} order${orders.length === 1 ? "" : "s"} for ${frappe.datetime.str_to_user(this.planning_date)}</div>
				</div>
				<div class="delite-drawer-close"><i class="fa fa-times"></i></div>
			</div>
			<div class="delite-drawer-body">
				${orders.length ? orders.map((o) => `
					<div class="delite-drawer-section delite-order-card" data-so="${o.sales_order}">
						<div class="delite-drawer-section-title">
							<i class="fa fa-shopping-bag"></i> ${o.sales_order}
							${kind === "ready" ? '<span class="delite-status-badge" style="background:#2a9d8f; margin-left:auto;">Ready</span>' : '<span class="delite-status-badge" style="background:#e63946; margin-left:auto;">Short</span>'}
						</div>
						<div class="delite-drawer-contact-grid">
							<div><span>Customer</span><strong>${frappe.utils.escape_html(o.customer_name)}</strong></div>
							<div><span>Dish</span><strong>${frappe.utils.escape_html(o.dish)}</strong></div>
							<div><span>Qty</span><strong>${o.qty}</strong></div>
						</div>
						${o.reason ? `<p style="font-size:11.5px; color:#e63946; margin: 10px 0 0;">${frappe.utils.escape_html(o.reason)}</p>` : ""}
					</div>
				`).join("") : `<div class="delite-recent-empty">Nothing here yet.</div>`}
			</div>
		`);

		$overlay.fadeIn(120);
		$drawer.fadeIn(120);
		$overlay.off("click").on("click", () => this.close_drawer());
		$drawer.find(".delite-drawer-close").on("click", () => this.close_drawer());
		$drawer.find(".delite-order-card").on("click", function () {
			frappe.set_route("Form", "Sales Order", $(this).data("so"));
		});
	}

	close_drawer() {
		const $shell = this.page.closest(".delite-shell");
		$shell.find(".delite-drawer-overlay").fadeOut(120);
		$shell.find(".delite-drawer").fadeOut(120);
	}

	// -----------------------------------------------------------------
	// Create Material Request
	// -----------------------------------------------------------------

	create_material_requests() {
		const shortage_count = this.data.materials.filter((m) => m.shortage_qty > 0).length;
		if (!shortage_count) {
			frappe.msgprint(__("No shortage right now - nothing to request."));
			return;
		}

		frappe.confirm(
			__("Create Material Request(s) for {0} short material(s)?", [shortage_count]),
			() => {
				frappe.call({
					method: "delite.delite.page.mrp_dashboard.mrp_dashboard.create_material_requests",
					args: { planning_date: this.planning_date },
					freeze: true,
					freeze_message: __("Creating Material Requests..."),
					callback: (r) => {
						if (r.message && r.message.created && r.message.created.length) {
							frappe.show_alert({ message: __("Created {0} Material Request(s)", [r.message.created.length]), indicator: "green" });
							this.load_mrp();
						} else {
							frappe.show_alert({ message: r.message.message || __("Nothing to request"), indicator: "orange" });
						}
					},
					error: () => {
						frappe.show_alert({ message: __("Couldn't create Material Requests"), indicator: "red" });
					},
				});
			}
		);
	}
};
