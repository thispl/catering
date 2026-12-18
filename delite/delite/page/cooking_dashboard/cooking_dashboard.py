import frappe
from frappe.utils import flt, cint, getdate, nowdate
from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict
from erpnext.manufacturing.doctype.work_order.work_order import make_stock_entry


@frappe.whitelist()
def get_dashboard_data(planning_date=None, from_date=None, to_date=None):
	planning_date = getdate(planning_date) if planning_date else getdate(nowdate())
	rows = _get_cooking_queue(planning_date, from_date, to_date)

	scheduled = len(rows)
	rm_ready = sum(1 for r in rows if r["rm_status"] == "ready" and r["cooking_status"] == "not_started")
	rm_waiting = sum(1 for r in rows if r["rm_status"] == "waiting" and r["cooking_status"] == "not_started")
	cooking = sum(1 for r in rows if r["cooking_status"] == "cooking")
	completed = sum(1 for r in rows if r["cooking_status"] == "completed")

	return {
		"planning_date": str(planning_date),
		"kpis": {
			"scheduled": {"value": scheduled, "trend_label": "dish lines today"},
			"rm_ready": {"value": rm_ready, "trend_label": "can start now"},
			"cooking": {"value": cooking, "trend_label": "in progress"},
			"completed": {"value": completed, "trend_label": "done today"},
			"rm_waiting": {"value": rm_waiting, "trend_label": "blocked on stock"},
		},
		"rows": rows,
	}


def _get_cooking_queue(planning_date, from_date=None, to_date=None):
	params = []
	if from_date or to_date:
		# Date range picked -> show every scheduled line inside it.
		where = "dos.qty > 0"
		if from_date:
			where += " AND dos.schedule_date >= %s"
			params.append(getdate(from_date))
		if to_date:
			where += " AND dos.schedule_date <= %s"
			params.append(getdate(to_date))
	else:
		# No range -> the single planning day.
		where = "dos.schedule_date = %s AND dos.qty > 0"
		params.append(planning_date)

	schedule_rows = frappe.db.sql(
		f"""SELECT dos.sales_order, dos.sales_order_item, dos.item_code, dos.qty, dos.project_warehouse,
			dos.schedule_date, so.customer_name
		FROM `tabDelite Order Schedule` dos
		INNER JOIN `tabSales Order` so ON so.name = dos.sales_order
		WHERE {where}
		ORDER BY so.name""",
		tuple(params),
		as_dict=True,
	)

	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)

	rows = []
	for row in schedule_rows:
		warehouse = row.project_warehouse or frappe.db.get_value(
			"Warehouse", {"company": company, "is_group": 0}, "name"
		)

		# Explode Product Bundle (Menu) into individual child dishes.
		# Cooking is only for Dishes, not for Menu bundles.
		bundle_items = _get_bundle_items(row.item_code)
		if bundle_items:
			dish_lines = [(child.item_code, flt(row.qty) * flt(child.qty)) for child in bundle_items]
		else:
			dish_lines = [(row.item_code, flt(row.qty))]

		for dish_code, dish_qty in dish_lines:
			# Only dishes go to the kitchen — bought-out items bundled in the
			# menu (curd, pickle, appalam, banana…) are not cooked.
			if frappe.get_cached_value("Item", dish_code, "item_group") != "Dish":
				continue
			bom_name = _get_default_bom(dish_code)
			rm_status = "ready" if (bom_name and _is_dish_covered(dish_code, dish_qty, warehouse, company)) else "waiting"

			work_order_filters = {
				"sales_order": row.sales_order,
				"production_item": dish_code,
				"docstatus": 1,
				"planned_start_date": [
					"between",
					[f"{row.schedule_date} 00:00:00", f"{row.schedule_date} 23:59:59"],
				],
			}
			if row.sales_order_item:
				work_order_filters["sales_order_item"] = row.sales_order_item

			work_order = frappe.db.get_value(
				"Work Order",
				work_order_filters,
				["name", "status"],
				as_dict=True,
				order_by="creation desc",
			)

			if not work_order:
				cooking_status = "not_started"
				work_order_name = None
			elif work_order.status in ("Completed",):
				cooking_status = "completed"
				work_order_name = work_order.name
			else:
				cooking_status = "cooking"
				work_order_name = work_order.name

			rows.append({
				"sales_order": row.sales_order,
				"sales_order_item": row.sales_order_item,
				"customer_name": row.customer_name,
				"item_code": dish_code,
				"schedule_date": str(row.schedule_date),
				"qty": dish_qty,
				"warehouse": warehouse,
				"has_bom": bool(bom_name),
				"rm_status": rm_status,
				"cooking_status": cooking_status,
				"work_order": work_order_name,
			})

	return rows


