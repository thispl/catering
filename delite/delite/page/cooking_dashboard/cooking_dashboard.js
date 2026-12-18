frappe.pages["cooking-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Cooking"),
		single_column: true,
	});

	new TeamproCooking(wrapper);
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

TeamproCooking = class TeamproCooking {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.planning_date = frappe.datetime.get_today();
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
							<p style="margin-top: 16px; color: #888;">Loading Cooking Queue...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.init_datepickers();
		this.load_queue();
	}

	bind_route_cleanup() {
		if (window._teampro_cook_cleanup_bound) return;
		window._teampro_cook_cleanup_bound = true;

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
					<div class="teampro-nav-item ${item.label === "Production / Cooking" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">Cooking Dashboard</div>
				<div class="teampro-subtitle">Today's cooking queue</div>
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
		$from.on("change", (e) => { this.from_date = e.target.value; this.load_queue(); });
		$to.on("change", (e) => { this.to_date = e.target.value; this.load_queue(); });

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

	load_queue() {
		frappe.call({
			method: "delite.delite.page.cooking_dashboard.cooking_dashboard.get_dashboard_data",
			args: { planning_date: this.planning_date, from_date: this.from_date, to_date: this.to_date },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load the cooking queue.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			${this.get_kpi_html()}
			<div class="teampro-cook-grid">
				${this.data.rows.length ? this.data.rows.map((r) => this.get_card_html(r)).join("") : `
					<div class="teampro-section teampro-recent-empty" style="grid-column: 1 / -1;">Nothing scheduled to cook today.</div>
				`}
			</div>
		`);
		this.bind_page_events();
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ label: "Scheduled", data: k.scheduled, icon: "fa-calendar-check-o", color: "#4f7cac" },
			{ label: "RM Ready", data: k.rm_ready, icon: "fa-check-square-o", color: "#2a9d8f" },
			{ label: "Cooking", data: k.cooking, icon: "fa-fire", color: "#f4a261" },
			{ label: "Completed", data: k.completed, icon: "fa-check-circle", color: "#7c3aed" },
			{ label: "RM Waiting", data: k.rm_waiting, icon: "fa-clock-o", color: "#e63946" },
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

	get_card_html(r) {
		const status_meta = {
			not_started: r.rm_status === "ready"
				? { label: "RM READY", color: "#2a9d8f" }
				: { label: "RM WAITING", color: "#e63946" },
			cooking: { label: "COOKING", color: "#f4a261" },
			completed: { label: "COMPLETED", color: "#7c3aed" },
		};
		const meta = status_meta[r.cooking_status];

		let action_html = "";
		if (r.cooking_status === "not_started") {
			action_html = r.rm_status === "ready"
				? `<button class="btn teampro-cook-btn teampro-start-btn" data-row='${this.row_json(r)}'><i class="fa fa-fire"></i> Start Cooking</button>`
				: `<button class="btn teampro-cook-btn teampro-cook-btn-disabled" disabled><i class="fa fa-clock-o"></i> Waiting on Raw Materials</button>`;
		} else if (r.cooking_status === "cooking") {
			action_html = `<button class="btn teampro-cook-btn teampro-complete-btn" data-work-order="${r.work_order}"><i class="fa fa-check"></i> Complete Cooking</button>`;
		} else {
			action_html = `<div class="teampro-cook-done"><i class="fa fa-check-circle"></i> Done</div>`;
		}

		return `
			<div class="teampro-cook-card">
				<div class="teampro-cook-card-top">
					<span class="teampro-status-badge" style="background:${meta.color};">${meta.label}</span>
					<span class="teampro-cook-so">${r.sales_order}</span>
				</div>
				<div class="teampro-cook-dish">${frappe.utils.escape_html(r.item_code)}</div>
				<div class="teampro-cook-qty">${r.qty} Meals</div>
				<div class="teampro-cook-customer">${frappe.utils.escape_html(r.customer_name)}</div>
				${!r.has_bom ? `<div class="teampro-cook-warning"><i class="fa fa-exclamation-triangle"></i> No recipe set up</div>` : ""}
				${action_html}
			</div>
		`;
	}

	row_json(r) {
		return JSON.stringify({
			sales_order: r.sales_order,
			sales_order_item: r.sales_order_item,
			item_code: r.item_code,
			qty: r.qty,
			warehouse: r.warehouse,
			customer_name: r.customer_name,
			schedule_date: r.schedule_date,
		}).replace(/'/g, "&apos;");
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");

		$content.find(".teampro-start-btn").on("click", (e) => {
			const row = JSON.parse($(e.currentTarget).attr("data-row").replace(/&apos;/g, "'"));
			this.open_cooking_dialog(row);
		});

		$content.find(".teampro-complete-btn").on("click", (e) => {
			this.complete_cooking($(e.currentTarget).data("work-order"), $(e.currentTarget));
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
				this.cook_dish(values, row.sales_order_item, row.schedule_date);
			},
		});
		dialog.show();
	}

	cook_dish(values, sales_order_item, schedule_date) {
		frappe.call({
			method: "delite.delite.page.cooking_dashboard.cooking_dashboard.cook_dish",
			args: {
				sales_order: values.sales_order,
				sales_order_item: sales_order_item,
				item_code: values.item_code,
				qty: values.qty,
				warehouse: values.warehouse,
				schedule_date: schedule_date,
			},
			freeze: true,
			freeze_message: __("Cooking and creating stock entry..."),
			callback: (r) => {
				if (r.message) {
					frappe.show_alert({
						message: __("Cooked — Work Order: {0}, Stock Entry: {1}", [r.message.work_order, r.message.stock_entry]),
						indicator: "green",
					});
					this.load_queue();
				}
			},
			error: () => {
				frappe.show_alert({ message: __("Could not complete cooking"), indicator: "red" });
				this.load_queue();
			},
		});
	}

	complete_cooking(work_order, $btn) {
		frappe.confirm(
			__("Mark this as completed? This will update the finished dish stock."),
			() => {
				$btn.prop("disabled", true).html(`<i class="fa fa-spinner fa-spin"></i> Completing...`);
				frappe.call({
					method: "delite.delite.page.cooking_dashboard.cooking_dashboard.complete_cooking",
					args: { work_order },
					freeze: true,
					freeze_message: __("Updating stock..."),
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: __("Cooking completed"), indicator: "green" });
							this.load_queue();
						}
					},
					error: () => {
						frappe.show_alert({ message: __("Couldn't complete cooking"), indicator: "red" });
						this.load_queue();
					},
				});
			}
		);
	}
};
