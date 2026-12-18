import frappe
from frappe.utils import flt, cint, getdate, add_days, nowdate


@frappe.whitelist()
def get_schedule_board(week_start=None, search=None):
	week_start = getdate(week_start) if week_start else _monday(getdate(nowdate()))
	week_dates = [add_days(week_start, i) for i in range(7)]

	filters_sql = "so.docstatus = 1"
	params = []
	if search:
		filters_sql += " AND so.customer_name LIKE %s"
		params.append(f"%{search}%")

	items = frappe.db.sql(
		f"""SELECT soi.name as row_name, soi.parent as sales_order, soi.item_code, soi.item_name,
			soi.qty as total_qty, so.customer_name, so.delivery_date, so.project
		FROM `tabSales Order Item` soi
		INNER JOIN `tabSales Order` so ON so.name = soi.parent
		WHERE {filters_sql}
		ORDER BY so.transaction_date DESC""",
		tuple(params),
		as_dict=True,
	)

	if not items:
		return {"week_start": str(week_start), "week_dates": [str(d) for d in week_dates], "rows": []}

	row_names = [i.row_name for i in items]
	placeholders = ", ".join(["%s"] * len(row_names))

	all_schedules = frappe.db.sql(
		f"""SELECT sales_order_item, schedule_date, qty FROM `tabDelite Order Schedule`
		WHERE sales_order_item IN ({placeholders})""",
		tuple(row_names),
		as_dict=True,
	)

	sched_by_row = {}
	for s in all_schedules:
		sched_by_row.setdefault(s.sales_order_item, []).append(s)

	rows = []
	for item in items:
		schedules = sched_by_row.get(item.row_name, [])
		scheduled_qty = sum(flt(s.qty) for s in schedules)
		day_qty = {str(d): 0 for d in week_dates}
		for s in schedules:
			key = str(s.schedule_date)
			if key in day_qty:
				day_qty[key] = flt(s.qty)

		rows.append({
			"row_name": item.row_name,
			"sales_order": item.sales_order,
			"customer_name": item.customer_name,
			"item_code": item.item_code,
			"item_name": item.item_name,
			"total_qty": flt(item.total_qty),
			"scheduled_qty": scheduled_qty,
			"open_qty": max(flt(item.total_qty) - scheduled_qty, 0),
			"delivery_date": item.delivery_date,
			"day_qty": day_qty,
		})

	return {
		"week_start": str(week_start),
		"week_dates": [str(d) for d in week_dates],
		"rows": rows,
	}


@frappe.whitelist()
def get_schedules_for_row(sales_order_item):
	"""Return all Delite Order Schedule records for a Sales Order Item row."""
	schedules = frappe.db.sql(
		"""SELECT schedule_date, qty
		FROM `tabDelite Order Schedule`
		WHERE sales_order_item = %s AND docstatus < 2
		ORDER BY schedule_date ASC""",
		sales_order_item,
		as_dict=True,
	)
	return schedules


@frappe.whitelist()
def save_schedule(sales_order, sales_order_item, item_code, schedule_date, qty):
	"""Upsert the allocation for one (order row, date). qty=0 deletes it.
	The linked Sales Order Item qty is automatically updated to the total
	scheduled quantity by the Delite Order Schedule controller."""
	qty = flt(qty)
	schedule_date = getdate(schedule_date)

	if qty < 0:
		frappe.throw(_("Quantity cannot be negative."))

	existing = frappe.db.get_value(
		"Delite Order Schedule",
		{"sales_order_item": sales_order_item, "schedule_date": schedule_date},
		"name",
	)

	if qty <= 0:
		if existing:
			frappe.delete_doc("Delite Order Schedule", existing, ignore_permissions=True)
	else:
		project_warehouse = None
		project = frappe.db.get_value("Sales Order", sales_order, "project")
		if project:
			project_warehouse = frappe.db.get_value(
				"Warehouse", {"custom_project": project, "disabled": 0}, "name"
			)

		if existing:
			doc = frappe.get_doc("Delite Order Schedule", existing)
			doc.qty = qty
			doc.project_warehouse = project_warehouse
			doc.save(ignore_permissions=True)
		else:
			doc = frappe.new_doc("Delite Order Schedule")
			doc.sales_order = sales_order
			doc.sales_order_item = sales_order_item
			doc.item_code = item_code
			doc.schedule_date = schedule_date
			doc.qty = qty
			doc.project_warehouse = project_warehouse
			doc.insert(ignore_permissions=True)

	# Recalculate totals after the schedule record (and linked SO item) are saved.
	new_total = flt(
		frappe.db.sql(
			"""SELECT SUM(qty) FROM `tabDelite Order Schedule`
			WHERE sales_order_item = %s AND docstatus < 2""",
			sales_order_item,
		)[0][0]
		or 0
	)

	total_qty = flt(frappe.db.get_value("Sales Order Item", sales_order_item, "qty") or 0)
	return {"scheduled_qty": new_total, "open_qty": max(total_qty - new_total, 0)}


def _monday(d):
	return add_days(d, -d.weekday())
