import frappe
from frappe.utils import flt, cint, getdate


@frappe.whitelist()
def get_dashboard_data(search=None, from_date=None, to_date=None):
	rows = _get_delivery_rows(search, from_date, to_date)
	counts = {"ready": 0, "dispatched": 0, "delivered": 0, "pending": 0, "invoice_pending": 0, "dn_draft": 0}
	for r in rows:
		if r["status"] == "Ready":
			counts["ready"] += 1
		elif r["status"] == "DN Draft":
			counts["dn_draft"] += 1
		elif r["status"] == "Dispatched":
			counts["dispatched"] += 1
		elif r["status"] in ("Completed", "Invoice Pending"):
			counts["delivered"] += 1
		else:
			counts["pending"] += 1

		if r["per_delivered"] >= 100 and r["per_billed"] < 100:
			counts["invoice_pending"] += 1

	return {
		"kpis": {
			"ready": {"value": counts["ready"], "trend_label": "cooked, awaiting dispatch"},
			"dn_draft": {"value": counts["dn_draft"], "trend_label": "DN created, not submitted"},
			"dispatched": {"value": counts["dispatched"], "trend_label": "on the way"},
			"delivered": {"value": counts["delivered"], "trend_label": "fully delivered"},
			"pending": {"value": counts["pending"], "trend_label": "still in kitchen"},
			"invoice_pending": {"value": counts["invoice_pending"], "trend_label": "delivered, not billed"},
		},
		"rows": rows,
	}


def _get_delivery_rows(search=None, from_date=None, to_date=None):
	filters_sql = "so.docstatus = 1"
	params = []
	if search:
		filters_sql += " AND so.customer_name LIKE %s"
		params.append(f"%{search}%")
	if from_date:
		filters_sql += " AND so.delivery_date >= %s"
		params.append(getdate(from_date))
	if to_date:
		filters_sql += " AND so.delivery_date <= %s"
		params.append(getdate(to_date))

	orders = frappe.db.sql(
		f"""SELECT so.name, so.customer_name, so.delivery_date, so.project,
			so.per_delivered, so.per_billed, so.grand_total
		FROM `tabSales Order` so
		WHERE {filters_sql}
		ORDER BY so.delivery_date ASC
		LIMIT 100""",
		tuple(params),
		as_dict=True,
	)

	if not orders:
		return []

	so_names = [o.name for o in orders]
	placeholders = ", ".join(["%s"] * len(so_names))

	qty_rows = frappe.db.sql(
		f"""SELECT parent, SUM(qty) as qty FROM `tabSales Order Item`
		WHERE parent IN ({placeholders}) GROUP BY parent""",
		tuple(so_names),
		as_dict=True,
	)
	qty_map = {r.parent: flt(r.qty) for r in qty_rows}

	dn_rows = frappe.db.sql(
		f"""SELECT DISTINCT dni.against_sales_order as sales_order
		FROM `tabDelivery Note Item` dni
		INNER JOIN `tabDelivery Note` dn ON dn.name = dni.parent
		WHERE dni.against_sales_order IN ({placeholders}) AND dn.docstatus = 1""",
		tuple(so_names),
		as_dict=True,
	)
	dispatched_set = {r.sales_order for r in dn_rows}

	# Draft Delivery Notes (docstatus=0) linked to these Sales Orders
	dn_draft_rows = frappe.db.sql(
		f"""SELECT dni.against_sales_order as sales_order, dni.parent as dn_name
		FROM `tabDelivery Note Item` dni
		INNER JOIN `tabDelivery Note` dn ON dn.name = dni.parent
		WHERE dni.against_sales_order IN ({placeholders}) AND dn.docstatus = 0""",
		tuple(so_names),
		as_dict=True,
	)
	dn_draft_map = {r.sales_order: r.dn_name for r in dn_draft_rows}

	wo_rows = frappe.db.sql(
		f"""SELECT wo.sales_order, wo.production_item, wo.status, wo.name
		FROM `tabWork Order` wo
		INNER JOIN (
			SELECT sales_order, production_item, MAX(creation) as max_creation
			FROM `tabWork Order`
			WHERE sales_order IN ({placeholders}) AND docstatus = 1
			GROUP BY sales_order, production_item
		) latest ON wo.sales_order = latest.sales_order
			AND wo.production_item = latest.production_item
			AND wo.creation = latest.max_creation
		WHERE wo.sales_order IN ({placeholders}) AND wo.docstatus = 1""",
		tuple(so_names + so_names),
		as_dict=True,
	)
	wo_by_so = {}
	for r in wo_rows:
		wo_by_so.setdefault(r.sales_order, []).append(r.status)

	rows = []
	for o in orders:
		project_warehouse = None
		if o.project:
			project_warehouse = frappe.db.get_value(
				"Warehouse", {"custom_project": o.project, "disabled": 0}, "name"
			)

		wo_statuses = wo_by_so.get(o.name, [])
		cooking_complete = bool(wo_statuses) and all(s == "Completed" for s in wo_statuses)

		draft_dn = dn_draft_map.get(o.name)

		if o.per_delivered >= 100 and o.per_billed >= 100:
			status = "Completed"
		elif o.per_delivered >= 100:
			status = "Invoice Pending"
		elif o.name in dispatched_set:
			status = "Dispatched"
		elif draft_dn:
			status = "DN Draft"
		elif cooking_complete:
			status = "Ready"
		else:
			status = "Pending"

		rows.append({
			"sales_order": o.name,
			"customer_name": o.customer_name,
			"project_warehouse": project_warehouse,
			"quantity": qty_map.get(o.name, 0),
			"delivery_date": o.delivery_date,
			"per_delivered": flt(o.per_delivered),
			"per_billed": flt(o.per_billed),
			"grand_total": o.grand_total,
			"status": status,
			"draft_dn": draft_dn,
		})

	return rows
