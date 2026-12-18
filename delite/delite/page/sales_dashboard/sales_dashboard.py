import frappe
from frappe.utils import today, flt, cint, nowdate, add_days, get_first_day, get_last_day, add_months, getdate

def _date_filter(filters, from_date, to_date, field="transaction_date"):
	if from_date and to_date:
		filters[field] = ["between", [getdate(from_date), getdate(to_date)]]
	elif from_date:
		filters[field] = [">=", getdate(from_date)]
	elif to_date:
		filters[field] = ["<=", getdate(to_date)]


@frappe.whitelist()
def get_dashboard_data(from_date=None, to_date=None):
	return {"kpis": get_kpis(from_date, to_date)}


def get_kpis(from_date=None, to_date=None):
    month_start = get_first_day(today())
    last_month_start = get_first_day(add_months(today(), -1))
    last_month_end = get_last_day(add_months(today(), -1))

    # Build date filter
    date_filter = {}
    if from_date and to_date:
        date_filter = {"transaction_date": ["between", [getdate(from_date), getdate(to_date)]]}
    elif from_date:
        date_filter = {"transaction_date": [">=", getdate(from_date)]}
    elif to_date:
        date_filter = {"transaction_date": ["<=", getdate(to_date)]}

    # Build SQL date condition
    date_cond = ""
    date_params = ()
    if from_date and to_date:
        date_cond = "AND transaction_date BETWEEN %s AND %s"
        date_params = (getdate(from_date), getdate(to_date))
    elif from_date:
        date_cond = "AND transaction_date >= %s"
        date_params = (getdate(from_date),)
    elif to_date:
        date_cond = "AND transaction_date <= %s"
        date_params = (getdate(to_date),)

    total_orders = cint(frappe.db.count("Sales Order", {"docstatus": ["!=", 2], **date_filter}))

    open_orders = frappe.db.sql(
            """SELECT COUNT(*) FROM `tabSales Order`
            WHERE docstatus = 1 AND per_delivered < 100 {}""".format(date_cond),
            date_params,
    )[0][0]

    # Sales amount - use date filter or default to this month
    if date_cond:
        sales_amount = flt(
                frappe.db.sql(
                        """SELECT SUM(grand_total) FROM `tabSales Order`
                        WHERE docstatus = 1 {}""".format(date_cond),
                        date_params,
                )[0][0] or 0
        )
    else:
        sales_amount = flt(
                frappe.db.sql(
                        """SELECT SUM(grand_total) FROM `tabSales Order`
                        WHERE docstatus = 1 AND transaction_date >= %s""",
                        (month_start,),
                )[0][0] or 0
        )

    sales_last_month = flt(
            frappe.db.sql(
                    """SELECT SUM(grand_total) FROM `tabSales Order`
                    WHERE docstatus = 1 AND transaction_date BETWEEN %s AND %s""",
                    (last_month_start, last_month_end),
            )[0][0]
            or 0
    )

    avg_order_value = flt(sales_amount / total_orders) if total_orders else 0

    # Orders count for trend
    if date_filter:
        orders_count = cint(frappe.db.count("Sales Order", {"docstatus": 1, **date_filter}))
    else:
        orders_count = cint(frappe.db.count("Sales Order", {"docstatus": 1, "transaction_date": [">=", month_start]}))
    orders_last_month = cint(
            frappe.db.count(
                    "Sales Order",
                    {"docstatus": 1, "transaction_date": ["between", [last_month_start, last_month_end]]},
            )
    )

    return {
            "total_orders": {"value": total_orders, "trend": _pct_change(orders_count, orders_last_month), "trend_label": "vs last month"},
            "open_orders": {"value": int(open_orders), "trend": 0, "trend_label": "pending delivery"},
            "sales_this_month": {"value": sales_amount, "trend": _pct_change(sales_amount, sales_last_month), "trend_label": "vs last month", "is_currency": True},
            "avg_order_value": {"value": avg_order_value, "trend": 0, "trend_label": "this month", "is_currency": True},
    }

def _pct_change(curr, prev):
	curr, prev = flt(curr), flt(prev)
	if not prev:
		return 100.0 if curr else 0.0
	return round(((curr - prev) / prev) * 100, 1)


