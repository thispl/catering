frappe.pages["procurement-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("DELITE Procurement"),
		single_column: true,
	});

	new Delite.Procurement(wrapper);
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

Delite.Procurement = class DeliteProcurement {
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
		if (Delite._proc_cleanup_bound) return;
		Delite._proc_cleanup_bound = true;
		frappe.router.on("change", () => {
			if (frappe.get_route_str() !== "procurement-dashboard") {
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
					<div class="delite-nav-item ${item.label === "Procurement" ? "active" : ""}" data-route='${JSON.stringify(item.route)}'>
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
				<div class="delite-title">Procurement</div>
				<div class="delite-subtitle">Material Request through Purchase Receipt / Invoice</div>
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
				this.page.find(".delite-content").html(
					`<div class="delite-recent-empty" style="padding:80px 0;">Couldn't load Procurement.</div>`
				);
			},
		});
	}

	render_page() {
		const $content = this.page.find(".delite-content");
		$content.html(`
			${this.get_kpi_html()}
			${this.get_pipeline_html()}
			<div class="delite-section delite-mr-header">
				<div class="delite-sched-title"><i class="fa fa-exclamation-triangle"></i> Material Requirement (Shortage)</div>
				<div class="delite-mrp-actions">
					<div class="delite-search delite-crm-search">
						<i class="fa fa-search"></i>
						<input type="text" placeholder="Search material..." class="delite-search-input" />
					</div>
					<button class="btn btn-sm btn-default delite-create-mr-btn"><i class="fa fa-plus"></i> Create MR</button>
					<button class="btn btn-sm btn-default delite-create-rfq-btn"><i class="fa fa-plus"></i> Create RFQ</button>
					<button class="btn btn-sm delite-btn-primary delite-view-all-btn"><i class="fa fa-list"></i> View All</button>
				</div>
			</div>
			<div class="delite-mr-table-wrap"></div>
		`);
		this.bind_page_events();
		this.fetch_material_requirement();
	}

	get_kpi_html() {
		const k = this.data.kpis;
		const cards = [
			{ label: "MR Pending", data: k.mr_pending, icon: "fa-file-text-o", color: "#4f7cac", route: ["List", "Material Request"] },
			{ label: "RFQ Pending", data: k.rfq_pending, icon: "fa-envelope-o", color: "#7c3aed", route: ["List", "Request for Quotation"] },
			{ label: "Quotation Pending", data: k.quotation_pending, icon: "fa-file-text", color: "#f4a261", route: ["List", "Supplier Quotation"] },
			{ label: "PO Pending", data: k.po_pending, icon: "fa-shopping-cart", color: "#2a9d8f", route: ["List", "Purchase Order"] },
			{ label: "PR Pending", data: k.pr_pending, icon: "fa-truck", color: "#4f7cac", route: ["List", "Purchase Receipt"] },
			{ label: "PI Pending", data: k.pi_pending, icon: "fa-inr", color: "#e63946", route: ["List", "Purchase Invoice"] },
		];
		return `
			<div class="delite-kpi-row" style="grid-template-columns: repeat(6, 1fr);">
				${cards.map((c) => `
					<div class="delite-kpi-card delite-kpi-clickable" data-route='${JSON.stringify(c.route)}'>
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

	get_pipeline_html() {
		const stages = this.data.pipeline;
		return `
			<div class="delite-section delite-pipeline-section">
				<div class="delite-sched-title" style="margin-bottom: 16px;"><i class="fa fa-random"></i> Procurement Pipeline</div>
				<div class="delite-pipeline-row">
					${stages.map((s, i) => `
						${i > 0 ? `<div class="delite-pipeline-arrow"><i class="fa fa-long-arrow-right"></i></div>` : ""}
						<div class="delite-pipeline-step" data-doctype="${s.doctype}">
							<div class="delite-pipeline-icon"><i class="fa ${s.icon}"></i></div>
							<div class="delite-pipeline-count">${s.count}</div>
							<div class="delite-pipeline-label">${s.stage}</div>
						</div>
					`).join("")}
				</div>
			</div>
		`;
	}

	bind_page_events() {
		const $content = this.page.find(".delite-content");

		$content.find(".delite-kpi-clickable").on("click", function () {
			const route = JSON.parse($(this).attr("data-route"));
			frappe.set_route(...route);
		});

		$content.find(".delite-pipeline-step").on("click", function () {
			frappe.set_route("List", $(this).data("doctype"));
		});

		$content.find(".delite-create-mr-btn").on("click", () => frappe.new_doc("Material Request"));
		$content.find(".delite-create-rfq-btn").on("click", () => frappe.new_doc("Request for Quotation"));
		$content.find(".delite-view-all-btn").on("click", () => frappe.set_route("List", "Material Request"));

		let debounce;
		$content.find(".delite-mr-header .delite-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.fetch_material_requirement();
			}, 300);
		});
	}

	// -----------------------------------------------------------------
	// Material Requirement table
	// -----------------------------------------------------------------

	fetch_material_requirement() {
		const $wrap = this.page.find(".delite-mr-table-wrap");
		$wrap.html(`<div class="delite-loading" style="padding: 60px 0;"><div class="delite-spinner"></div></div>`);

		frappe.call({
			method: "delite.delite.page.procurement_dashboard.procurement_dashboard.get_material_requirement",
			args: { search: this.search },
			callback: (r) => {
				if (r.message) this.render_material_table(r.message.rows);
			},
			error: () => {
				$wrap.html(`<div class="delite-recent-empty">Couldn't load material requirement.</div>`);
			},
		});
	}

	render_material_table(rows) {
		const $wrap = this.page.find(".delite-mr-table-wrap");
		if (!rows.length) {
			$wrap.html(`<div class="delite-section delite-recent-empty">No open shortages right now. Everything needed is either in stock or fully ordered.</div>`);
			return;
		}
		$wrap.html(`
			<div class="delite-section delite-table-section">
				<table class="delite-table">
					<thead>
						<tr>
							<th>Material</th><th>Required Qty</th><th>Available Qty</th>
							<th>Shortage</th><th>Required Date</th><th>Project Warehouse</th><th>Material Request</th>
						</tr>
					</thead>
					<tbody>
						${rows.map((r) => `
							<tr class="delite-table-row" data-name="${r.material_request}">
								<td><strong>${frappe.utils.escape_html(r.item_name || r.item_code)}</strong><div class="delite-table-subtext">${r.item_code}</div></td>
								<td>${r.qty}</td>
								<td>${r.available_qty}</td>
								<td class="delite-text-danger"><strong>${r.shortage_qty}</strong></td>
								<td>${r.schedule_date ? frappe.datetime.str_to_user(r.schedule_date) : "-"}</td>
								<td>${r.project_warehouse ? frappe.utils.escape_html(r.project_warehouse) : `<span class="delite-table-subtext">-</span>`}</td>
								<td>${r.material_request}</td>
							</tr>
						`).join("")}
					</tbody>
				</table>
			</div>
		`);
		$wrap.find(".delite-table-row").on("click", function () {
			frappe.set_route("Form", "Material Request", $(this).data("name"));
		});
	}
};
