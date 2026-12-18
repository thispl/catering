frappe.pages["scheduling-dashboard"].on_page_load = function (wrapper) {
	frappe.ui.make_app_page({
		parent: wrapper,
		title: __("TEAMPRO Scheduling"),
		single_column: true,
	});

	new TeamproScheduling(wrapper);
};

TeamproScheduling = class TeamproScheduling {
	constructor(wrapper) {
		this.wrapper = $(wrapper);
		this.page = this.wrapper.find(".layout-main-section");
		this.week_start = null; // server picks current week's Monday if null
		this.search = "";
		this.filter_status = "";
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
							<p style="margin-top: 16px; color: #888;">Loading Scheduling Board...</p>
						</div>
					</div>
				</div>
			</div>
		`);
		this.bind_shell_events();
		this.load_board();
	}

	bind_route_cleanup() {
		if (window._teampro_scheduling_cleanup_bound) return;
		window._teampro_scheduling_cleanup_bound = true;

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
				<div class="teampro-nav-item" data-route='["management-dashboard"]'><i class="fa fa-home"></i> <span>Dashboard</span></div>
				<div class="teampro-nav-item" data-route='["crm-dashboard"]'><i class="fa fa-users"></i> <span>CRM</span></div>
				<div class="teampro-nav-item" data-route='["menu-setup-dashboard"]'><i class="fa fa-cutlery"></i> <span>Menu Setup</span></div>
				<div class="teampro-nav-item" data-route='["sales-dashboard"]'><i class="fa fa-shopping-cart"></i> <span>Sales & Orders</span></div>
				<div class="teampro-nav-item active" data-route='["scheduling-dashboard"]'><i class="fa fa-calendar"></i> <span>Scheduling</span></div>
				<div class="teampro-nav-item" data-route='["mrp-dashboard"]'><i class="fa fa-cogs"></i> <span>MRP</span></div>
				<div class="teampro-nav-item" data-route='["procurement-dashboard"]'><i class="fa fa-shopping-bag"></i> <span>Procurement</span></div>
				<div class="teampro-nav-item" data-route='["inventory-dashboard"]'><i class="fa fa-cubes"></i> <span>Inventory</span></div>
				<div class="teampro-nav-item" data-route='["cooking-dashboard"]'><i class="fa fa-fire"></i> <span>Production / Cooking</span></div>
				<div class="teampro-nav-item" data-route='["delivery-billing-dashboard"]'><i class="fa fa-truck"></i> <span>Delivery & Billing</span></div>
				<div class="teampro-nav-item" data-route='["finance-dashboard"]'><i class="fa fa-money"></i> <span>Finance</span></div>
				<div class="teampro-nav-item" data-route='["hr-payroll-dashboard"]'><i class="fa fa-id-card"></i> <span>HR & Payroll</span></div>
				<div class="teampro-nav-item" data-route='["reports-dashboard"]'><i class="fa fa-bar-chart"></i> <span>Reports</span></div>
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
				<div class="teampro-title">Scheduling Board</div>
			</div>
			<div class="teampro-topbar-right">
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
	}

	// -----------------------------------------------------------------
	// Board
	// -----------------------------------------------------------------

	load_board() {
		frappe.call({
			method: "delite.delite.page.scheduling_dashboard.scheduling_dashboard.get_schedule_board",
			args: { week_start: this.week_start, search: this.search, filter_status: this.filter_status },
			callback: (r) => {
				if (r.message) this.render_board(r.message);
			},
			error: () => {
				this.page.find(".teampro-content").html(
					`<div class="teampro-recent-empty" style="padding:80px 0;">Couldn't load the scheduling board.</div>`
				);
			},
		});
	}

	shift_week(days) {
		const next = frappe.datetime.add_days(this.week_start || frappe.datetime.get_today(), days);
		this.week_start = next;
		this.load_board();
	}

	render_board(data) {
		this.data = data;
		const $content = this.page.find(".teampro-content");
		const week_dates = data.week_dates;
		const range_label = `${frappe.datetime.str_to_user(week_dates[0])} - ${frappe.datetime.str_to_user(week_dates[6])}`;

		const day_names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
		const day_headers = week_dates.map((d) => {
			const dt = new Date(d + "T00:00:00");
			return `<th class="teampro-day-col">${day_names[dt.getDay()]}<br/><span>${dt.getDate()}</span></th>`;
		});

		$content.html(`
			<div class="teampro-section teampro-sched-header">
				<div class="teampro-sched-title">
					<i class="fa fa-th-large"></i> Scheduling Board
				</div>
				<div class="teampro-sched-controls">
					<div class="teampro-week-nav">
						<div class="teampro-week-arrow" data-dir="-7"><i class="fa fa-chevron-left"></i></div>
						<div class="teampro-week-label">${range_label}</div>
						<div class="teampro-week-arrow" data-dir="7"><i class="fa fa-chevron-right"></i></div>
					</div>
					<div class="teampro-search teampro-crm-search">
						<i class="fa fa-search"></i>
						<input type="text" placeholder="Search customer..." class="teampro-search-input" />
					</div>
					<button class="btn btn-sm teampro-btn-secondary teampro-filter-btn"><i class="fa fa-filter"></i> Filter</button>
					<button class="btn btn-sm teampro-btn-primary teampro-add-schedule-btn"><i class="fa fa-plus"></i> Add Schedule</button>
				</div>
			</div>

			<div class="teampro-section teampro-table-section teampro-sched-table-wrap">
				<table class="teampro-table teampro-sched-table">
					<thead>
						<tr>
							<th>Sales Order</th>
							<th>Customer</th>
							<th>Menu / Dish</th>
							<th>Total Qty</th>
							${day_headers.join("")}
							<th>Scheduled Qty</th>
							<th>Open Qty</th>
						</tr>
					</thead>
					<tbody>
						${data.rows.length ? data.rows.map((row) => this.render_row(row, week_dates)).join("") : `
							<tr><td colspan="${5 + week_dates.length}" class="teampro-recent-empty">No open orders to schedule.</td></tr>
						`}
					</tbody>
				</table>
			</div>

			<div class="teampro-sched-legend">
				<span><i class="teampro-legend-dot" style="background:#2a9d8f;"></i> Scheduled</span>
				<span><i class="teampro-legend-dot" style="background:#f4a261;"></i> Open</span>
			</div>
		`);

		this.bind_board_events();
	}

	render_row(row, week_dates) {
		return `
			<tr data-row="${row.row_name}" data-sales-order="${row.sales_order}" data-item-code="${row.item_code}" data-total-qty="${row.total_qty}">
				<td><strong>${row.sales_order}</strong></td>
				<td>${frappe.utils.escape_html(row.customer_name)}</td>
				<td>${frappe.utils.escape_html(row.item_name)}</td>
				<td>${row.total_qty}</td>
				${week_dates.map((d) => `
					<td class="teampro-day-cell" data-date="${d}">
						<span class="teampro-day-qty ${flt(row.day_qty[d]) > 0 ? "has-value" : ""}">${flt(row.day_qty[d]) || ""}</span>
					</td>
				`).join("")}
				<td class="teampro-sched-qty" data-row="${row.row_name}"><strong>${row.scheduled_qty}</strong></td>
				<td class="teampro-open-qty"><strong>${row.open_qty}</strong></td>
			</tr>
		`;
	}

	bind_board_events() {
		const $content = this.page.find(".teampro-content");

		$content.find(".teampro-week-arrow").on("click", (e) => {
			this.shift_week(cint($(e.currentTarget).data("dir")));
		});

		let debounce;
		$content.find(".teampro-search-input").on("keyup", (e) => {
			clearTimeout(debounce);
			const val = e.target.value;
			debounce = setTimeout(() => {
				this.search = val;
				this.load_board();
			}, 300);
		});

		$content.find(".teampro-add-schedule-btn").on("click", () => this.open_add_schedule_dialog());

		$content.find(".teampro-filter-btn").on("click", () => this.open_filter_dialog());

		$content.find(".teampro-day-cell").on("click", (e) => this.edit_cell($(e.currentTarget)));

		$content.find(".teampro-sched-qty").on("click", (e) => this.show_schedule_detail($(e.currentTarget)));
	}

	edit_cell($cell) {
		if ($cell.find("input").length) return; // already editing

		const $row = $cell.closest("tr");
		const current = flt($cell.find(".teampro-day-qty").text());
		const total_qty = flt($row.data("total-qty"));

		$cell.html(`<input type="number" class="teampro-day-input" min="0" max="${total_qty}" value="${current || ""}" />`);
		const $input = $cell.find("input");
		$input.focus().select();

		const commit = () => {
			const new_val = flt($input.val());
			if (new_val === current) {
				this.render_cell($cell, current);
				return;
			}
			this.save_cell($cell, $row, new_val);
		};

		$input.on("blur", commit);
		$input.on("keydown", (e) => {
			if (e.key === "Enter") $input.blur();
			if (e.key === "Escape") this.render_cell($cell, current);
		});
	}

	render_cell($cell, val) {
		$cell.html(`<span class="teampro-day-qty ${val > 0 ? "has-value" : ""}">${val || ""}</span>`);
	}

	save_cell($cell, $row, new_val) {
		const date = $cell.data("date");
		const row_name = $row.data("row");
		const sales_order = $row.data("sales-order");
		const item_code = $row.data("item-code");

		$cell.html(`<span class="teampro-day-qty-loading"><i class="fa fa-spinner fa-spin"></i></span>`);

		frappe.call({
			method: "delite.delite.page.scheduling_dashboard.scheduling_dashboard.save_schedule",
			args: {
				sales_order,
				sales_order_item: row_name,
				item_code,
				schedule_date: date,
				qty: new_val,
			},
			callback: (r) => {
				this.render_cell($cell, new_val);
				if (r.message) {
					$row.find(".teampro-sched-qty strong").text(r.message.scheduled_qty);
					$row.find(".teampro-open-qty strong").text(r.message.open_qty);
				}
			},
			error: (r) => {
				this.load_board(); // re-sync since the write may have been rejected server-side
			},
		});
	}

	show_schedule_detail($cell) {
		const row_name = $cell.data("row");
		if (!row_name) return;

		frappe.call({
			method: "delite.delite.page.scheduling_dashboard.scheduling_dashboard.get_schedules_for_row",
			args: { sales_order_item: row_name },
			callback: (r) => {
				const schedules = r.message || [];
				const rows = schedules.map((s) => `
					<tr>
						<td>${frappe.datetime.str_to_user(s.schedule_date)}</td>
						<td style="text-align:right;font-weight:600;">${flt(s.qty)}</td>
					</tr>
				`).join("");

				const html = `
					<table class="table table-bordered" style="margin:0;">
						<thead>
							<tr>
								<th>${__("Schedule Date")}</th>
								<th style="text-align:right;">${__("Qty")}</th>
							</tr>
						</thead>
						<tbody>
							${rows || `<tr><td colspan="2" style="text-align:center;color:#94a3b8;">${__("No schedules found.")}</td></tr>`}
						</tbody>
					</table>
				`;

				const dialog = new frappe.ui.Dialog({
					title: __("Scheduled Quantities"),
					fields: [
						{ fieldname: "html", fieldtype: "HTML", options: html },
					],
					primary_action_label: __("Close"),
					primary_action: () => dialog.hide(),
				});
				dialog.show();
			},
		});
	}

	open_add_schedule_dialog() {
		if (!this.data || !this.data.rows.length) {
			frappe.msgprint(__("No open order lines available to schedule."));
			return;
		}

		const order_options = this.data.rows.map(
			(r) => ({ value: r.row_name, label: `${r.sales_order} · ${r.item_name} (Open: ${r.open_qty})` })
		);

		const dialog = new frappe.ui.Dialog({
			title: __("Add Schedule"),
			fields: [
				{
					fieldtype: "Select",
					fieldname: "row_name",
					label: __("Order · Item"),
					options: order_options.map((o) => o.label),
					reqd: 1,
				},
				{ fieldtype: "Date", fieldname: "schedule_date", label: __("Schedule Date"), default: frappe.datetime.get_today(), reqd: 1 },
				{ fieldtype: "Float", fieldname: "qty", label: __("Quantity"), reqd: 1 },
			],
			primary_action_label: __("Save"),
			primary_action: (values) => {
				const picked = order_options[dialog.get_field("row_name").df.options.indexOf(values.row_name)];
				const row = this.data.rows.find((r) => r.row_name === picked.value);

				frappe.call({
					method: "delite.delite.page.scheduling_dashboard.scheduling_dashboard.save_schedule",
					args: {
						sales_order: row.sales_order,
						sales_order_item: row.row_name,
						item_code: row.item_code,
						schedule_date: values.schedule_date,
						qty: values.qty,
					},
					freeze: true,
					callback: (r) => {
						dialog.hide();
						frappe.show_alert({ message: __("Schedule saved"), indicator: "green" });
						this.load_board();
					},
				});
			},
		});
		dialog.show();
	}

	open_filter_dialog() {
		const dialog = new frappe.ui.Dialog({
			title: __("Filter Orders"),
			fields: [
				{
					fieldtype: "Select",
					fieldname: "status",
					label: __("Status"),
					options: ["", "Open", "Partially Scheduled", "Fully Scheduled"],
					default: this.filter_status || "",
				},
			],
			primary_action_label: __("Apply"),
			primary_action: (values) => {
				this.filter_status = values.status;
				dialog.hide();
				this.load_board();
			},
		});
		dialog.show();
	}
};

function flt(v) {
	return frappe.utils.flt ? frappe.utils.flt(v) : parseFloat(v) || 0;
}
function cint(v) {
	return frappe.utils.cint ? frappe.utils.cint(v) : parseInt(v) || 0;
}
