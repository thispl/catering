import frappe
from frappe.utils import flt, cint, getdate, nowdate
from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict


@frappe.whitelist()
def get_dashboard_data(from_date=None, to_date=None):
	return {"kpis": get_kpis()}


def get_kpis():
	total_items = cint(frappe.db.count("Item", {"disabled": 0}))
	raw_materials = cint(frappe.db.count("Item", {"disabled": 0, "is_stock_item": 1}))

	stock_totals = frappe.db.sql(
		"""SELECT SUM(actual_qty) as available, SUM(reserved_qty) as reserved,
			SUM(stock_value) as value
		FROM `tabBin`""",
		as_dict=True,
	)[0]

	low_stock = cint(
		frappe.db.sql(
			"""SELECT COUNT(DISTINCT b.item_code) FROM `tabBin` b
			INNER JOIN `tabItem` i ON i.item_code = b.item_code
			LEFT JOIN `tabItem Reorder` ir ON ir.parent = i.name AND ir.warehouse = b.warehouse
			WHERE i.disabled = 0
				AND b.actual_qty <= COALESCE(NULLIF(ir.warehouse_reorder_level, 0), NULLIF(i.safety_stock, 0), 0)
				AND COALESCE(NULLIF(ir.warehouse_reorder_level, 0), NULLIF(i.safety_stock, 0), 0) > 0"""
		)[0][0]
	)

	return {
		"total_items": {"value": total_items, "trend_label": "active"},
		"raw_materials": {"value": raw_materials, "trend_label": "stock items"},
		"available_stock": {"value": round(flt(stock_totals.available), 1), "trend_label": "units on hand"},
		"reserved_stock": {"value": round(flt(stock_totals.reserved), 1), "trend_label": "committed"},
		"low_stock": {"value": low_stock, "trend_label": "below reorder level"},
		"stock_value": {"value": round(flt(stock_totals.value), 2), "trend_label": "total valuation", "is_currency": True},
	}


def _schedule_date_filter(from_date, to_date):
	"""Build schedule_date SQL condition and params.
	When no dates are supplied, return empty condition so all schedules show."""
	condition = ""
	params = []
	if from_date and to_date:
		condition = "dos.schedule_date >= %s AND dos.schedule_date <= %s"
		params = [getdate(from_date), getdate(to_date)]
	elif from_date:
		condition = "dos.schedule_date >= %s"
		params = [getdate(from_date)]
	elif to_date:
		condition = "dos.schedule_date <= %s"
		params = [getdate(to_date)]
	return condition, params


def _get_default_bom(item_code):
	"""Return the default/active BOM for an item, using the Item's default_bom field first."""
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


def _explode_dish_rm(item_code, qty, warehouse, company):
	"""Explode one dish into its raw materials for the given qty."""
	bom_name = _get_default_bom(item_code)
	if not bom_name:
		return {}
	exploded = get_bom_items_as_dict(
		bom_name, company, qty=flt(qty), fetch_exploded=1, fetch_secondary_items=0
	)
	material_map = {}
	for rm_item, data in exploded.items():
		material_map[(rm_item, warehouse)] = {
			"item_code": rm_item,
			"item_name": data.get("item_name") or rm_item,
			"warehouse": warehouse,
			"required_qty": flt(data.get("qty")),
			"uom": data.get("stock_uom") or data.get("uom"),
		}
	return material_map


def _explode_rm_requirements(item_code, qty, warehouse, company):
	"""Explode a scheduled item (dish or menu bundle) into its raw material needs.
	Returns a tuple (material_map, all_found_boms)."""
	bundle_items = _get_bundle_items(item_code)
	if not bundle_items:
		return _explode_dish_rm(item_code, qty, warehouse, company), True

	material_map = {}
	all_found = True
	for child in bundle_items:
		child_map = _explode_dish_rm(child.item_code, flt(qty) * flt(child.qty), warehouse, company)
		if not child_map:
			all_found = False
			continue
		for key, val in child_map.items():
			if key in material_map:
				material_map[key]["required_qty"] += val["required_qty"]
			else:
				material_map[key] = val
	return material_map, all_found


# ---------------------------------------------------------------------
# Raw Material Status
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_raw_material_status(search=None, from_date=None, to_date=None, limit=50, start=0):
	"""Holistic view: required qty aggregated across scheduled demand vs current stock."""

	date_condition, params = _schedule_date_filter(from_date, to_date)
	where = "dos.qty > 0"
	if date_condition:
		where += f" AND {date_condition}"

	schedule_rows = frappe.db.sql(
		f"""SELECT dos.item_code, dos.qty, dos.project_warehouse
		FROM `tabDelite Order Schedule` dos
		WHERE {where}""",
		tuple(params),
		as_dict=True,
	)

	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)

	material_map = {}
	for row in schedule_rows:
		warehouse = row.project_warehouse or frappe.db.get_value(
			"Warehouse", {"company": company, "is_group": 0}, "name"
		)
		exploded, _ = _explode_rm_requirements(row.item_code, row.qty, warehouse, company)
		if not exploded:
			continue

		for key, data in exploded.items():
			item_code = data["item_code"]
			if search and search.lower() not in item_code.lower() and search.lower() not in data["item_name"].lower():
				continue
			if key not in material_map:
				material_map[key] = {
					"item_code": item_code,
					"item_name": data["item_name"],
					"warehouse": warehouse,
					"required_qty": 0,
					"uom": data["uom"],
				}
			material_map[key]["required_qty"] += data["required_qty"]

	mehta_stock = _mehta_stock_map()

	for key, m in material_map.items():
		item_code, warehouse = key
		bin_data = frappe.db.get_value(
			"Bin", {"item_code": item_code, "warehouse": warehouse},
			["actual_qty", "reserved_qty"], as_dict=True,
		)
		available = flt(bin_data.actual_qty) if bin_data else 0
		reserved = flt(bin_data.reserved_qty) if bin_data else 0
		free_qty = max(available - reserved, 0)

		m["available_qty"] = available
		m["reserved_qty"] = reserved
		m["mehta_qty"] = mehta_stock.get(item_code, 0)
		m["shortage_qty"] = max(round(m["required_qty"] - free_qty, 2), 0)
		m["status"] = "green" if m["shortage_qty"] <= 0 else ("orange" if free_qty > 0 else "red")

	rows = sorted(material_map.values(), key=lambda m: (-m["shortage_qty"], m["item_name"]))
	total = len(rows)
	return {"rows": rows[cint(start): cint(start) + cint(limit)], "total": total}


