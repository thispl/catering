import frappe
from frappe.utils import flt, cint, getdate, nowdate
from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict


@frappe.whitelist()
def get_dashboard_data(planning_date=None):
	planning_date = getdate(planning_date) if planning_date else getdate(nowdate())
	result = _compute_mrp(planning_date)
	return {
		"planning_date": str(planning_date),
		"kpis": _build_kpis(result, planning_date),
		"materials": result["materials"],
		"ready_orders": result["ready_orders"],
		"short_orders": result["short_orders"],
	}


@frappe.whitelist()
def run_mrp(planning_date):
	"""Recompute is the same as viewing for this POC - there's no separate
	persisted 'plan' record, everything is derived live from Scheduling +
	BOM + Bin so it's always current."""
	return get_dashboard_data(planning_date)


def _build_kpis(result, planning_date):
	materials = result["materials"]
	rm_required = sum(flt(m["required_qty"]) for m in materials)
	rm_available = sum(min(flt(m["available_qty"]), flt(m["required_qty"])) for m in materials)
	rm_shortage = sum(flt(m["shortage_qty"]) for m in materials)

	mr_count = cint(
		frappe.db.count("Material Request", {"transaction_date": planning_date, "docstatus": ["!=", 2]})
	)

	return {
		"scheduled_orders": {"value": len(result["ready_orders"]) + len(result["short_orders"]), "trend_label": "for this date"},
		"rm_required": {"value": round(rm_required, 1), "trend_label": "across all materials"},
		"rm_available": {"value": round(rm_available, 1), "trend_label": "in stock"},
		"rm_shortage": {"value": round(rm_shortage, 1), "trend_label": "to procure"},
		"ready_for_cooking": {"value": len(result["ready_orders"]), "trend_label": "orders fully covered"},
		"material_requests": {"value": mr_count, "trend_label": "linked to this date"},
	}


# ---------------------------------------------------------------------
# Core computation
# ---------------------------------------------------------------------

def _compute_mrp(planning_date):
	schedule_rows = frappe.db.sql(
		"""SELECT dos.sales_order, dos.sales_order_item, dos.item_code, dos.qty, dos.project_warehouse,
			so.customer_name
		FROM `tabDelite Order Schedule` dos
		INNER JOIN `tabSales Order` so ON so.name = dos.sales_order
		WHERE dos.schedule_date = %s AND dos.qty > 0""",
		(planning_date,),
		as_dict=True,
	)

	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)

	# material_key = (item_code, warehouse) -> aggregated requirement
	material_map = {}
	# order_requirements: sales_order -> list of (material_key, qty) so we can
	# later decide which orders are fully covered
	order_requirements = {}

	for row in schedule_rows:
		warehouse = row.project_warehouse or _default_warehouse(company)
		bom_name = _get_default_bom(row.item_code)

		order_requirements.setdefault(row.sales_order, {
			"sales_order": row.sales_order,
			"customer_name": row.customer_name,
			"dish": row.item_code,
			"qty": row.qty,
			"requirements": [],
			"has_bom": bool(bom_name),
		})

		if not bom_name:
			continue  # flagged in Menu Setup's "Missing Recipe" KPI already

		exploded = get_bom_items_as_dict(
			bom_name, company, qty=flt(row.qty), fetch_exploded=1, fetch_scrap_items=0
		)

		for item_code, data in exploded.items():
			key = (item_code, warehouse)
			required_qty = flt(data.get("qty"))
			if key not in material_map:
				material_map[key] = {
					"item_code": item_code,
					"item_name": data.get("item_name") or item_code,
					"warehouse": warehouse,
					"required_qty": 0,
					"uom": data.get("stock_uom") or data.get("uom"),
				}
			material_map[key]["required_qty"] += required_qty
			order_requirements[row.sales_order]["requirements"].append((key, required_qty))

	# stock availability per (item_code, warehouse)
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

		if m["shortage_qty"] <= 0:
			m["status"] = "green"
		elif free_qty > 0:
			m["status"] = "orange"
		else:
			m["status"] = "red"

	materials = sorted(material_map.values(), key=lambda m: (-m["shortage_qty"], m["item_name"]))

	ready_orders, short_orders = [], []
	for so_name, info in order_requirements.items():
		if not info["has_bom"]:
			short_orders.append({**info, "reason": "No active recipe (BOM) for this dish"})
			continue
		is_short = any(material_map[key]["shortage_qty"] > 0 for key, _qty in info["requirements"])
		(short_orders if is_short else ready_orders).append(info)

	return {"materials": materials, "ready_orders": ready_orders, "short_orders": short_orders}


def _get_default_bom(item_code):
	bom = frappe.db.get_value(
		"BOM", {"item": item_code, "is_active": 1, "is_default": 1, "docstatus": 1}, "name"
	)
	if not bom:
		bom = frappe.db.get_value(
			"BOM", {"item": item_code, "is_active": 1, "docstatus": 1}, "name"
		)
	return bom


def _default_warehouse(company):
	return frappe.db.get_value("Warehouse", {"company": company, "is_group": 0}, "name")


# ---------------------------------------------------------------------
# Material Request creation
# ---------------------------------------------------------------------

@frappe.whitelist()
def create_material_requests(planning_date):
	planning_date = getdate(planning_date)
	result = _compute_mrp(planning_date)
	shortage_items = [m for m in result["materials"] if m["shortage_qty"] > 0]

	if not shortage_items:
		return {"created": [], "message": "No shortage - nothing to request."}

	by_warehouse = {}
	for m in shortage_items:
		by_warehouse.setdefault(m["warehouse"], []).append(m)

	created = []
	for warehouse, items in by_warehouse.items():
		mr = frappe.new_doc("Material Request")
		mr.material_request_type = "Purchase"
		mr.transaction_date = planning_date
		mr.schedule_date = planning_date

		for item in items:
			mr.append("items", {
				"item_code": item["item_code"],
				"qty": item["shortage_qty"],
				"warehouse": item["warehouse"],
				"schedule_date": planning_date,
			})

		mr.insert(ignore_permissions=True)
		created.append(mr.name)

	return {"created": created}
