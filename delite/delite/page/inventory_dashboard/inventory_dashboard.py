import frappe
from frappe.utils import flt, cint, getdate, nowdate
from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict


@frappe.whitelist()
def get_dashboard_data():
	return {"kpis": get_kpis()}


def get_kpis():
	total_items = cint(frappe.db.count("Item", {"disabled": 0}))
	raw_materials = cint(
		frappe.db.count("Item", {"disabled": 0, "is_stock_item": 1, "include_item_in_manufacturing": 0})
	)

	stock_totals = frappe.db.sql(
		"""SELECT SUM(actual_qty) as available, SUM(reserved_qty) as reserved,
			SUM(actual_qty * valuation_rate) as value
		FROM `tabBin`""",
		as_dict=True,
	)[0]

	low_stock = cint(
		frappe.db.sql(
			"""SELECT COUNT(DISTINCT b.item_code) FROM `tabBin` b
			INNER JOIN `tabItem Reorder` ir ON ir.parent = b.item_code AND ir.warehouse = b.warehouse
			WHERE b.actual_qty <= ir.warehouse_reorder_level AND ir.warehouse_reorder_level > 0"""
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


# ---------------------------------------------------------------------
# Raw Material Status
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_raw_material_status(search=None, limit=50, start=0):
	"""Holistic view: required qty aggregated across ALL upcoming scheduled
	demand (not one planning date like MRP), vs current stock."""
	today = getdate(nowdate())
	schedule_rows = frappe.db.sql(
		"""SELECT dos.item_code, dos.qty, dos.project_warehouse
		FROM `tabDelite Order Schedule` dos
		WHERE dos.schedule_date >= %s AND dos.qty > 0""",
		(today,),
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
		bom_name = frappe.db.get_value(
			"BOM", {"item": row.item_code, "is_active": 1, "is_default": 1, "docstatus": 1}, "name"
		) or frappe.db.get_value("BOM", {"item": row.item_code, "is_active": 1, "docstatus": 1}, "name")

		if not bom_name:
			continue

		exploded = get_bom_items_as_dict(
			bom_name, company, qty=flt(row.qty), fetch_exploded=1, fetch_scrap_items=0
		)
		for item_code, data in exploded.items():
			if search and search.lower() not in item_code.lower() and search.lower() not in (data.get("item_name") or "").lower():
				continue
			key = (item_code, warehouse)
			if key not in material_map:
				material_map[key] = {
					"item_code": item_code,
					"item_name": data.get("item_name") or item_code,
					"warehouse": warehouse,
					"required_qty": 0,
					"uom": data.get("stock_uom") or data.get("uom"),
				}
			material_map[key]["required_qty"] += flt(data.get("qty"))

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
		m["shortage_qty"] = max(round(m["required_qty"] - free_qty, 2), 0)
		m["status"] = "green" if m["shortage_qty"] <= 0 else ("orange" if free_qty > 0 else "red")

	rows = sorted(material_map.values(), key=lambda m: (-m["shortage_qty"], m["item_name"]))
	total = len(rows)
	return {"rows": rows[cint(start): cint(start) + cint(limit)], "total": total}


# ---------------------------------------------------------------------
# RM Notifications
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_rm_notifications(limit=20):
	"""Scheduled order lines whose full raw-material requirement is now
	covered by stock - the trigger to move into Cooking."""
	today = getdate(nowdate())

	schedule_rows = frappe.db.sql(
		"""SELECT dos.sales_order, dos.sales_order_item, dos.item_code, dos.qty,
			dos.schedule_date, dos.project_warehouse, so.customer_name
		FROM `tabDelite Order Schedule` dos
		INNER JOIN `tabSales Order` so ON so.name = dos.sales_order
		WHERE dos.schedule_date >= %s AND dos.qty > 0
		ORDER BY dos.schedule_date ASC
		LIMIT 100""",
		(today,),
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
		bom_name = frappe.db.get_value(
			"BOM", {"item": row.item_code, "is_active": 1, "is_default": 1, "docstatus": 1}, "name"
		) or frappe.db.get_value("BOM", {"item": row.item_code, "is_active": 1, "docstatus": 1}, "name")

		if not bom_name:
			continue

		exploded = get_bom_items_as_dict(
			bom_name, company, qty=flt(row.qty), fetch_exploded=1, fetch_scrap_items=0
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
				"customer_name": row.customer_name,
				"dish": row.item_code,
				"qty": row.qty,
				"schedule_date": str(row.schedule_date),
				"project_warehouse": warehouse,
			})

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