def _get_default_bom(item_code):
	bom = frappe.db.get_value("Item", item_code, "default_bom")
	if not bom:
		bom = frappe.db.get_value(
			"BOM", {"item": item_code, "is_active": 1, "is_default": 1, "docstatus": 1}, "name"
		)
	if not bom:
		bom = frappe.db.get_value("BOM", {"item": item_code, "is_active": 1, "docstatus": 1}, "name")
	return bom


def _get_bundle_items(item_code):
	"""Return child items/qtys if this is a Product Bundle (Menu)."""
	return frappe.get_all("Product Bundle Item", {"parent": item_code}, ["item_code", "qty"])


def _is_dish_covered(item_code, qty, warehouse, company):
	"""Check whether all raw materials for a single dish are in stock."""
	bom_name = _get_default_bom(item_code)
	if not bom_name:
		return False
	exploded = get_bom_items_as_dict(bom_name, company, qty=flt(qty), fetch_exploded=1, fetch_secondary_items=0)
	for item, data in exploded.items():
		bin_data = frappe.db.get_value(
			"Bin", {"item_code": item, "warehouse": warehouse}, ["actual_qty", "reserved_qty"], as_dict=True
		)
		available = flt(bin_data.actual_qty) if bin_data else 0
		reserved = flt(bin_data.reserved_qty) if bin_data else 0
		if max(available - reserved, 0) < flt(data.get("qty")):
			return False
	return True


# ---------------------------------------------------------------------
# Actions
# ---------------------------------------------------------------------

@frappe.whitelist()
def start_cooking(sales_order, item_code, qty, warehouse, sales_order_item=None, schedule_date=None):
	"""Creates and submits a Work Order for a single Dish.
	skip_transfer=1 means no separate Material Transfer step - kitchen staff
	go straight to Complete Cooking, which backflushes raw materials automatically."""
	bom_name = _get_default_bom(item_code)
	if not bom_name:
		frappe.throw(frappe._("No active recipe (BOM) found for {0}. Add one in Menu Setup first.").format(item_code))

	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)

	wo = _make_work_order(item_code, bom_name, flt(qty), sales_order, warehouse, company, sales_order_item, schedule_date)
	return {"work_order": wo.name}


def _make_work_order(item_code, bom_name, qty, sales_order, warehouse, company, sales_order_item=None, schedule_date=None):
	wo = frappe.new_doc("Work Order")
	wo.production_item = item_code
	wo.bom_no = bom_name
	wo.qty = flt(qty)
	wo.sales_order = sales_order
	wo.sales_order_item = sales_order_item
	wo.company = company
	wo.wip_warehouse = warehouse
	wo.fg_warehouse = warehouse
	wo.source_warehouse = warehouse
	wo.skip_transfer = 1
	wo.planned_start_date = (
		f"{getdate(schedule_date)} 08:00:00" if schedule_date else frappe.utils.now_datetime()
	)
	wo.insert(ignore_permissions=True)
	wo.submit()
	return wo


@frappe.whitelist()
def complete_cooking(work_order):
	"""Generates and submits the Manufacture Stock Entry - the actual
	consume-RM/produce-FG transaction - via ERPNext's own Work Order
	helper, exactly what the 'Make > Manufacture' button in the standard
	Work Order form does."""
	se_dict = make_stock_entry(work_order, "Manufacture")
	se = frappe.get_doc(se_dict)
	se.posting_date = nowdate()
	se.insert(ignore_permissions=True)
	se.submit()
	return {"stock_entry": se.name}


@frappe.whitelist()
def cook_dish(sales_order, item_code, qty, warehouse, sales_order_item=None, schedule_date=None):
	"""One-click cooking from Inventory RM Notification:
	creates the Work Order and immediately submits the Manufacture Stock Entry."""
	start = start_cooking(sales_order, item_code, qty, warehouse, sales_order_item=sales_order_item, schedule_date=schedule_date)
	complete = complete_cooking(start["work_order"])
	return {"work_order": start["work_order"], "stock_entry": complete["stock_entry"]}