# ---------------------------------------------------------------------
# List
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_sales_orders(search=None, status=None, limit=50, start=0, from_date=None, to_date=None):
	filters = {"docstatus": ["!=", 2]}
	if status and status != "All":
		if status == "Open":
			filters["per_delivered"] = ["<", 100]
			filters["docstatus"] = 1
		elif status == "Delivered":
			filters["per_delivered"] = 100
		elif status == "Draft":
			filters["docstatus"] = 0
	if search:
		filters["customer_name"] = ["like", f"%{search}%"]
	_date_filter(filters, from_date, to_date, "transaction_date")

	rows = frappe.get_all(
		"Sales Order",
		fields=[
			"name", "customer", "customer_name", "transaction_date", "delivery_date",
			"grand_total", "per_delivered", "per_billed", "status", "docstatus", "project",
		],
		filters=filters,
		order_by="transaction_date desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	names = [r.name for r in rows]
	qty_map = _get_qty_breakdown(names) if names else {}

	for r in rows:
		q = qty_map.get(r.name, {"ordered": 0, "delivered": 0})
		r["ordered_qty"] = q["ordered"]
		r["delivered_qty"] = q["delivered"]
		r["scheduled_qty"] = q.get("scheduled", 0)
		r["open_qty"] = max(flt(q["ordered"]) - flt(q["delivered"]), 0)

	total = frappe.db.count("Sales Order", filters)
	return {"rows": rows, "total": total}


def _get_qty_breakdown(sales_order_names):
	"""Ordered / delivered qty per SO from Sales Order Item, plus a provisional
	'scheduled' figure from Work Order until the Scheduling module defines its
	own source of truth (see note in get_sales_order_detail)."""
	placeholders = ", ".join(["%s"] * len(sales_order_names))

	ordered_rows = frappe.db.sql(
		f"""SELECT parent, SUM(qty) as qty FROM `tabSales Order Item`
		WHERE parent IN ({placeholders}) GROUP BY parent""",
		tuple(sales_order_names),
		as_dict=True,
	)
	delivered_rows = frappe.db.sql(
		f"""SELECT parent, SUM(delivered_qty) as qty FROM `tabSales Order Item`
		WHERE parent IN ({placeholders}) GROUP BY parent""",
		tuple(sales_order_names),
		as_dict=True,
	)
	scheduled_rows = frappe.db.sql(
		f"""SELECT sales_order as parent, SUM(qty) as qty FROM `tabDelite Order Schedule`
		WHERE sales_order IN ({placeholders}) AND docstatus IN (0, 1) GROUP BY sales_order""",
		tuple(sales_order_names),
		as_dict=True,
	)

	result = {n: {"ordered": 0, "delivered": 0, "scheduled": 0} for n in sales_order_names}
	for r in ordered_rows:
		result[r.parent]["ordered"] = flt(r.qty)
	for r in delivered_rows:
		result[r.parent]["delivered"] = flt(r.qty)
	for r in scheduled_rows:
		result[r.parent]["scheduled"] = flt(r.qty)
	return result


# ---------------------------------------------------------------------
# Detail
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_sales_order_detail(sales_order):
	so = frappe.get_doc("Sales Order", sales_order)

	items = []
	for item in so.items:
		items.append({
			"item_code": item.item_code,
			"item_name": item.item_name,
			"description": item.description,
			"qty": item.qty,
			"delivered_qty": item.delivered_qty,
			"rate": item.rate,
			"amount": item.amount,
			"is_bundle": bool(frappe.db.exists("Product Bundle", item.item_code)),
		})

	warehouse = None
	if so.project:
		warehouse = frappe.db.get_value(
			"Warehouse", {"custom_project": so.project, "disabled": 0}, "name"
		)

	qty = _get_qty_breakdown([sales_order]).get(sales_order, {"ordered": 0, "delivered": 0, "scheduled": 0})

	return {
		"name": so.name,
		"customer": so.customer,
		"customer_name": so.customer_name,
		"transaction_date": so.transaction_date,
		"delivery_date": so.delivery_date,
		"status": so.status,
		"docstatus": so.docstatus,
		"grand_total": so.grand_total,
		"project": so.project,
		"project_warehouse": warehouse,
		"items": items,
		"ordered_qty": qty["ordered"],
		"delivered_qty": qty["delivered"],
		"scheduled_qty": qty["scheduled"],
		"open_qty": max(flt(qty["ordered"]) - flt(qty["delivered"]), 0),
	}


# ---------------------------------------------------------------------
# Menu / Bundle picker (Sales Order Prompt: "Menu/Bundle should be
# selectable using existing ERPNext Bundle functionality")
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_menu_bundles(search=None):
	filters = {}
	if search:
		filters["new_item_code"] = ["like", f"%{search}%"]

	bundles = frappe.get_all(
		"Product Bundle",
		fields=["name", "new_item_code", "description"],
		filters=filters,
		limit_page_length=50,
	)
	for b in bundles:
		item = frappe.db.get_value(
			"Item", b.new_item_code, ["item_name", "standard_rate"], as_dict=True
		)
		b["item_name"] = item.item_name if item else b.new_item_code
		b["rate"] = item.standard_rate if item else 0

	# plain (non-bundle) sellable items too, since not every dish needs a bundle
	items = frappe.get_all(
		"Item",
		fields=["item_code", "item_name", "standard_rate"],
		filters={"disabled": 0, "is_sales_item": 1} if _has_field("Item", "is_sales_item") else {"disabled": 0},
		limit_page_length=50,
	)

	return {"bundles": bundles, "items": items}


def _has_field(doctype, fieldname):
	return frappe.db.has_column(doctype, fieldname)


# ---------------------------------------------------------------------
# Create + Confirm Sales Order
# ---------------------------------------------------------------------

@frappe.whitelist()
def create_sales_order(customer, delivery_date, items, order_date=None, project_name=None):
	"""Simplified create: items = [{item_code, qty, rate}]. No Blanket Order
	involved anywhere in this flow, per the master prompt.
	Also creates the linked Project and Project Warehouse immediately."""
	if isinstance(items, str):
		items = frappe.parse_json(items)
	if not items:
		frappe.throw(frappe._("Add at least one item to the order"))

	so = frappe.new_doc("Sales Order")
	so.customer = customer
	so.transaction_date = order_date or nowdate()
	so.delivery_date = delivery_date

	for row in items:
		so.append("items", {
			"item_code": row["item_code"],
			"qty": flt(row["qty"]),
			"rate": flt(row["rate"]),
			"delivery_date": delivery_date,
		})

	so.insert(ignore_permissions=False)

	project_id = _ensure_project(so, project_name)
	warehouse_name = _ensure_project_warehouse(so, project_id)

	return {
		"name": so.name,
		"project": project_id,
		"project_warehouse": warehouse_name,
	}


@frappe.whitelist()
def confirm_sales_order(sales_order):
	"""Submits the Sales Order, then creates/links its Project and Project
	Warehouse automatically. Users never create the warehouse by hand."""
	so = frappe.get_doc("Sales Order", sales_order)

	if so.docstatus == 0:
		so.submit()
		so.reload()

	project_name = _ensure_project(so)
	warehouse_name = _ensure_project_warehouse(so, project_name)

	return {"project": project_name, "project_warehouse": warehouse_name}


def _ensure_project(so, project_name=None):
	if so.project:
		return so.project

	project = frappe.new_doc("Project")
	project.project_name = project_name or f"{so.name} - {so.customer_name}"
	project.customer = so.customer
	project.expected_start_date = so.transaction_date
	project.expected_end_date = so.delivery_date
	project.sales_order = so.name if _has_field("Project", "sales_order") else None
	project.insert(ignore_permissions=True)

	frappe.db.set_value("Sales Order", so.name, "project", project.name)
	return project.name


def _ensure_project_warehouse(so, project_name):
	existing = frappe.db.get_value("Warehouse", {"custom_project": project_name, "disabled": 0}, "name")
	if existing:
		return existing

	company = so.company or frappe.defaults.get_user_default("company")
	company_abbr = frappe.get_cached_value("Company", company, "abbr") if company else ""

	warehouse_name = f"{so.name}-{project_name}-{company_abbr}"

	warehouse = frappe.new_doc("Warehouse")
	warehouse.warehouse_name = warehouse_name
	warehouse.name = warehouse_name
	warehouse.flags.name_set = True
	warehouse.company = company
	warehouse.custom_project = project_name
	warehouse.insert(ignore_permissions=True)

	return warehouse.name


def create_warehouse_on_submit(doc, method=None):
	"""Create linked Project and Warehouse when a Sales Order is submitted."""
	project_name = _ensure_project(doc)
	_ensure_project_warehouse(doc, project_name)


def delete_linked_project_and_warehouse(doc, method=None):
	"""Called from doc_events on Sales Order on_cancel / on_trash.
	Removes the linked Project and Project Warehouse that were created
	when the order was created."""
	if not doc.project:
		return

	project = doc.project

	# remove warehouse(s) tied to this project
	warehouses = frappe.get_all(
		"Warehouse",
		filters={"custom_project": project},
		pluck="name",
	)
	for wh in warehouses:
		try:
			frappe.delete_doc("Warehouse", wh, force=1, ignore_permissions=True)
		except Exception:
			frappe.log_error(
				title="Delete Project Warehouse",
				message=frappe.get_traceback(),
			)

	# remove project
	try:
		frappe.delete_doc("Project", project, force=1, ignore_permissions=True)
	except Exception:
		frappe.log_error(
			title="Delete Project",
			message=frappe.get_traceback(),
		)

	# clear the link on the sales order when cancelling so the doc is
	# not left pointing at a deleted project
	if method == "on_cancel":
		doc.project = None
