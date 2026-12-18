frappe.pages["sales-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Sales & Orders"),
		single_column: true,
	});

	new TeamproSales(wrapper);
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

TeamproSales = class TeamproSales {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.search = "";
		this.status_filter = "All";
		this.new_order_items = [];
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
							<p style="margin-top: 16px; color: #888;">Loading Sales & Orders...</p>
						</div>
					</div>
				</div>
				<div class="teampro-drawer-overlay" style="display:none;"></div>
				<div class="teampro-drawer" style="display:none;"></div>
			</div>
		`);
		this.bind_shell_events();
		this.load_kpis();
		this.load_list();
	}

	bind_route_cleanup() {
		if (window._teampro_sales_cleanup_bound) return;
		window._teampro_sales_cleanup_bound = true;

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
					<div class="teampro-nav-item ${item.label === "Sales & Orders" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Sales & Orders</div>
				<div class="teampro-subtitle">Track orders from confirmation through delivery</div>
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
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_kpis(); this.fetch_orders(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_kpis(); this.fetch_orders(); });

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
	// KPIs
	// -----------------------------------------------------------------

	load_kpis() {
		frappe.call({
			method: "delite.delite.page.sales_dashboard.sales_dashboard.get_dashboard_data",
			args: { from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message && r.message.kpis) {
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
			{ label: "Total Orders", data: k.total_orders, icon: "fa-shopping-cart", color: "#4f7cac", route: "Sales Order", filters: {"docstatus": ["!=", 2], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
			{ label: "Open Orders", data: k.open_orders, icon: "fa-clock-o", color: "#f4a261", route: "Sales Order", filters: {"docstatus": 1, "per_delivered": ["<", 100], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
			{ label: "Sales This Month", data: k.sales_this_month, icon: "fa-inr", color: "#2a9d8f", route: "Sales Order", filters: {"docstatus": 1, "transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : [">=", frappe.datetime.month_start()]} },
			{ label: "Avg Order Value", data: k.avg_order_value, icon: "fa-line-chart", color: "#7c3aed", route: "Sales Order", filters: {"docstatus": ["!=", 2], ...(this.from_date || this.to_date ? {"transaction_date": this.from_date && this.to_date ? ["between", [this.from_date, this.to_date]] : this.from_date ? [">=", this.from_date] : ["<=", this.to_date]} : {})} },
		];
		const html = `
			<div class="teampro-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="teampro-kpi-card" data-route="${c.route}" data-filters='${JSON.stringify(c.filters || {})}'>
						<div class="teampro-kpi-top">
							<div class="teampro-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
								<i class="fa ${c.icon}"></i>
							</div>
							<div class="teampro-kpi-label">${c.label}</div>
						</div>
						<div class="teampro-kpi-value">${c.data.is_currency ? frappe.format(c.data.value, { fieldtype: "Currency" }) : c.data.value}</div>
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
		return `<div class="teampro-kpi-trend ${cls}"><i class="fa ${icon}"></i> ${Math.abs(trend)}% ${label}</div>`;
	}

	// -----------------------------------------------------------------
	// List
	// -----------------------------------------------------------------

	load_list() {
		const $content = this.page.find(".teampro-content");
		if (!$content.find(".teampro-sales-body").length) {
			$content.append(`
				<div class="teampro-sales-body">
					<div class="teampro-crm-toolbar">
						<div class="teampro-crm-tabs">
							${["All", "Open", "Delivered", "Draft"].map((s) => `
								<div class="teampro-crm-tab ${s === this.status_filter ? "active" : ""}" data-status="${s}">${s}</div>
							`).join("")}
						</div>
						<div class="teampro-crm-toolbar-right">
							<div class="teampro-search teampro-crm-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search customer..." class="teampro-search-input" />
							</div>
							<button class="btn btn-sm teampro-btn-primary teampro-new-order-btn"><i class="fa fa-plus"></i> New Sales Order</button>
						</div>
					</div>
					<div class="teampro-sales-list-wrap"></div>
				</div>
			`);
			this.bind_list_events();
		}
		this.fetch_orders();
	}

	bind_list_events() {
		const $content = this.page.find(".teampro-content");

		$content.on("click", ".teampro-crm-tab", (e) => {
			this.status_filter = $(e.currentTarget).data("status");
			$content.find(".teampro-crm-tab").removeClass("active");
			$(e.currentTarget).addClass("active");
			this.fetch_orders();
		});

		let debounce;
		$content.on("keyup", ".teampro-sales-body .teampro-search-input", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.fetch_orders();
			}, 300);
		});

		$content.on("click", ".teampro-new-order-btn", () => this.open_new_order_dialog());
	}

	fetch_orders() {
		const $wrap = this.page.find(".teampro-sales-list-wrap");
		$wrap.html(`<div class="teampro-loading" style="padding: 60px 0;"><div class="teampro-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.sales_dashboard.sales_dashboard.get_sales_orders",
			args: { search: this.search, status: this.status_filter, from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) this.render_orders(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="teampro-recent-empty">Couldn't load orders. Please try again.</div>`);
			},
		});
	}

	render_orders(rows) {
		const $wrap = this.page.find(".teampro-sales-list-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="teampro-recent-empty">No sales orders found.</div>`);
			return;
		}
		const status_colors = { Draft: "#999", "To Deliver and Bill": "#f4a261", "To Bill": "#4f7cac", "To Deliver": "#f4a261", Completed: "#2a9d8f", Closed: "#999", Cancelled: "#e63946" };

		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Order</th><th>Customer</th><th>Order Date</th><th>Delivery Date</th>
							<th>Ordered</th><th>Scheduled</th><th>Delivered</th><th>Open</th><th>Status</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((o) => `
							<tr class="teampro-table-row" data-name="${o.name}">
								<td><strong>${o.name}</strong></td>
								<td>${frappe.utils.escape_html(o.customer_name)}</td>
								<td>${frappe.datetime.str_to_user(o.transaction_date)}</td>
								<td>${frappe.datetime.str_to_user(o.delivery_date)}</td>
								<td>${o.ordered_qty}</td>
								<td>${o.scheduled_qty}</td>
								<td>${o.delivered_qty}</td>
								<td><strong>${o.open_qty}</strong></td>
								<td><span class="teampro-status-badge" style="background:${status_colors[o.status] || "#999"};">${o.docstatus === 0 ? "Draft" : o.status}</span></td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".teampro-table-row").on("click", (e) => {
			frappe.set_route("Form", "Sales Order", $(e.currentTarget).data("name"));
		});
	}

	// -----------------------------------------------------------------
	// Detail drawer
	// -----------------------------------------------------------------

	open_order_detail(name) {
		const $shell = this.page.closest(".teampro-shell");
		const $overlay = $shell.find(".teampro-drawer-overlay");
		const $drawer = $shell.find(".teampro-drawer");

		$drawer.html(`<div class="teampro-loading" style="padding: 80px 0;"><div class="teampro-spinner"></div></div>`);
		$overlay.fadeIn(120);
		$drawer.fadeIn(120);
		$overlay.off("click").on("click", () => this.close_drawer());

		frappe.call({
			method: "delite.delite.page.sales_dashboard.sales_dashboard.get_sales_order_detail",
			args: { sales_order: name },
			callback: (r) => {
				if (r.message) this.render_order_detail(r.message);
			},
			error: () => {
				$drawer.html(`<div class="teampro-recent-empty" style="padding:60px 20px;">Couldn't load order details.</div>`);
			},
		});
	}

	close_drawer() {
		const $shell = this.page.closest(".teampro-shell");
		$shell.find(".teampro-drawer-overlay").fadeOut(120);
		$shell.find(".teampro-drawer").fadeOut(120);
	}

	render_order_detail(d) {
		const $drawer = this.page.closest(".teampro-shell").find(".teampro-drawer");

		$drawer.html(`
			<div class="teampro-drawer-header">
				<div>
					<div class="teampro-drawer-title">${d.name}</div>
					<div class="teampro-drawer-subtitle">${frappe.utils.escape_html(d.customer_name)} · Delivery ${frappe.datetime.str_to_user(d.delivery_date)}</div>
				</div>
				<div class="teampro-drawer-close"><i class="fa fa-times"></i></div>
			</div>
			<div class="teampro-drawer-body">
				<div class="teampro-drawer-stats" style="grid-template-columns: repeat(4, 1fr);">
					<div><span>Ordered</span><strong>${d.ordered_qty}</strong></div>
					<div><span>Scheduled</span><strong>${d.scheduled_qty}</strong></div>
					<div><span>Delivered</span><strong>${d.delivered_qty}</strong></div>
					<div><span>Open</span><strong>${d.open_qty}</strong></div>
				</div>

				${(d.project && d.project_warehouse) ? `
					<div class="teampro-drawer-section">
						<div class="teampro-drawer-section-title"><i class="fa fa-folder-open-o"></i> Project & Warehouse</div>
						<div class="teampro-drawer-contact-grid">
							<div><span>Project</span><strong>${frappe.utils.escape_html(d.project)}</strong></div>
							<div><span>Project Warehouse</span><strong>${frappe.utils.escape_html(d.project_warehouse || "-")}</strong></div>
						</div>
					</div>
				` : ""}

				${d.docstatus === 0 ? `
					<div class="teampro-drawer-section teampro-confirm-banner">
						<div class="teampro-drawer-section-title"><i class="fa fa-exclamation-triangle"></i> Not confirmed yet</div>
						<p style="font-size:12.5px; color:#777; margin-bottom:12px;">Confirming will submit this order. Project and Project Warehouse are already created.</p>
						<button class="btn btn-sm teampro-btn-primary teampro-confirm-order-btn" data-name="${d.name}">Confirm Order</button>
					</div>
				` : ""}

				<div class="teampro-drawer-section">
					<div class="teampro-drawer-section-title"><i class="fa fa-cutlery"></i> Menu</div>
					<table class="teampro-table teampro-table-compact">
						<thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
						<tbody>
							${d.items.map((i) => `
								<tr>
									<td>${frappe.utils.escape_html(i.item_name)} ${i.is_bundle ? '<span class="teampro-status-badge" style="background:#7c3aed; margin-left:6px;">Bundle</span>' : ""}</td>
									<td>${i.qty}</td>
									<td>${frappe.format(i.rate, { fieldtype: "Currency" })}</td>
									<td>${frappe.format(i.amount, { fieldtype: "Currency" })}</td>
								</tr>
							`).join("")}
						</tbody>
					</table>
				</div>
			</div>
		`);

		$drawer.find(".teampro-drawer-close").on("click", () => this.close_drawer());
		$drawer.find(".teampro-confirm-order-btn").on("click", (e) => {
			const name = $(e.currentTarget).data("name");
			this.confirm_order(name);
		});
	}

	confirm_order(name) {
		frappe.confirm(
			__("Confirm this Sales Order? This will submit it."),
			() => {
				frappe.call({
					method: "delite.delite.page.sales_dashboard.sales_dashboard.confirm_sales_order",
					args: { sales_order: name },
					freeze: true,
					freeze_message: __("Confirming order and setting up Project Warehouse..."),
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: __("Order confirmed"), indicator: "green" });
							this.open_order_detail(name);
							this.fetch_orders();
						}
					},
					error: () => {
						frappe.show_alert({ message: __("Couldn't confirm the order"), indicator: "red" });
					},
				});
			}
		);
	}

	// -----------------------------------------------------------------
	// New Sales Order (simplified, no Blanket Order)
	// -----------------------------------------------------------------

	open_new_order_dialog() {
		this.new_order_items = [];

		const dialog = new frappe.ui.Dialog({
			title: __("New Sales Order"),
			size: "large",
			fields: [
				{ fieldtype: "Link", fieldname: "customer", label: __("Customer"), options: "Customer", reqd: 1 },
				{ fieldtype: "Column Break" },
				{ fieldtype: "Date", fieldname: "order_date", label: __("Order Date"), default: frappe.datetime.get_today(), reqd: 1 },
				{ fieldtype: "Column Break" },
				{ fieldtype: "Date", fieldname: "delivery_date", label: __("Delivery Date"), reqd: 1 },
				{ fieldtype: "Section Break", label: __("Project") },
				{ fieldtype: "Data", fieldname: "project_name", label: __("Project Name"), reqd: 1 },
				{ fieldtype: "Section Break", label: __("Menu") },
				{ fieldtype: "HTML", fieldname: "items_html" },
			],
			primary_action_label: __("Create Order"),
			primary_action: (values) => this.submit_new_order(dialog, values),
		});

		dialog.show();
		this.render_item_picker(dialog);
	}

	render_item_picker(dialog) {
		const $wrap = dialog.get_field("items_html").$wrapper;
		$wrap.html(`
			<div class="teampro-item-picker">
				<div class="teampro-item-picker-row teampro-item-picker-add">
					<select class="form-control teampro-picker-select"><option>Loading menu...</option></select>
					<input type="number" class="form-control teampro-picker-qty" placeholder="Qty" min="1" style="max-width:100px;" />
					<button class="btn btn-sm btn-default teampro-picker-add-btn"><i class="fa fa-plus"></i> Add</button>
				</div>
				<table class="teampro-table teampro-table-compact" style="margin-top:10px;">
					<thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th></th></tr></thead>
					<tbody class="teampro-item-picker-body">
						<tr><td colspan="4" class="teampro-recent-empty">No items added yet.</td></tr>
					</tbody>
				</table>
			</div>
		`);

		frappe.call({
			method: "delite.delite.page.sales_dashboard.sales_dashboard.get_menu_bundles",
			callback: (r) => {
				if (!r.message) return;
				const options = [
					...r.message.bundles.map((b) => ({ value: b.new_item_code, label: `${b.item_name} (Menu)`, rate: b.rate })),
					...r.message.items.map((i) => ({ value: i.item_code, label: i.item_name, rate: i.standard_rate })),
				];
				this._item_options = options;
				const $select = $wrap.find(".teampro-picker-select");
				$select.html(options.map((o) => `<option value="${o.value}" data-rate="${o.rate || 0}">${frappe.utils.escape_html(o.label)}</option>`).join(""));
			},
		});

		$wrap.find(".teampro-picker-add-btn").on("click", () => {
			const $select = $wrap.find(".teampro-picker-select");
			const item_code = $select.val();
			const label = $select.find("option:selected").text();
			const rate = flt($select.find("option:selected").data("rate"));
			const qty = flt($wrap.find(".teampro-picker-qty").val()) || 1;
			if (!item_code) return;

			this.new_order_items.push({ item_code, item_name: label, qty, rate });
			this.render_item_rows($wrap);
			$wrap.find(".teampro-picker-qty").val("");
		});
	}

	render_item_rows($wrap) {
		const $body = $wrap.find(".teampro-item-picker-body");
		if (!this.new_order_items.length) {
			$body.html(`<tr><td colspan="4" class="teampro-recent-empty">No items added yet.</td></tr>`);
			return;
		}
		$body.html(
			this.new_order_items.map((it, idx) => `
				<tr>
					<td>${frappe.utils.escape_html(it.item_name)}</td>
					<td>${it.qty}</td>
					<td>${frappe.format(it.rate, { fieldtype: "Currency" })}</td>
					<td><i class="fa fa-trash-o teampro-remove-item" data-idx="${idx}" style="cursor:pointer; color:#e63946;"></i></td>
				</tr>
			`).join("")
		);
		$body.find(".teampro-remove-item").on("click", (e) => {
			this.new_order_items.splice($(e.currentTarget).data("idx"), 1);
			this.render_item_rows($wrap);
		});
	}

	submit_new_order(dialog, values) {
		if (!this.new_order_items.length) {
			frappe.msgprint(__("Add at least one menu item to the order."));
			return;
		}
		frappe.call({
			method: "delite.delite.page.sales_dashboard.sales_dashboard.create_sales_order",
			args: {
				customer: values.customer,
				order_date: values.order_date,
				delivery_date: values.delivery_date,
				project_name: values.project_name,
				items: this.new_order_items,
			},
			freeze: true,
			freeze_message: __("Creating order and project warehouse..."),
			callback: (r) => {
				if (r.message) {
					dialog.hide();
					frappe.show_alert({ message: __("Sales Order created"), indicator: "green" });
					this.fetch_orders();
					this.open_order_detail(r.message.name);
				}
			},
			error: () => {
				frappe.show_alert({ message: __("Couldn't create the order"), indicator: "red" });
			},
		});
	}
};

function flt(v) {
	return frappe.utils.flt ? frappe.utils.flt(v) : parseFloat(v) || 0;
}
