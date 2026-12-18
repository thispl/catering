frappe.pages["finance-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Finance"),
		single_column: true,
	});

	new TeamproFinance(wrapper);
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

TeamproFinance = class TeamproFinance {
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
							<p style="margin-top: 16px; color: #888;">Loading Finance...</p>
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
		if (window._teampro_finance_cleanup_bound) return;
		window._teampro_finance_cleanup_bound = true;

		const DASHBOARDS = ["management-dashboard", "crm-dashboard", "menu-setup-dashboard", "sales-dashboard", "scheduling-dashboard", "mrp-dashboard", "procurement-dashboard", "inventory-dashboard", "cooking-dashboard", "delivery-billing-dashboard", "finance-dashboard", "hr-payroll-dashboard", "reports-dashboard", "settings-dashboard"];

		// const ensure_list_style = () => {
		// 	if (!$("#teampro-list-style").length) {
		// 		$("<style id='teampro-list-style'>")
		// 			.text(`
		// 				body.teampro-list-fullscreen .body-sidebar-container,
		// 				body.teampro-list-fullscreen .body-sidebar,
		// 				body.teampro-list-fullscreen .workspace-sidebar,
		// 				body.teampro-list-fullscreen .standard-sidebar-wrapper {
		// 					display: none !important;
		// 				}
		// 			`)
		// 			.appendTo("head");
		// 	}
		// };
		const ensure_list_style = () => {
			if (!$("#teampro-list-style").length) {
				$("<style id='teampro-list-style'>")
					.text(`
						body.teampro-list-fullscreen .body-sidebar-container,
						body.teampro-list-fullscreen .body-sidebar,
						body.teampro-list-fullscreen .workspace-sidebar,
						body.teampro-list-fullscreen .standard-sidebar-wrapper,
						body.teampro-list-fullscreen .layout-side-section {
							display: none !important;
						}
					`)
					.appendTo("head");
			}
		};

		// const apply = () => {
		// 	const route = frappe.get_route_str();
		// 	const is_dashboard = DASHBOARDS.includes(route);
		// 	const route_arr = frappe.get_route();
		// const workspace_name = (route_arr[1] || "").toLowerCase().replace(/[\s_-]/g, "");
		// const is_target_workspace = route_arr[0]?.toLowerCase() === "workspaces" && (workspace_name === "invoicing" || workspace_name === "financialreports");
		// 	ensure_list_style();

		// 	if (is_dashboard) {
		// 		$("body").removeClass("teampro-list-fullscreen").addClass("teampro-fullscreen");
		// 		$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head, .layout-side-section").hide();
		// 	} else if (route.startsWith("List/") || route.startsWith("Form/") || is_target_workspace) {
		// 		$("body").removeClass("teampro-fullscreen").addClass("teampro-list-fullscreen");
		// 		$("#navbar, .navbar, .page-head, .layout-side-section").show();
		// 		$(".body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper").hide();
		// 	if (is_target_workspace) {
		// 		if (frappe.container && frappe.container.page && frappe.container.page.page) frappe.container.page.page.hide_sidebar = true;
		// 		if (frappe.app && frappe.app.sidebar) frappe.app.sidebar.toggle(true);
		// 	}
		// 	} else {
		// 		$("body").removeClass("teampro-fullscreen teampro-list-fullscreen");
		// 		$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head, .layout-side-section").show();
		// 	}
		// };


		const apply = () => {
			const route = frappe.get_route_str();
			const route_arr = frappe.get_route();

			const is_dashboard = DASHBOARDS.includes(route);

			const workspace_name = (route_arr[1] || "")
				.toLowerCase()
				.replace(/[\s_-]/g, "");

			const is_target_workspace =
				route_arr[0]?.toLowerCase() === "workspaces" &&
				(
					workspace_name === "invoicing" ||
					workspace_name === "financialreports"
				);

			ensure_list_style();

			if (is_dashboard) {

				$("body")
					.removeClass("teampro-list-fullscreen")
					.addClass("teampro-fullscreen");

				$(
					"#navbar, .navbar, .body-sidebar-container, .body-sidebar, " +
					".workspace-sidebar, .standard-sidebar-wrapper, " +
					".page-head, .layout-side-section"
				).hide();

			} else if (
				route.startsWith("List/") ||
				route.startsWith("Form/") ||
				is_target_workspace
			) {

				$("body")
					.removeClass("teampro-fullscreen")
					.addClass("teampro-list-fullscreen");

				$("#navbar, .navbar, .page-head").show();

				$(
					".body-sidebar-container, .body-sidebar, " +
					".workspace-sidebar, .standard-sidebar-wrapper, " +
					".layout-side-section"
				).hide();

				// Specifically for Invoicing / Financial Reports workspace
				if (is_target_workspace) {

					if (
						frappe.container &&
						frappe.container.page &&
						frappe.container.page.page
					) {
						frappe.container.page.page.hide_sidebar = true;
					}

					if (frappe.app && frappe.app.sidebar) {
						frappe.app.sidebar.toggle(true);
					}

					// Workspace sidebar can render after route change
					setTimeout(() => {
						$(
							".body-sidebar-container, .body-sidebar, " +
							".workspace-sidebar, .standard-sidebar-wrapper, " +
							".layout-side-section"
						).hide();
					}, 100);

					setTimeout(() => {
						$(
							".body-sidebar-container, .body-sidebar, " +
							".workspace-sidebar, .standard-sidebar-wrapper, " +
							".layout-side-section"
						).hide();
					}, 500);
				}

			} else {

				$("body").removeClass(
					"teampro-fullscreen teampro-list-fullscreen"
				);

				$(
					"#navbar, .navbar, .body-sidebar-container, .body-sidebar, " +
					".workspace-sidebar, .standard-sidebar-wrapper, " +
					".page-head, .layout-side-section"
				).show();
			}
		};

		// frappe.router.on("change", apply);
		// $(window).on("popstate", () => setTimeout(apply, 100));
		// apply();
		frappe.router.on("change", () => {
			apply();

			setTimeout(apply, 100);
			setTimeout(apply, 500);
		});

		$(window).on("popstate", () => {
				setTimeout(apply, 100);
				setTimeout(apply, 500);
			});

			apply();
		}

	get_sidebar_html() {
		return `
			<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
			<nav class="teampro-nav">
				${window.TeamproNavItems.map((item) => `
					<div class="teampro-nav-item ${item.label === "Finance" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Finance</div>
				<div class="teampro-subtitle">To be invoiced, received, outstanding and overdue</div>
			</div>
			<div class="teampro-topbar-right">
				<button class="btn btn-sm btn-default teampro-open-workspace-btn" data-workspace="Invoicing"><i class="fa fa-file-text-o"></i> Invoicing</button>
				<button class="btn btn-sm btn-default teampro-open-workspace-btn" data-workspace="Financial Reports" style="margin-right: 12px;"><i class="fa fa-bar-chart"></i> Financial Reports</button>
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
		this.page.off("click.teampro").on("click.teampro", ".teampro-nav-item", (e) => {
			const route = $(e.currentTarget).data("route");
			if (route && route.length) {
				frappe.set_route(...route);
			}
		});
		this.page.find(".teampro-open-workspace-btn").on("click", (e) => {
			frappe.set_route("Workspaces", $(e.currentTarget).data("workspace"));
		});
	}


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
			method: "delite.delite.page.finance_dashboard.finance_dashboard.get_dashboard_data",
			args: { search: this.search, from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load Finance data.</div>`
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
					<div class="teampro-tab active" data-tab="sales"><i class="fa fa-file-text-o"></i> Sales Invoices</div>
					<div class="teampro-tab" data-tab="purchase"><i class="fa fa-shopping-bag"></i> Purchase Invoices</div>
				</div>
				<div class="teampro-tab-content active" data-tab="sales">
					<div class="teampro-section teampro-mr-header">
						<div class="teampro-sched-title"><i class="fa fa-file-text-o"></i> Sales Invoices</div>
						<div class="teampro-mrp-actions">
							<div class="teampro-search teampro-crm-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search customer..." class="teampro-search-input" data-tab="sales" />
							</div>
							<button class="btn btn-sm btn-default teampro-create-pe-header-btn"><i class="fa fa-inr"></i> Create PE</button>
							<button class="btn btn-sm btn-default teampro-create-je-btn"><i class="fa fa-book"></i> Create JE</button>
						</div>
					</div>
					<div class="teampro-finance-table-wrap" data-tab="sales"></div>
				</div>
				<div class="teampro-tab-content" data-tab="purchase" style="display:none;">
					<div class="teampro-section teampro-mr-header">
						<div class="teampro-sched-title"><i class="fa fa-shopping-bag"></i> Purchase Invoices</div>
						<div class="teampro-mrp-actions">
							<div class="teampro-search teampro-crm-search">
								<i class="fa fa-search"></i>
								<input type="text" placeholder="Search supplier..." class="teampro-search-input" data-tab="purchase" />
							</div>
							<button class="btn btn-sm btn-default teampro-create-pe-header-btn"><i class="fa fa-inr"></i> Create PE</button>
							<button class="btn btn-sm btn-default teampro-create-je-btn"><i class="fa fa-book"></i> Create JE</button>
						</div>
					</div>
					<div class="teampro-finance-table-wrap" data-tab="purchase"></div>
				</div>
			</div>
		`);
		this.bind_page_events();
		this.render_sales_table(this.data.sales_rows);
		this.render_purchase_table(this.data.purchase_rows);
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const sales_cards = [
			{ label: "To Be Invoiced", data: k.to_be_invoiced, icon: "fa-file-text-o", color: "#4f7cac" },
			{ label: "Received", data: k.received, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "Outstanding", data: k.outstanding, icon: "fa-clock-o", color: "#f4a261" },
			{ label: "Overdue", data: k.overdue, icon: "fa-exclamation-circle", color: "#e63946" },
		];
		const purchase_cards = [
			{ label: "To Be Billed", data: k.to_be_billed, icon: "fa-file-text-o", color: "#7c3aed" },
			{ label: "Paid", data: k.pi_paid, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "Payable", data: k.pi_outstanding, icon: "fa-clock-o", color: "#f4a261" },
			{ label: "Overdue", data: k.pi_overdue, icon: "fa-exclamation-circle", color: "#e63946" },
		];
		const render_cards = (cards) => cards.map((c) => `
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
		`).join("");
		return `
			<div style="margin-bottom: 8px; font-size: 12px; font-weight: 600; color: #666; text-transform: uppercase; letter-spacing: 0.5px;">Sales</div>
			<div class="teampro-kpi-row" style="grid-template-columns: repeat(6, 1fr); margin-bottom: 16px;">
				${render_cards(sales_cards)}
			</div>
			<div style="margin-bottom: 8px; font-size: 12px; font-weight: 600; color: #666; text-transform: uppercase; letter-spacing: 0.5px;">Purchase</div>
			<div class="teampro-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${render_cards(purchase_cards)}
			</div>
		`;
	}

	render_sales_table(rows) {
		const $wrap = this.page.find('.teampro-finance-table-wrap[data-tab="sales"]');
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No sales invoices found.</div>`);
			return;
		}
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Sales Order</th><th>Customer</th><th>Delivery Note</th>
							<th>Invoice</th><th>Amount</th><th>Status</th><th class="teampro-actions-col">Actions</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((r) => `
							<tr>
								<td>${r.sales_order}</td>
								<td>${frappe.utils.escape_html(r.customer)}</td>
								<td>${r.delivery_note}</td>
								<td><strong>${r.invoice}</strong></td>
								<td>${r.amount}</td>
								<td><span class="teampro-status-badge" style="background:${r.status === "Paid" ? "#2a9d8f" : r.status === "Overdue" ? "#e63946" : r.status === "Cancelled" ? "#94a3b8" : "#f4a261"};">${r.status}</span></td>
								<td class="teampro-actions-col">
									<button class="btn btn-xs teampro-row-action-btn teampro-view-inv" data-inv="${r.invoice}" title="View"><i class="fa fa-eye"></i></button>
									<button class="btn btn-xs teampro-row-action-btn teampro-create-pe" data-doctype="Sales Invoice" data-inv="${r.invoice}" title="Create Payment Entry"><i class="fa fa-inr"></i></button>
									<button class="btn btn-xs teampro-row-action-btn teampro-create-je-row" title="Create Journal Entry"><i class="fa fa-book"></i></button>
								</td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".teampro-view-inv").on("click", (e) => {
			frappe.set_route("Form", "Sales Invoice", $(e.currentTarget).data("inv"));
		});
		$wrap.find(".teampro-create-pe").on("click", (e) => this.create_payment_entry($(e.currentTarget).data("doctype"), $(e.currentTarget).data("inv")));
		$wrap.find(".teampro-create-je-row").on("click", (e) => this.create_journal_entry());
	}

	render_purchase_table(rows) {
		const $wrap = this.page.find('.teampro-finance-table-wrap[data-tab="purchase"]');
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No purchase invoices found.</div>`);
			return;
		}
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Purchase Order</th><th>Supplier</th>
							<th>Invoice</th><th>Amount</th><th>Status</th><th class="teampro-actions-col">Actions</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((r) => `
							<tr>
								<td>${r.purchase_order}</td>
								<td>${frappe.utils.escape_html(r.supplier)}</td>
								<td><strong>${r.invoice}</strong></td>
								<td>${r.amount}</td>
								<td><span class="teampro-status-badge" style="background:${r.status === "Paid" ? "#2a9d8f" : r.status === "Overdue" ? "#e63946" : r.status === "Cancelled" ? "#94a3b8" : "#f4a261"};">${r.status}</span></td>
								<td class="teampro-actions-col">
									<button class="btn btn-xs teampro-row-action-btn teampro-view-pi" data-inv="${r.invoice}" title="View"><i class="fa fa-eye"></i></button>
									<button class="btn btn-xs teampro-row-action-btn teampro-create-pe" data-doctype="Purchase Invoice" data-inv="${r.invoice}" title="Create Payment Entry"><i class="fa fa-inr"></i></button>
									<button class="btn btn-xs teampro-row-action-btn teampro-create-je-row" title="Create Journal Entry"><i class="fa fa-book"></i></button>
								</td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".teampro-view-pi").on("click", (e) => {
			frappe.set_route("Form", "Purchase Invoice", $(e.currentTarget).data("inv"));
		});
		$wrap.find(".teampro-create-pe").on("click", (e) => this.create_payment_entry($(e.currentTarget).data("doctype"), $(e.currentTarget).data("inv")));
		$wrap.find(".teampro-create-je-row").on("click", (e) => this.create_journal_entry());
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");
		let debounce;
		$content.find(".teampro-mr-header .teampro-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.load_dashboard();
			}, 300);
		});
		$content.find(".teampro-create-pe-header-btn").on("click", () => {
			frappe.new_doc("Payment Entry");
		});
		$content.find(".teampro-create-je-btn").on("click", () => {
			frappe.new_doc("Journal Entry");
		});
		$content.find(".teampro-tab").on("click", (e) => {
			const tab = $(e.currentTarget).data("tab");
			$content.find(".teampro-tab").removeClass("active");
			$(e.currentTarget).addClass("active");
			$content.find(".teampro-tab-content").removeClass("active").hide();
			$content.find(`.teampro-tab-content[data-tab="${tab}"]`).addClass("active").show();
		});
	}

	create_payment_entry(invoice_doctype, invoice_name) {
		frappe.call({
			method: "delite.delite.page.finance_dashboard.finance_dashboard.make_payment_entry",
			args: { invoice_doctype, invoice_name },
			freeze: true,
			freeze_message: __("Creating Payment Entry..."),
			callback: (r) => {
				if (r.message && r.message.payment_entry) {
					frappe.set_route("Form", "Payment Entry", r.message.payment_entry);
				}
			},
			error: () => {
				frappe.show_alert({ message: __("Could not create Payment Entry"), indicator: "red" });
			},
		});
	}

	create_journal_entry() {
		frappe.call({
			method: "delite.delite.page.finance_dashboard.finance_dashboard.make_journal_entry",
			freeze: true,
			freeze_message: __("Creating Journal Entry..."),
			callback: (r) => {
				if (r.message && r.message.journal_entry) {
					frappe.set_route("Form", "Journal Entry", r.message.journal_entry);
				}
			},
			error: () => {
				frappe.show_alert({ message: __("Could not create Journal Entry"), indicator: "red" });
			},
		});
	}
};
