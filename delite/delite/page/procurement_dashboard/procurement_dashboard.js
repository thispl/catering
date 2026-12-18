frappe.pages["procurement-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Procurement"),
		single_column: true,
	});

	new TeamproProcurement(wrapper);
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

TeamproProcurement = class TeamproProcurement {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.search = "";
		this.active_tab = "mr";
		this.from_date = "";
		this.to_date = "";
		this.data = {};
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
							<p style="margin-top: 16px; color: #888;">Loading Procurement...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.load_dashboard();
	}

	bind_route_cleanup() {
		if (window._teampro_procurement_cleanup_bound) return;
		window._teampro_procurement_cleanup_bound = true;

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
					<div class="teampro-nav-item ${item.label === "Procurement" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Procurement Dashboard</div>
				<div class="teampro-subtitle">Convert MRP Material Requests into RFQ / PO / PR / PI</div>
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

	// -----------------------------------------------------------------
	// Load + render
	// -----------------------------------------------------------------

	load_dashboard() {
		frappe.call({
			method: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_dashboard_data",
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-empty" style="padding:80px 0;">Couldn't load Procurement. Please try again.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			${this.get_kpi_html()}
			<div class="teampro-section teampro-tabs-section">
				<div class="teampro-tabs">
					<div class="teampro-tab active" data-tab="mr"><i class="fa fa-file-text-o"></i> Material Requests</div>
					<div class="teampro-tab" data-tab="po"><i class="fa fa-shopping-cart"></i> Purchase Orders</div>
					<div class="teampro-tab" data-tab="pr"><i class="fa fa-truck"></i> Purchase Receipts</div>
					<div class="teampro-tab" data-tab="pi"><i class="fa fa-inr"></i> Purchase Invoices</div>
				</div>

				<div class="teampro-tab-content active" data-tab="mr">
					<div class="teampro-proc-tab-header">
						<div class="teampro-section-title"><i class="fa fa-file-text-o"></i> MRP Material Requests (pending PO / RFQ)</div>
						<div class="teampro-proc-actions">
							<div class="teampro-search teampro-proc-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search MR or item..." class="teampro-search-input" data-tab="mr" />
							</div>
							<button class="btn btn-sm teampro-btn-secondary teampro-create-rfq-btn"><i class="fa fa-plus"></i> RFQ</button>
							<button class="btn btn-sm teampro-btn-secondary teampro-create-po-btn"><i class="fa fa-plus"></i> PO</button>
						</div>
					</div>
					<div class="teampro-proc-table-wrap" data-tab="mr"></div>
				</div>

				<div class="teampro-tab-content" data-tab="po" style="display:none;">
					<div class="teampro-proc-tab-header">
						<div class="teampro-section-title"><i class="fa fa-shopping-cart"></i> Purchase Orders (pending PR)</div>
						<div class="teampro-proc-actions">
							<div class="teampro-search teampro-proc-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search PO or item..." class="teampro-search-input" data-tab="po" />
							</div>
							<button class="btn btn-sm teampro-btn-secondary teampro-create-pr-btn"><i class="fa fa-plus"></i> PR</button>
						</div>
					</div>
					<div class="teampro-proc-table-wrap" data-tab="po"></div>
				</div>

				<div class="teampro-tab-content" data-tab="pr" style="display:none;">
					<div class="teampro-proc-tab-header">
						<div class="teampro-section-title"><i class="fa fa-truck"></i> Purchase Receipts (pending PI)</div>
						<div class="teampro-proc-actions">
							<div class="teampro-search teampro-proc-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search PR or item..." class="teampro-search-input" data-tab="pr" />
							</div>
							<button class="btn btn-sm teampro-btn-secondary teampro-create-pi-btn"><i class="fa fa-plus"></i> PI</button>
						</div>
					</div>
					<div class="teampro-proc-table-wrap" data-tab="pr"></div>
				</div>

				<div class="teampro-tab-content" data-tab="pi" style="display:none;">
					<div class="teampro-proc-tab-header">
						<div class="teampro-section-title"><i class="fa fa-inr"></i> Purchase Invoices (outstanding)</div>
						<div class="teampro-proc-actions">
							<div class="teampro-search teampro-proc-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search PI or item..." class="teampro-search-input" data-tab="pi" />
							</div>
						</div>
					</div>
					<div class="teampro-proc-table-wrap" data-tab="pi"></div>
				</div>
			</div>
		`);
		this.init_datepickers();
		this.bind_page_events();
		this.load_tab("mr");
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

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ label: "MR Pending", data: k.mr_pending, icon: "fa-file-text-o", color: "#000081", route: ["List", "Material Request"] },
			{ label: "Open RFQ", data: k.rfq_pending, icon: "fa-envelope-o", color: "#7c3aed", route: ["List", "Request for Quotation"] },
			{ label: "Quotation Pending", data: k.quotation_pending, icon: "fa-file-text", color: "#f4a261", route: ["List", "Supplier Quotation"] },
			{ label: "Open PO", data: k.po_pending, icon: "fa-shopping-cart", color: "#2a9d8f", route: ["List", "Purchase Order"] },
			{ label: "PR Pending", data: k.pr_pending, icon: "fa-truck", color: "#4f7cac", route: ["List", "Purchase Receipt"] },
			{ label: "PI Pending", data: k.pi_pending, icon: "fa-inr", color: "#e63946", route: ["List", "Purchase Invoice"] },
		];
		return `
			<div class="teampro-kpi-grid teampro-kpi-grid-6">
				${cards.map((c) => `
					<div class="teampro-kpi-card teampro-kpi-clickable" data-route='${JSON.stringify(c.route)}'>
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

	// -----------------------------------------------------------------
	// Date pickers
	// -----------------------------------------------------------------

	init_datepickers() {
		const $from = this.page.find(".teampro-date-from");
		const $to = this.page.find(".teampro-date-to");
		if (!$from.length) return;
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_tab(this.active_tab); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_tab(this.active_tab); });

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
	// Tabs
	// -----------------------------------------------------------------

	load_tab(tab) {
		const $wrap = this.page.find(`.teampro-proc-table-wrap[data-tab="${tab}"]`);
		const method_map = {
			mr: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_material_requests",
			po: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_purchase_orders",
			pr: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_purchase_receipts",
			pi: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_purchase_invoices",
		};
		const method = method_map[tab];
		const search = this.page.find(`.teampro-search-input[data-tab="${tab}"]`).val() || "";

		$wrap.html(`<div class="teampro-loading" style="padding: 60px 0;"><div class="teampro-spinner"></div></div>`);

		frappe.call({
			method,
			args: { search, from_date: this.from_date, to_date: this.to_date, limit: 50, start: 0 },
			callback: (r) => {
				if (r.message) this[`_${tab}_rows`] = r.message.rows;
				this.render_tab_table(tab, r.message ? r.message.rows : []);
			},
			error: () => {
				$wrap.html(`<div class="teampro-empty">Couldn't load ${this._tab_label(tab)}.</div>`);
			},
		});
	}

	_tab_label(tab) {
		return { mr: "Material Requests", po: "Purchase Orders", pr: "Purchase Receipts", pi: "Purchase Invoices" }[tab] || tab.toUpperCase();
	}

	render_tab_table(tab, rows) {
		const $wrap = this.page.find(`.teampro-proc-table-wrap[data-tab="${tab}"]`);
		if (!rows.length) {
			$wrap.html(`<div class="teampro-empty">No ${this._tab_label(tab)} found.</div>`);
			return;
		}

		const headers = {
			mr: [{ key: "name", label: "MR" }, { key: "transaction_date", label: "Date" }, { key: "status", label: "Status" }, { key: "items", label: "Items" }, { key: "total_qty", label: "Total Qty" }],
			po: [{ key: "name", label: "PO" }, { key: "transaction_date", label: "Date" }, { key: "supplier", label: "Supplier" }, { key: "status", label: "Status" }, { key: "per_received", label: "% Received" }, { key: "per_billed", label: "% Billed" }],
			pr: [{ key: "name", label: "PR" }, { key: "posting_date", label: "Date" }, { key: "supplier", label: "Supplier" }, { key: "status", label: "Status" }, { key: "per_billed", label: "% Billed" }, { key: "items", label: "Items" }],
			pi: [{ key: "name", label: "PI" }, { key: "posting_date", label: "Date" }, { key: "supplier", label: "Supplier" }, { key: "status", label: "Status" }, { key: "outstanding_amount", label: "Outstanding" }, { key: "grand_total", label: "Grand Total" }],
		}[tab];

		const doctype_map = { mr: "Material Request", po: "Purchase Order", pr: "Purchase Receipt", pi: "Purchase Invoice" };

		$wrap.html(`
			<table class="teampro-table teampro-selectable-table" data-tab="${tab}">
				<thead>
					<tr>${headers.map((h) => `<th>${h.label}</th>`).join("")}</tr>
				</thead>
				<tbody>
					${rows.map((r) => `
						<tr class="teampro-table-row" data-name="${r.name}">
							${headers.map((h) => {
								let val = r[h.key];
								if ((h.key === "transaction_date" || h.key === "posting_date") && val) val = frappe.datetime.str_to_user(val);
								if (h.key === "outstanding_amount" || h.key === "grand_total") val = frappe.format(val, { fieldtype: "Currency" }, { inline: 1 });
								if (h.key === "status") {
									const badgeColor = r.docstatus == 0 ? "#f4a261" : (r.status === "Draft" ? "#94a3b8" : "#2a9d8f");
									return `<td><span class="teampro-status-badge" style="background:${badgeColor};">${r.status}</span></td>`;
								}
								return `<td>${frappe.utils.escape_html(val || "-")}</td>`;
							}).join("")}
						</tr>
					`).join("")}
				</tbody>
			</table>
		`);

		$wrap.find(".teampro-table-row").on("click", function () {
			frappe.set_route("Form", doctype_map[tab], $(this).data("name"));
		});
	}

	open_create_dialog(kind) {
		const action_map = {
			rfq: { source: "mr", label: "Material Request", pending_for: "rfq" },
			po: { source: "mr", label: "Material Request", pending_for: "po" },
			pr: { source: "po", label: "Purchase Order", pending_for: "pr" },
			pi: { source: "pr", label: "Purchase Receipt", pending_for: "pi" },
		};
		const cfg = action_map[kind];
		const tab = cfg.source;
		const source_label = cfg.label;
		const action_label = kind.toUpperCase();

		const method_map = {
			mr: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_material_requests",
			po: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_purchase_orders",
			pr: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_purchase_receipts",
		};

		const dialog = new frappe.ui.Dialog({
			title: __("Create {0} — Select {1}", [action_label, source_label]),
			fields: [
				{
					fieldtype: "HTML",
					fieldname: "list_html",
					options: `<div class="teampro-dialog-list-wrap" style="max-height: 320px; overflow-y: auto;"></div>`,
				},
			],
			primary_action_label: __("Create {0}", [action_label]),
			primary_action: () => {
				const selected = $(dialog.body).find(".teampro-dialog-list .teampro-table-row.selected").data("name");
				if (!selected) {
					frappe.show_alert({ message: __("Please select a {0}", [source_label]), indicator: "orange" });
					return;
				}
				dialog.hide();
				this.create_document(kind, selected);
			},
		});

		dialog.show();
		const $wrap = $(dialog.body).find(".teampro-dialog-list-wrap");
		$wrap.html(`<div class="teampro-loading" style="padding: 40px 0;"><div class="teampro-spinner"></div></div>`);

		const args = { search: "", from_date: this.from_date, to_date: this.to_date, limit: 100, start: 0 };
		if (cfg.pending_for) args.pending_for = cfg.pending_for;

		frappe.call({
			method: method_map[tab],
			args,
			callback: (r) => {
				const rows = (r.message && r.message.rows) || [];
				if (!rows.length) {
					$wrap.html(`<div class="teampro-empty">No ${source_label}s available.</div>`);
					return;
				}
				$wrap.html(this.get_dialog_list_html(tab, rows));
				$wrap.find(".teampro-table-row").on("click", function () {
					$wrap.find(".teampro-table-row").removeClass("selected");
					$(this).addClass("selected");
				});
			},
		});
	}

	get_dialog_list_html(tab, rows) {
		const headers = {
			mr: [{ key: "name", label: "MR" }, { key: "transaction_date", label: "Date" }, { key: "status", label: "Status" }],
			po: [{ key: "name", label: "PO" }, { key: "transaction_date", label: "Date" }, { key: "supplier", label: "Supplier" }],
			pr: [{ key: "name", label: "PR" }, { key: "posting_date", label: "Date" }, { key: "supplier", label: "Supplier" }],
		}[tab];

		return `
			<table class="teampro-table teampro-dialog-list" data-tab="${tab}">
				<thead>
					<tr>${headers.map((h) => `<th>${h.label}</th>`).join("")}</tr>
				</thead>
				<tbody>
					${rows.map((r) => `
						<tr class="teampro-table-row" data-name="${r.name}">
							${headers.map((h) => {
								let val = r[h.key];
								if ((h.key === "transaction_date" || h.key === "posting_date") && val) val = frappe.datetime.str_to_user(val);
								return `<td>${frappe.utils.escape_html(val || "-")}</td>`;
							}).join("")}
						</tr>
					`).join("")}
				</tbody>
			</table>
		`;
	}

	create_document(kind, source_name) {
		const methods = {
			rfq: "delite.delite.page.procurement_dashboard.procurement_dashboard.create_rfq_from_mr",
			po: "delite.delite.page.procurement_dashboard.procurement_dashboard.create_po_from_mr",
			pr: "delite.delite.page.procurement_dashboard.procurement_dashboard.create_pr_from_po",
			pi: "delite.delite.page.procurement_dashboard.procurement_dashboard.create_pi_from_pr",
		};

		const args_map = {
			rfq: { mr_name: source_name },
			po: { mr_name: source_name },
			pr: { po_name: source_name },
			pi: { pr_name: source_name },
		};

		frappe.call({
			method: methods[kind],
			args: args_map[kind],
			freeze: true,
			freeze_message: __("Creating {0}...", [kind.toUpperCase()]),
			callback: (r) => {
				if (r.message) {
					frappe.model.sync(r.message);
					frappe.set_route("Form", r.message.doctype, r.message.name);
				}
			},
			error: (r) => {
				frappe.show_alert({ message: r.message || __("Could not create {0}", [kind.toUpperCase()]), indicator: "red" });
			},
		});
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");

		$content.find(".teampro-kpi-clickable").on("click", function () {
			const route = JSON.parse($(this).attr("data-route"));
			frappe.set_route(...route);
		});

		$content.find(".teampro-tab").on("click", (e) => {
			const tab = $(e.currentTarget).data("tab");
			$content.find(".teampro-tab").removeClass("active");
			$content.find(".teampro-tab-content").removeClass("active").hide();
			$(e.currentTarget).addClass("active");
			$content.find(`.teampro-tab-content[data-tab="${tab}"]`).addClass("active").show();
			this.active_tab = tab;
			this.load_tab(tab);
		});

		$content.find(".teampro-proc-search .teampro-search-input").on("keyup", (e) => {
			clearTimeout(this._search_debounce);
			const tab = $(e.currentTarget).data("tab");
			this._search_debounce = setTimeout(() => this.load_tab(tab), 300);
		});

		$content.find(".teampro-create-rfq-btn").on("click", () => this.open_create_dialog("rfq"));
		$content.find(".teampro-create-po-btn").on("click", () => this.open_create_dialog("po"));
		$content.find(".teampro-create-pr-btn").on("click", () => this.open_create_dialog("pr"));
		$content.find(".teampro-create-pi-btn").on("click", () => this.open_create_dialog("pi"));
	}
};