# ---------------------------------------------------------------------
# Store stock (Mehta Stock Details warehouse)
# ---------------------------------------------------------------------

def _mehta_warehouse():
	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)
	return frappe.db.get_value(
		"Warehouse", {"warehouse_name": "Mehta Stock Details", "company": company}, "name"
	)


def _mehta_stock_map():
	"""item_code -> actual_qty in the Mehta Stock Details warehouse."""
	wh = _mehta_warehouse()
	if not wh:
		return {}
	return {
		b.item_code: flt(b.actual_qty)
		for b in frappe.get_all("Bin", {"warehouse": wh}, ["item_code", "actual_qty"])
	}


@frappe.whitelist()
def get_store_stock():
	"""All items counted in the Mehta Stock Details warehouse (CKV stock take)."""
	wh = _mehta_warehouse()
	if not wh:
		return {"warehouse": None, "rows": []}
	rows = frappe.db.sql(
		"""SELECT b.item_code, i.item_name, b.actual_qty, i.stock_uom AS uom,
			b.valuation_rate AS rate, b.stock_value AS value
		FROM `tabBin` b
		INNER JOIN `tabItem` i ON i.name = b.item_code
		WHERE b.warehouse = %s AND b.actual_qty > 0
		ORDER BY b.stock_value DESC""",
		wh,
		as_dict=True,
	)
	return {"warehouse": wh, "rows": rows}


# ---------------------------------------------------------------------
# RM Notifications
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_rm_notifications(from_date=None, to_date=None, limit=20):
	"""Scheduled order lines whose full raw-material requirement is now
	covered by stock - the trigger to move into Cooking."""

	date_condition, params = _schedule_date_filter(from_date, to_date)
	where = "dos.qty > 0"
	if date_condition:
		where += f" AND {date_condition}"

	schedule_rows = frappe.db.sql(
		f"""SELECT dos.sales_order, dos.sales_order_item, dos.item_code, dos.qty,
			dos.schedule_date, dos.project_warehouse, so.customer_name
		FROM `tabDelite Order Schedule` dos
		INNER JOIN `tabSales Order` so ON so.name = dos.sales_order
		WHERE {where}
		ORDER BY dos.schedule_date ASC
		LIMIT 100""",
		tuple(params),
		as_dict=True,
	)

	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)

	notifications = []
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
			# Skip if already cooking / completed for this dish
			wo_filters = {
				"sales_order": row.sales_order,
				"production_item": dish_code,
				"docstatus": ["!=", 2],
			}
			if row.sales_order_item:
				wo_filters["sales_order_item"] = row.sales_order_item
			if frappe.db.exists("Work Order", wo_filters):
				continue

			bom_name = _get_default_bom(dish_code)
			if not bom_name:
				continue

			exploded = get_bom_items_as_dict(
				bom_name, company, qty=dish_qty, fetch_exploded=1, fetch_secondary_items=0
			)

			fully_covered = True
			for item_code, data in exploded.items():
				bin_data = frappe.db.get_value(
					"Bin", {"item_code": item_code, "warehouse": warehouse},
					["actual_qty", "reserved_qty"], as_dict=True,
				)
				available = flt(bin_data.actual_qty) if bin_data else 0
				reserved = flt(bin_data.reserved_qty) if bin_data else 0
				if max(available - reserved, 0) < flt(data.get("qty")):
					fully_covered = False
					break

			if fully_covered:
				notifications.append({
					"sales_order": row.sales_order,
					"sales_order_item": row.sales_order_item,
					"customer_name": row.customer_name,
					"dish": dish_code,
					"qty": dish_qty,
					"schedule_date": str(row.schedule_date),
					"project_warehouse": warehouse,
				})

			if len(notifications) >= cint(limit):
				break

		if len(notifications) >= cint(limit):
			break

	return {"rows": notifications}


# ---------------------------------------------------------------------
# Recent RM receipts (Stock Updated) - purely informational feed
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_recent_receipts(limit=10):
	rows = frappe.get_all(
		"Purchase Receipt",
		fields=["name", "supplier", "posting_date", "grand_total", "status"],
		filters={"docstatus": 1},
		order_by="posting_date desc, creation desc",
		limit_page_length=cint(limit),
	)
	return {"rows": rows}
