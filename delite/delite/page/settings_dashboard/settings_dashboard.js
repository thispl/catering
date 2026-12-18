console.log("settings-dashboard script loaded");

frappe.pages["settings-dashboard"].on_page_load = function (wrapper) {
	console.log("settings-dashboard on_page_load");
	try {
		frappe.ui.make_app_page({
			parent: wrapper,
			title: __("TEAMPRO Settings"),
			single_column: true,
		});

		new TeamproSettings(wrapper);
		console.log("settings-dashboard TeamproSettings created");
	} catch (err) {
		console.error("Settings page load error:", err);
		$(wrapper).html(`<div style="padding:40px;color:red"><h3>Settings page error</h3><pre>${frappe.utils.escape_html(String(err && err.stack ? err.stack : err))}</pre></div>`);
	}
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

TeamproSettings = class TeamproSettings {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.activeTab = "users";
		this.data = { users: [], roles: [] };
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
							<p style="margin-top: 16px; color: #888;">Loading Settings...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.load_dashboard();
	}

	bind_route_cleanup() {
		// Handled globally by teampro_shell.js
	}

	get_sidebar_html() {
		return `
			<div class="teampro-logo"><img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" style="width: 120px; height: auto;" /></div>
			<nav class="teampro-nav">
				${window.TeamproNavItems.map((item) => `
					<div class="teampro-nav-item ${item.label === "Settings" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
						<i class="fa ${item.icon}"></i> <span>${item.label}</span>
					</div>
				`).join("")}
			</nav>
			<div class="teampro-nav-item teampro-settings-item active" data-route='["settings-dashboard"]'>
				<i class="fa fa-cog"></i> <span>Settings</span>
			</div>
		`;
	}

	get_topbar_html() {
		const user = frappe.session.user_fullname || frappe.session.user;
		const initials = frappe.utils.escape_html(user).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

		return `
			<div class="teampro-topbar-left">
				<div class="teampro-title">User & Role Management</div>
				<div class="teampro-subtitle">Manage users and roles</div>
			</div>
			<div class="teampro-topbar-right">
				<button class="btn btn-sm teampro-btn-primary teampro-add-user-btn"><i class="fa fa-plus"></i> Add User</button>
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
			method: "delite.delite.page.settings_dashboard.settings_dashboard.get_dashboard_data",
			callback: (r) => {
				if (r.message) {
					this.data = r.message;
					this.render_page();
				}
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load settings data.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".teampro-content");
		$content.html(`
			<div class="teampro-section teampro-mr-header">
				<div class="teampro-tabs">
					<button class="teampro-tab ${this.activeTab === "users" ? "active" : ""}" data-tab="users">User List</button>
					<button class="teampro-tab ${this.activeTab === "roles" ? "active" : ""}" data-tab="roles">Role List</button>
				</div>
			</div>
			<div class="teampro-settings-content"></div>
		`);
		this.bind_page_events();
		if (this.activeTab === "users") this.render_users();
		else this.render_roles();
	}

	render_users() {
		const $wrap = this.page.find(".teampro-settings-content");
		const users = this.data.users || [];
		if (!users.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No users found.</div>`);
			return;
		}
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr><th>User Name</th><th>Full Name</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr>
					</thead>
					<tbody>
						${users.map((u) => `
							<tr data-user="${frappe.utils.escape_html(u.name)}">
								<td>${frappe.utils.escape_html(u.name)}</td>
								<td>${frappe.utils.escape_html(u.full_name || "-")}</td>
								<td>${frappe.utils.escape_html(u.role_profile_name || "-")}</td>
								<td>${frappe.utils.escape_html(u.location || "-")}</td>
								<td><span class="teampro-status-badge" style="background:${u.enabled ? '#2a9d8f' : '#94a3b8'};">${u.enabled ? "Active" : "Inactive"}</span></td>
								<td><button class="btn btn-xs teampro-row-action-btn teampro-edit-user" data-user="${frappe.utils.escape_html(u.name)}"><i class="fa fa-pencil"></i> Edit</button></td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".teampro-edit-user").on("click", (e) => {
			e.stopPropagation();
			const user = $(e.currentTarget).data("user");
			frappe.set_route("Form", "User", user);
		});
		$wrap.find("tbody tr").css("cursor", "pointer").on("click", (e) => {
			if ($(e.target).closest("button").length) return;
			const user = $(e.currentTarget).data("user");
			frappe.set_route("Form", "User", user);
		});
	}

	render_roles() {
		const $wrap = this.page.find(".teampro-settings-content");
		const roles = this.data.roles || [];
		if (!roles.length) {
			$wrap.html(`<div class="teampro-section teampro-recent-empty">No roles found.</div>`);
			return;
		}
		$wrap.html(`
			<div class="teampro-section teampro-table-section">
				<table class="teampro-table">
					<thead>
						<tr><th>Role</th><th>Desk Access</th><th>Status</th></tr>
					</thead>
					<tbody>
						${roles.map((r) => `
							<tr>
								<td>${frappe.utils.escape_html(r.role_name || r.name)}</td>
								<td>${r.desk_access ? "Yes" : "No"}</td>
								<td><span class="teampro-status-badge" style="background:${!r.disabled ? '#2a9d8f' : '#94a3b8'};">${!r.disabled ? "Active" : "Disabled"}</span></td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
	}

	bind_page_events() {
		const $content = this.page.find(".teampro-content");

		$content.on("click", ".teampro-tab", (e) => {
			this.activeTab = $(e.currentTarget).data("tab");
			this.render_page();
		});

		this.page.find(".teampro-add-user-btn").on("click", () => {
			frappe.set_route("Form", "User", "new-user-1");
		});
	}
};
