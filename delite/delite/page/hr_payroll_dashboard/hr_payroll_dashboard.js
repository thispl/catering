frappe.pages["hr-payroll-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO HR & Payroll"),
		single_column: true,
	});

	new TeamproHRPayroll(wrapper);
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

TeamproHRPayroll = class TeamproHRPayroll {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.search = "";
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
							<p style="margin-top: 16px; color: #888;">Loading HR & Payroll...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.load_dashboard();
	}

	bind_route_cleanup() {
		if (window._teampro_hr_payroll_cleanup_bound) return;
		window._teampro_hr_payroll_cleanup_bound = true;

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

	get_sidebar_html() {
		return `
			<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
			<nav class="teampro-nav">
				${window.TeamproNavItems.map((item) => `
					<div class="teampro-nav-item ${item.label === "HR & Payroll" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="teampro-title">HR & Payroll</div>
				<div class="teampro-subtitle">Employees, attendance, leaves and payroll</div>
			</div>
			<div class="teampro-topbar-right">
				<button class="btn btn-sm teampro-btn-primary teampro-add-emp-btn"><i class="fa fa-plus"></i> Add Employee</button>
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
	}

	load_dashboard() {
		frappe.call({
			method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.get_dashboard_data",
			args: { search: this.search },
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load HR data.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			${this.get_kpi_html()}
			<div class="teampro-section teampro-mr-header">
				<div class="teampro-sched-title"><i class="fa fa-users"></i> Employees</div>
				<div class="teampro-mrp-actions">
					<div class="teampro-search teampro-crm-search">
						<i class="fa fa-search"></i>
						<input type="text" placeholder="Search employee..." class="teampro-search-input" />
					</div>
				</div>
			</div>
			<div class="teampro-delivery-table-wrap"></div>
		`);
		this.bind_page_events();
		this.render_table(this.data.rows);
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ key: "employees", label: "Employees", data: k.employees, icon: "fa-users", color: "#4f7cac" },
			{ key: "attendance", label: "Attendance", data: k.attendance, icon: "fa-check-square-o", color: "#2a9d8f", create: "Attendance" },
			{ key: "leaves", label: "Leaves", data: k.leaves, icon: "fa-calendar-times-o", color: "#f4a261", create: "Leave" },
			{ key: "permission", label: "Permission", data: k.permission, icon: "fa-unlock-alt", color: "#00004d", create: "Permission" },
			{ key: "overtime", label: "Overtime", data: k.overtime, icon: "fa-clock-o", color: "#e63946", create: "Overtime" },
			{ key: "payroll", label: "Payroll", data: k.payroll, icon: "fa-money", color: "#00004d" },
		];
		return `
			<div class="teampro-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="teampro-kpi-card teampro-kpi-clickable" data-key="${c.key}">
						<div class="teampro-kpi-top" style="justify-content:space-between;">
							<div style="display:flex;align-items:center;gap:10px;">
								<div class="teampro-kpi-icon" style="background: ${c.color}1f; color: ${c.color};">
									<i class="fa ${c.icon}"></i>
								</div>
								<div class="teampro-kpi-label">${c.label}</div>
							</div>
							${c.create ? `<button class="btn btn-xs teampro-btn-secondary teampro-kpi-new" data-key="${c.key}" data-create="${c.create}" title="Create ${c.create}"><i class="fa fa-plus"></i></button>` : ""}
						</div>
						<div class="teampro-kpi-value">${c.data.value}</div>
						<div class="teampro-kpi-trend teampro-trend-flat">${c.data.trend_label}</div>
					</div>
				`).join("")}
			</div>
		`;
	}

	render_table(rows) {
		const $wrap = this.page.find(".teampro-delivery-table-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No employees found.</div>`);
			return;
		}
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr>
							<th>Name</th><th>Department</th><th>Designation</th>
							<th>Status</th><th>Shift</th><th>Action</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((r) => `
							<tr>
								<td>${frappe.utils.escape_html(r.employee_name)}</td>
								<td>${frappe.utils.escape_html(r.department || "-")}</td>
								<td>${frappe.utils.escape_html(r.designation || "-")}</td>
								<td><span class="teampro-status-badge" style="background:${r.status === "Active" ? "#2a9d8f" : "#94a3b8"};">${r.status}</span></td>
								<td>${frappe.utils.escape_html(r.shift)}</td>
								<td><button class="btn btn-xs teampro-row-action-btn teampro-view-emp" data-emp="${r.name}"><i class="fa fa-eye"></i> View</button></td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".teampro-view-emp").on("click", (e) => {
			const emp = $(e.currentTarget).data("emp");
			frappe.set_route("Form", "Employee", emp);
		});
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");
		let debounce;

		// Search
		$content.find(".teampro-mr-header .teampro-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.load_dashboard();
			}, 300);
		});

		// Add employee from topbar
		this.page.find(".teampro-add-emp-btn").on("click", (e) => {
			e.stopPropagation();
			this.open_employee_dialog();
		});

		// KPI card click -> list / workspace
		$content.on("click", ".teampro-kpi-card", (e) => {
			if ($(e.target).closest(".teampro-kpi-new").length) return;
			const key = $(e.currentTarget).data("key");
			this.route_to_kpi(key);
		});

		// KPI new button -> create dialog
		$content.on("click", ".teampro-kpi-new", (e) => {
			e.stopPropagation();
			const create = $(e.currentTarget).data("create");
			if (create === "Attendance") this.open_attendance_dialog();
			else if (create === "Leave") this.open_leave_dialog();
			else if (create === "Permission") this.open_permission_dialog();
			else if (create === "Overtime") this.open_overtime_dialog();
		});
	}

	route_to_kpi(key) {
		const cfg = (this.data.filters || {})[key];
		if (!cfg) return;

		if (cfg.route) {
			frappe.set_route(...cfg.route);
			return;
		}

		if (cfg.doctype && cfg.filters) {
			frappe.route_options = this.to_route_options(cfg.filters);
			frappe.set_route("List", cfg.doctype);
		}
	}

	to_route_options(filters) {
		const opts = {};
		for (const [field, value] of Object.entries(filters)) {
			if (Array.isArray(value) && typeof value[0] === "string") {
				// operator + operand format, e.g. ["between", ["2026-08-01", "2026-08-31"]]
				opts[field] = [value];
			} else if (Array.isArray(value)) {
				opts[field] = [["in", value]];
			} else {
				opts[field] = [["=", value]];
			}
		}
		return opts;
	}

	// -----------------------------------------------------------------
	// Employee dialog
	// -----------------------------------------------------------------
	open_employee_dialog() {
		const company = frappe.defaults.get_user_default("company") || "";
		const d = new frappe.ui.Dialog({
			title: "Add Employee",
			fields: [
				{ fieldname: "employee_name", label: "Employee Name", fieldtype: "Data", reqd: 1 },
				{ fieldname: "first_name", label: "First Name", fieldtype: "Data", reqd: 1 },
				{ fieldname: "gender", label: "Gender", fieldtype: "Link", options: "Gender", reqd: 1, default: "Male" },
				{ fieldname: "date_of_birth", label: "Date of Birth", fieldtype: "Date", reqd: 1 },
				{ fieldname: "date_of_joining", label: "Date of Joining", fieldtype: "Date", reqd: 1, default: frappe.datetime.get_today() },
				{ fieldname: "company", label: "Company", fieldtype: "Link", options: "Company", default: company },
				{ fieldname: "department", label: "Department", fieldtype: "Link", options: "Department" },
				{ fieldname: "designation", label: "Designation", fieldtype: "Link", options: "Designation" },
				{ fieldname: "status", label: "Status", fieldtype: "Select", options: "Active\nInactive\nSuspended\nLeft", default: "Active" },
			],
			primary_action_label: "Create Employee",
			primary_action: (values) => {
				frappe.call({
					method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.create_employee",
					args: values,
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: `Employee ${r.message} created`, indicator: "green" });
							d.hide();
							this.load_dashboard();
						}
					},
					error: (r) => {
						frappe.msgprint(r.message || "Could not create employee");
					},
				});
			},
		});
		d.show();
	}

	// -----------------------------------------------------------------
	// Attendance dialog
	// -----------------------------------------------------------------
	open_attendance_dialog() {
		const d = new frappe.ui.Dialog({
			title: "Mark Attendance",
			fields: [
				{ fieldname: "employee", label: "Employee", fieldtype: "Link", options: "Employee", reqd: 1 },
				{ fieldname: "attendance_date", label: "Date", fieldtype: "Date", reqd: 1, default: frappe.datetime.get_today() },
				{ fieldname: "status", label: "Status", fieldtype: "Select", options: "Present\nAbsent\nOn Leave\nHalf Day\nWork From Home", default: "Present", reqd: 1 },
			],
			primary_action_label: "Save Attendance",
			primary_action: (values) => {
				frappe.call({
					method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.create_attendance",
					args: values,
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: `Attendance ${r.message} created`, indicator: "green" });
							d.hide();
							this.load_dashboard();
						}
					},
					error: (r) => frappe.msgprint(r.message || "Could not create attendance"),
				});
			},
		});
		d.show();
	}

	// -----------------------------------------------------------------
	// Leave dialog
	// -----------------------------------------------------------------
	open_leave_dialog() {
		const d = new frappe.ui.Dialog({
			title: "Apply Leave",
			fields: [
				{ fieldname: "employee", label: "Employee", fieldtype: "Link", options: "Employee", reqd: 1 },
				{ fieldname: "leave_type", label: "Leave Type", fieldtype: "Link", options: "Leave Type", reqd: 1 },
				{ fieldname: "from_date", label: "From Date", fieldtype: "Date", reqd: 1 },
				{ fieldname: "to_date", label: "To Date", fieldtype: "Date", reqd: 1 },
				{ fieldname: "description", label: "Description", fieldtype: "Small Text" },
			],
			primary_action_label: "Apply Leave",
			primary_action: (values) => {
				frappe.call({
					method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.create_leave_application",
					args: values,
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: `Leave ${r.message} created`, indicator: "green" });
							d.hide();
							this.load_dashboard();
						}
					},
					error: (r) => frappe.msgprint(r.message || "Could not create leave"),
				});
			},
		});
		d.show();
	}

	// -----------------------------------------------------------------
	// Permission dialog
	// -----------------------------------------------------------------
	open_permission_dialog() {
		const d = new frappe.ui.Dialog({
			title: "Add Permission",
			fields: [
				{ fieldname: "employee", label: "Employee", fieldtype: "Link", options: "Employee", reqd: 1 },
				{ fieldname: "permission_date", label: "Permission Date", fieldtype: "Date", reqd: 1, default: frappe.datetime.get_today() },
				{ fieldname: "reason", label: "Reason", fieldtype: "Select", options: "Late Coming\nEarly Going\nOn Duty\nWork From Home", default: "On Duty", reqd: 1 },
				{ fieldname: "from_time", label: "From Time", fieldtype: "Time" },
				{ fieldname: "to_time", label: "To Time", fieldtype: "Time" },
				{ fieldname: "hours", label: "Hours", fieldtype: "Float" },
				{ fieldname: "description", label: "Description", fieldtype: "Small Text" },
			],
			primary_action_label: "Save Permission",
			primary_action: (values) => {
				frappe.call({
					method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.create_permission",
					args: values,
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: `Permission ${r.message} created`, indicator: "green" });
							d.hide();
							this.load_dashboard();
						}
					},
					error: (r) => frappe.msgprint(r.message || "Could not create permission"),
				});
			},
		});
		d.show();
	}

	// -----------------------------------------------------------------
	// Overtime dialog
	// -----------------------------------------------------------------
	open_overtime_dialog() {
		const d = new frappe.ui.Dialog({
			title: "Add Overtime",
			fields: [
				{ fieldname: "employee", label: "Employee", fieldtype: "Link", options: "Employee", reqd: 1 },
				{ fieldname: "overtime_date", label: "Overtime Date", fieldtype: "Date", reqd: 1, default: frappe.datetime.get_today() },
				{ fieldname: "from_time", label: "From Time", fieldtype: "Time" },
				{ fieldname: "to_time", label: "To Time", fieldtype: "Time" },
				{ fieldname: "hours", label: "Hours", fieldtype: "Float", reqd: 1 },
				{ fieldname: "rate", label: "Rate per Hour", fieldtype: "Currency" },
				{ fieldname: "salary_component", label: "Salary Component", fieldtype: "Link", options: "Salary Component" },
				{ fieldname: "reason", label: "Reason", fieldtype: "Small Text" },
			],
			primary_action_label: "Save Overtime",
			primary_action: (values) => {
				frappe.call({
					method: "delite.delite.page.hr_payroll_dashboard.hr_payroll_dashboard.create_overtime",
					args: values,
					callback: (r) => {
						if (r.message) {
							frappe.show_alert({ message: `Overtime ${r.message} created`, indicator: "green" });
							d.hide();
							this.load_dashboard();
						}
					},
					error: (r) => frappe.msgprint(r.message || "Could not create overtime"),
				});
			},
		});
		d.show();
	}
};
