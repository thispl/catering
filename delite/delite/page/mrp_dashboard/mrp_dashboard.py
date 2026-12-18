# import frappe
# from frappe.utils import flt, cint, getdate, nowdate
# from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict


# @frappe.whitelist()
# def get_dashboard_data(from_date=None, to_date=None):
# 	today = getdate(nowdate())
# 	from_date = getdate(from_date) if from_date else today
# 	to_date = getdate(to_date) if to_date else today
# 	if from_date > to_date:
# 		from_date, to_date = to_date, from_date

# 	result = _compute_mrp(from_date, to_date)
# 	return {
# 		"from_date": str(from_date),
# 		"to_date": str(to_date),
# 		"kpis": _build_kpis(result, from_date, to_date),
# 		"materials": result["materials"],
# 		"ready_orders": result["ready_orders"],
# 		"short_orders": result["short_orders"],
# 	}


# @frappe.whitelist()
# def run_mrp(from_date, to_date):
# 	"""Recompute is the same as viewing for this POC - there's no separate
# 	persisted 'plan' record, everything is derived live from Scheduling +
# 	BOM + Bin so it's always current."""
# 	return get_dashboard_data(from_date, to_date)


# def _build_kpis(result, from_date, to_date):
# 	materials = result["materials"]
# 	rm_required = sum(flt(m["required_qty"]) for m in materials)
# 	rm_available = sum(min(flt(m["available_qty"]), flt(m["required_qty"])) for m in materials)
# 	rm_shortage = sum(flt(m["shortage_qty"]) for m in materials)

# 	mr_filters = {"transaction_date": ["between", [from_date, to_date]], "docstatus": ["!=", 2]}
# 	mr_count = cint(frappe.db.count("Material Request", mr_filters))

# 	return {
# 		"scheduled_orders": {"value": result["scheduled_count"], "trend_label": "in this period"},
# 		"rm_required": {"value": round(rm_required, 1), "trend_label": "required for period"},
# 		"rm_available": {"value": round(rm_available, 1), "trend_label": "in project warehouse"},
# 		"rm_shortage": {"value": round(rm_shortage, 1), "trend_label": "to procure"},
# 		"ready_for_cooking": {"value": len(result["ready_orders"]), "trend_label": "orders fully covered"},
# 		"material_requests": {"value": mr_count, "trend_label": "in this period"},
# 	}


# def _get_display_uom_factor(uom):
# 	if not uom:
# 		return uom, 1
# 	u = uom.lower()
# 	if u in {"gram", "grams", "g"}:
# 		return "KG", 0.001
# 	if u in {"millilitre", "milliliter", "ml", "millilitres", "milliliters"}:
# 		return "Litre", 0.001
# 	return uom, 1


# # ---------------------------------------------------------------------
# # Core computation
# # ---------------------------------------------------------------------

# def _compute_mrp(from_date, to_date):
# 	schedule_rows = frappe.db.sql(
# 		"""SELECT dos.sales_order, dos.sales_order_item, dos.item_code, dos.qty, dos.project_warehouse,
# 			so.customer_name, so.project
# 		FROM `tabDelite Order Schedule` dos
# 		INNER JOIN `tabSales Order` so ON so.name = dos.sales_order
# 		WHERE dos.schedule_date BETWEEN %s AND %s AND dos.qty > 0""",
# 		(from_date, to_date),
# 		as_dict=True,
# 	)

# 	company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value(
# 		"Global Defaults", "default_company"
# 	)

# 	# material_key = (item_code, warehouse) -> aggregated requirement
# 	material_map = {}
# 	# order_requirements: sales_order -> list of (material_key, qty) so we can
# 	# later decide which orders are fully covered
# 	order_requirements = {}

# 	for row in schedule_rows:
# 		warehouse = _resolve_project_warehouse(row, company)
# 		order_info = order_requirements.setdefault(row.sales_order, {
# 			"sales_order": row.sales_order,
# 			"customer_name": row.customer_name,
# 			"dish": row.item_code,
# 			"qty": 0,
# 			"requirements": [],
# 			"has_bom": True,
# 		})
# 		order_info["qty"] += flt(row.qty)
# 		if not order_info.get("dish"):
# 			order_info["dish"] = row.item_code
# 		_process_item(row.item_code, flt(row.qty), warehouse, company, material_map, order_info, top_level=True)

# 	# stock availability per (item_code, warehouse)
# 	company_warehouses = [w.name for w in frappe.get_all("Warehouse", {"company": company, "is_group": 0}, "name")]
# 	item_codes = list({k[0] for k in material_map.keys()})
# 	all_bins = frappe.get_all(
# 		"Bin",
# 		filters={"item_code": ["in", item_codes], "warehouse": ["in", company_warehouses]},
# 		fields=["item_code", "warehouse", "actual_qty", "reserved_qty"],
# 	)
# 	bins_by_item = {}
# 	for b in all_bins:
# 		bins_by_item.setdefault(b.item_code, []).append(b)

# 	# existing open / in-pipeline material requests per (item, warehouse)
# 	warehouses = list({k[1] for k in material_map.keys()})
# 	mr_qty_map = {}
# 	if item_codes and warehouses:
# 		item_ph = ", ".join(["%s"] * len(item_codes))
# 		wh_ph = ", ".join(["%s"] * len(warehouses))
# 		mr_qty_rows = frappe.db.sql(
# 			f"""SELECT mri.item_code, mri.warehouse,
# 				SUM(CASE WHEN mr.docstatus = 0 THEN mri.qty ELSE 0 END) as draft_qty,
# 				SUM(CASE WHEN mr.docstatus = 1 THEN mri.qty ELSE 0 END) as open_qty
# 			FROM `tabMaterial Request Item` mri
# 			INNER JOIN `tabMaterial Request` mr ON mr.name = mri.parent
# 			WHERE mri.item_code IN ({item_ph})
# 			AND mri.warehouse IN ({wh_ph})
# 			AND mr.docstatus != 2
# 			AND mr.status NOT IN ('Cancelled', 'Received', 'Stopped')
# 			GROUP BY mri.item_code, mri.warehouse""",
# 			tuple(item_codes) + tuple(warehouses),
# 			as_dict=True,
# 		)
# 		mr_qty_map = {
# 			(r["item_code"], r["warehouse"]): {
# 				"draft_qty": flt(r["draft_qty"]),
# 				"open_qty": flt(r["open_qty"]),
# 			}
# 			for r in mr_qty_rows
# 		}

# 	for key, m in material_map.items():
# 		item_code, warehouse = key
# 		bins = bins_by_item.get(item_code, [])
# 		project_bin = next((b for b in bins if b.warehouse == warehouse), None)

# 		available = flt(project_bin.actual_qty) if project_bin else 0
# 		reserved = flt(project_bin.reserved_qty) if project_bin else 0
# 		free_qty = max(available - reserved, 0)

# 		total_actual = sum(flt(b.actual_qty) for b in bins)
# 		total_reserved = sum(flt(b.reserved_qty) for b in bins)

# 		mr_info = mr_qty_map.get((item_code, warehouse), {"draft_qty": 0, "open_qty": 0})
# 		mr_draft_qty = mr_info["draft_qty"]
# 		mr_open_qty = mr_info["open_qty"]
# 		mr_qty = mr_draft_qty + mr_open_qty

# 		# shortage is based on physical stock only
# 		shortage_qty = max(round(m["required_qty"] - free_qty, 2), 0)
# 		# balance to request considers MRs already raised
# 		balance_shortage = max(round(shortage_qty - mr_qty, 2), 0)

# 		m["available_qty"] = available
# 		m["reserved_qty"] = reserved
# 		m["mr_qty"] = mr_qty
# 		m["mr_draft_qty"] = mr_draft_qty
# 		m["mr_open_qty"] = mr_open_qty
# 		m["shortage_qty"] = shortage_qty
# 		m["balance_shortage"] = balance_shortage

# 		m["total_stock"] = total_actual
# 		m["total_reserved"] = total_reserved
# 		m["stock_by_warehouse"] = sorted([
# 			{
# 				"warehouse": b.warehouse,
# 				"actual_qty": flt(b.actual_qty),
# 				"reserved_qty": flt(b.reserved_qty),
# 				"free_qty": max(flt(b.actual_qty) - flt(b.reserved_qty), 0),
# 			} for b in bins
# 		], key=lambda x: (-x["actual_qty"], x["warehouse"]))

# 		# status reflects physical availability; only green when in warehouse
# 		if shortage_qty <= 0:
# 			m["status"] = "green"
# 		elif mr_draft_qty > 0:
# 			m["status"] = "blue"
# 		elif mr_open_qty > 0:
# 			m["status"] = "purple"
# 		elif free_qty > 0:
# 			m["status"] = "orange"
# 		else:
# 			m["status"] = "red"

# 		# dashboard display UOM: gram -> kg, millilitre -> litre; MR still uses original UOM/qty
# 		display_uom, factor = _get_display_uom_factor(m["uom"])
# 		m["display_uom"] = display_uom
# 		for key in ["required_qty", "available_qty", "mr_qty", "total_stock", "shortage_qty", "balance_shortage"]:
# 			m[f"display_{key}"] = flt(m[key]) * factor

# 	materials = sorted(material_map.values(), key=lambda m: (-m["balance_shortage"], m["item_name"]))

# 	ready_orders, short_orders = [], []
# 	for so_name, info in order_requirements.items():
# 		if not info["has_bom"]:
# 			short_orders.append({**info, "reason": "No active recipe (BOM) for this dish"})
# 			continue
# 		# ready for cooking is based on physical stock, not MR pipeline
# 		is_short = any(material_map[key]["shortage_qty"] > 0 for key, _qty in info["requirements"])
# 		(short_orders if is_short else ready_orders).append(info)

# 	return {"materials": materials, "ready_orders": ready_orders, "short_orders": short_orders, "scheduled_count": len(schedule_rows)}


# def _process_item(item_code, qty, warehouse, company, material_map, order_info, top_level=False):
# 	if _is_product_bundle(item_code):
# 		for bundle_item in _get_bundle_items(item_code):
# 			_process_item(bundle_item.item_code, flt(qty) * flt(bundle_item.qty), warehouse, company, material_map, order_info, top_level=False)
# 		return

# 	bom_name = _get_default_bom(item_code)
# 	if not bom_name:
# 		if top_level:
# 			order_info["has_bom"] = False
# 		else:
# 			_add_raw_material_requirement(item_code, qty, warehouse, material_map)
# 			order_info["requirements"].append(((item_code, warehouse), qty))
# 		return

# 	exploded = get_bom_items_as_dict(
# 		bom_name, company, qty=flt(qty), fetch_exploded=1, fetch_secondary_items=0
# 	)

# 	for child_item, data in exploded.items():
# 		key = (child_item, warehouse)
# 		required_qty = flt(data.get("qty"))
# 		if key not in material_map:
# 			material_map[key] = {
# 				"item_code": child_item,
# 				"item_name": data.get("item_name") or child_item,
# 				"warehouse": warehouse,
# 				"required_qty": 0,
# 				"uom": data.get("stock_uom") or data.get("uom"),
# 			}
# 		material_map[key]["required_qty"] += required_qty
# 		order_info["requirements"].append((key, required_qty))


# def _is_product_bundle(item_code):
# 	return bool(frappe.db.exists("Product Bundle", item_code))


# def _get_bundle_items(item_code):
# 	return frappe.get_all(
# 		"Product Bundle Item",
# 		filters={"parent": item_code, "parenttype": "Product Bundle"},
# 		fields=["item_code", "qty"],
# 	)


# def _add_raw_material_requirement(item_code, qty, warehouse, material_map):
# 	item_details = frappe.db.get_value("Item", item_code, ["item_name", "stock_uom"], as_dict=True)
# 	key = (item_code, warehouse)
# 	if key not in material_map:
# 		material_map[key] = {
# 			"item_code": item_code,
# 			"item_name": item_details.item_name if item_details else item_code,
# 			"warehouse": warehouse,
# 			"required_qty": 0,
# 			"uom": item_details.stock_uom if item_details else None,
# 		}
# 	material_map[key]["required_qty"] += flt(qty)


# def _get_default_bom(item_code):
# 	bom = frappe.db.get_value(
# 		"BOM", {"item": item_code, "is_active": 1, "is_default": 1, "docstatus": 1}, "name"
# 	)
# 	if not bom:
# 		bom = frappe.db.get_value(
# 			"BOM", {"item": item_code, "is_active": 1, "docstatus": 1}, "name"
# 		)
# 	return bom


# def _resolve_project_warehouse(row, company):
# 	"""Return the project warehouse for a schedule row.
# 	Prefer the value stored on the schedule row, fall back to the warehouse
# 	linked to the Sales Order's Project, and only then use a generic
# 	default."""
# 	if row.project_warehouse:
# 		return row.project_warehouse
# 	if row.get("project"):
# 		wh = frappe.db.get_value(
# 			"Warehouse", {"custom_project": row.project, "disabled": 0}, "name"
# 		)
# 		if wh:
# 			return wh
# 	return _default_warehouse(company)


# def _default_warehouse(company):
# 	return frappe.db.get_value("Warehouse", {"company": company, "is_group": 0}, "name")


# # ---------------------------------------------------------------------
# # Material Request creation
# # ---------------------------------------------------------------------

# @frappe.whitelist()
# def create_material_requests(from_date=None, to_date=None, items=None):
# 	if items:
# 		if isinstance(items, str):
# 			items = frappe.parse_json(items)
# 		shortage_items = [m for m in items if flt(m.get("balance_shortage", m.get("shortage_qty"))) > 0]
# 		to_date = getdate(to_date) if to_date else getdate(nowdate())
# 	else:
# 		to_date = getdate(to_date) if to_date else (getdate(from_date) if from_date else getdate(nowdate()))
# 		from_date = getdate(from_date) if from_date else to_date
# 		result = _compute_mrp(from_date, to_date)
# 		shortage_items = [m for m in result["materials"] if m["balance_shortage"] > 0]

# 	if not shortage_items:
# 		return {"created": [], "message": "No shortage - nothing to request."}

# 	by_warehouse = {}
# 	for m in shortage_items:
# 		by_warehouse.setdefault(m["warehouse"], []).append(m)

# 	created = []
# 	for warehouse, items in by_warehouse.items():
# 		company = frappe.db.get_value("Warehouse", warehouse, "company")
# 		mr = frappe.new_doc("Material Request")
# 		mr.material_request_type = "Purchase"
# 		mr.company = company
# 		mr.transaction_date = to_date
# 		mr.schedule_date = to_date

# 		for item in items:
# 			mr.append("items", {
# 				"item_code": item["item_code"],
# 				"qty": item.get("balance_shortage", item.get("shortage_qty", 0)),
# 				"warehouse": item["warehouse"],
# 				"schedule_date": to_date,
# 			})

# 		mr.insert(ignore_permissions=True)
# 		created.append(mr.name)

# 	return {"created": created}


import math

import frappe
from frappe.utils import flt, cint, getdate, nowdate
from erpnext.manufacturing.doctype.bom.bom import get_bom_items_as_dict


def _ceil2(value):
	return math.ceil((flt(value) - 1e-9) * 100) / 100


@frappe.whitelist()
def get_dashboard_data(from_date=None, to_date=None):
	today = getdate(nowdate())
	from_date = getdate(from_date) if from_date else today
	to_date = getdate(to_date) if to_date else today

	if from_date > to_date:
		from_date, to_date = to_date, from_date

	result = _compute_mrp(from_date, to_date)

	return {
		"from_date": str(from_date),
		"to_date": str(to_date),
		"kpis": _build_kpis(result, from_date, to_date),
		"materials": result["materials"],
		"ready_orders": result["ready_orders"],
		"short_orders": result["short_orders"],
	}


@frappe.whitelist()
def run_mrp(from_date, to_date):
	return get_dashboard_data(from_date, to_date)


def _build_kpis(result, from_date, to_date):
	materials = result["materials"]

	rm_required = sum(flt(m["required_qty"]) for m in materials)
	rm_available = sum(
		min(flt(m["available_qty"]), flt(m["required_qty"]))
		for m in materials
	)
	rm_shortage = sum(flt(m["shortage_qty"]) for m in materials)

	mr_filters = {
		"transaction_date": ["between", [from_date, to_date]],
		"docstatus": ["!=", 2],
	}

	mr_count = cint(
		frappe.db.count("Material Request", mr_filters)
	)

	return {
		"scheduled_orders": {
			"value": result["scheduled_count"],
			"trend_label": "in this period",
		},
		"rm_required": {
			"value": round(rm_required, 1),
			"trend_label": "required for period",
		},
		"rm_available": {
			"value": round(rm_available, 1),
			"trend_label": "in project warehouse",
		},
		"rm_shortage": {
			"value": round(rm_shortage, 1),
			"trend_label": "to procure",
		},
		"ready_for_cooking": {
			"value": len(result["ready_orders"]),
			"trend_label": "orders fully covered",
		},
		"material_requests": {
			"value": mr_count,
			"trend_label": "in this period",
		},
	}


def _get_display_uom_factor(uom):
	if not uom:
		return uom, 1

	u = uom.lower()

	if u in {"gram", "grams", "g"}:
		return "KG", 0.001

	if u in {
		"millilitre",
		"milliliter",
		"ml",
		"millilitres",
		"milliliters",
	}:
		return "Litre", 0.001

	return uom, 1


# ---------------------------------------------------------------------
# Core MRP computation
# ---------------------------------------------------------------------

def _compute_mrp(from_date, to_date):

	schedule_rows = frappe.db.sql(
		"""
		SELECT
			dos.sales_order,
			dos.sales_order_item,
			dos.item_code,
			dos.qty,
			dos.project_warehouse,
			so.customer_name,
			so.project
		FROM `tabDelite Order Schedule` dos
		INNER JOIN `tabSales Order` so
			ON so.name = dos.sales_order
		WHERE dos.schedule_date BETWEEN %s AND %s
		AND dos.qty > 0
		""",
		(from_date, to_date),
		as_dict=True,
	)

	company = (
		frappe.defaults.get_user_default("company")
		or frappe.db.get_single_value(
			"Global Defaults",
			"default_company"
		)
	)

	# ---------------------------------------------------------------
	# material_key = (item_code, warehouse)
	# ---------------------------------------------------------------

	material_map = {}

	# sales_order -> order information
	order_requirements = {}

	for row in schedule_rows:

		warehouse = _resolve_project_warehouse(
			row,
			company
		)

		order_info = order_requirements.setdefault(
			row.sales_order,
			{
				"sales_order": row.sales_order,
				"customer_name": row.customer_name,
				"dish": row.item_code,
				"qty": 0,
				"requirements": [],
				"has_bom": True,
			},
		)

		order_info["qty"] += flt(row.qty)

		if not order_info.get("dish"):
			order_info["dish"] = row.item_code

		_process_item(
			row.item_code,
			flt(row.qty),
			warehouse,
			company,
			material_map,
			order_info,
			top_level=True,
		)

	# ---------------------------------------------------------------
	# Stock
	# ---------------------------------------------------------------

	company_warehouses = [
		w.name
		for w in frappe.get_all(
			"Warehouse",
			{
				"company": company,
				"is_group": 0,
			},
			"name",
		)
	]

	item_codes = list({
		key[0]
		for key in material_map.keys()
	})

	all_bins = []

	if item_codes and company_warehouses:
		all_bins = frappe.get_all(
			"Bin",
			filters={
				"item_code": ["in", item_codes],
				"warehouse": ["in", company_warehouses],
			},
			fields=[
				"item_code",
				"warehouse",
				"actual_qty",
				"reserved_qty",
			],
		)

	bins_by_item = {}

	for b in all_bins:
		bins_by_item.setdefault(
			b.item_code,
			[]
		).append(b)

	# ---------------------------------------------------------------
	# Existing Material Requests
	# ---------------------------------------------------------------

	warehouses = list({
		key[1]
		for key in material_map.keys()
	})

	mr_qty_map = {}

	if item_codes and warehouses:

		item_ph = ", ".join(
			["%s"] * len(item_codes)
		)

		wh_ph = ", ".join(
			["%s"] * len(warehouses)
		)

		mr_qty_rows = frappe.db.sql(
			f"""
			SELECT
				mri.item_code,
				mri.warehouse,

				SUM(
					CASE
						WHEN mr.docstatus = 0
						THEN mri.qty
						ELSE 0
					END
				) AS draft_qty,

				SUM(
					CASE
						WHEN mr.docstatus = 1
						THEN mri.qty
						ELSE 0
					END
				) AS open_qty

			FROM `tabMaterial Request Item` mri

			INNER JOIN `tabMaterial Request` mr
				ON mr.name = mri.parent

			WHERE mri.item_code IN ({item_ph})
			AND mri.warehouse IN ({wh_ph})
			AND mr.docstatus != 2
			AND mr.status NOT IN (
				'Cancelled',
				'Received',
				'Stopped'
			)

			GROUP BY
				mri.item_code,
				mri.warehouse
			""",
			tuple(item_codes) + tuple(warehouses),
			as_dict=True,
		)

		mr_qty_map = {
			(
				r["item_code"],
				r["warehouse"]
			): {
				"draft_qty": flt(r["draft_qty"]),
				"open_qty": flt(r["open_qty"]),
			}
			for r in mr_qty_rows
		}

	# ---------------------------------------------------------------
	# Calculate shortage
	# ---------------------------------------------------------------

	for key, m in material_map.items():

		item_code, warehouse = key

		bins = bins_by_item.get(
			item_code,
			[]
		)

		project_bin = next(
			(
				b
				for b in bins
				if b.warehouse == warehouse
			),
			None,
		)

		available = (
			flt(project_bin.actual_qty)
			if project_bin
			else 0
		)

		reserved = (
			flt(project_bin.reserved_qty)
			if project_bin
			else 0
		)

		free_qty = max(
			available - reserved,
			0
		)

		total_actual = sum(
			flt(b.actual_qty)
			for b in bins
		)

		total_reserved = sum(
			flt(b.reserved_qty)
			for b in bins
		)

		mr_info = mr_qty_map.get(
			(item_code, warehouse),
			{
				"draft_qty": 0,
				"open_qty": 0,
			},
		)

		mr_draft_qty = mr_info["draft_qty"]
		mr_open_qty = mr_info["open_qty"]
		mr_qty = mr_draft_qty + mr_open_qty

		shortage_qty = max(
			_ceil2(
				m["required_qty"] - free_qty
			),
			0,
		)

		balance_shortage = max(
			_ceil2(
				shortage_qty - mr_qty
			),
			0,
		)

		m["available_qty"] = available
		m["reserved_qty"] = reserved
		m["mr_qty"] = mr_qty
		m["mr_draft_qty"] = mr_draft_qty
		m["mr_open_qty"] = mr_open_qty
		m["shortage_qty"] = shortage_qty
		m["balance_shortage"] = balance_shortage

		m["total_stock"] = total_actual
		m["total_reserved"] = total_reserved

		m["stock_by_warehouse"] = sorted(
			[
				{
					"warehouse": b.warehouse,
					"actual_qty": flt(b.actual_qty),
					"reserved_qty": flt(b.reserved_qty),
					"free_qty": max(
						flt(b.actual_qty)
						- flt(b.reserved_qty),
						0,
					),
				}
				for b in bins
			],
			key=lambda x: (
				-x["actual_qty"],
				x["warehouse"],
			),
		)

		# -----------------------------------------------------------
		# Status
		# -----------------------------------------------------------

		if shortage_qty <= 0:
			m["status"] = "green"

		elif mr_draft_qty > 0:
			m["status"] = "blue"

		elif mr_open_qty > 0:
			m["status"] = "purple"

		elif free_qty > 0:
			m["status"] = "orange"

		else:
			m["status"] = "red"

		# -----------------------------------------------------------
		# Display UOM
		# -----------------------------------------------------------

		display_uom, factor = _get_display_uom_factor(
			m["uom"]
		)

		m["display_uom"] = display_uom

		for qty_key in [
			"required_qty",
			"available_qty",
			"mr_qty",
			"total_stock",
			"shortage_qty",
			"balance_shortage",
		]:
			m[f"display_{qty_key}"] = (
				flt(m[qty_key]) * factor
			)

	materials = sorted(
		material_map.values(),
		key=lambda m: (
			-m["balance_shortage"],
			m["item_name"],
		),
	)

	# ---------------------------------------------------------------
	# Ready / Short Orders
	# ---------------------------------------------------------------

	ready_orders = []
	short_orders = []

	for so_name, info in order_requirements.items():

		if not info["has_bom"]:
			short_orders.append(
				{
					**info,
					"reason":
						"No active recipe (BOM) for this dish",
				}
			)
			continue

		is_short = any(
			material_map[key]["shortage_qty"] > 0
			for key, _qty in info["requirements"]
		)

		if is_short:
			short_orders.append(info)
		else:
			ready_orders.append(info)

	return {
		"materials": materials,
		"ready_orders": ready_orders,
		"short_orders": short_orders,
		"scheduled_count": len(schedule_rows),
	}


# ---------------------------------------------------------------------
# Process item
# ---------------------------------------------------------------------

def _process_item(
	item_code,
	qty,
	warehouse,
	company,
	material_map,
	order_info,
	top_level=False,
):

	if _is_product_bundle(item_code):

		for bundle_item in _get_bundle_items(item_code):

			_process_item(
				bundle_item.item_code,
				flt(qty) * flt(bundle_item.qty),
				warehouse,
				company,
				material_map,
				order_info,
				top_level=False,
			)

		return

	bom_name = _get_default_bom(item_code)

	if not bom_name:

		if top_level:
			order_info["has_bom"] = False

		else:

			_add_raw_material_requirement(
				item_code,
				qty,
				warehouse,
				material_map,
				order_info.get("sales_order"),
			)

			order_info["requirements"].append(
				(
					(item_code, warehouse),
					qty,
				)
			)

		return

	exploded = get_bom_items_as_dict(
		bom_name,
		company,
		qty=flt(qty),
		fetch_exploded=1,
		fetch_secondary_items=0,
	)

	for child_item, data in exploded.items():

		key = (
			child_item,
			warehouse,
		)

		required_qty = flt(
			data.get("qty")
		)

		if key not in material_map:

			material_map[key] = {
				"item_code": child_item,
				"item_name":
					data.get("item_name")
					or child_item,
				"warehouse": warehouse,
				"required_qty": 0,
				"uom":
					data.get("stock_uom")
					or data.get("uom"),

				# SO mapping
				"sales_orders": [],
				"sales_order_qty": {},
			}

		material_map[key]["required_qty"] += required_qty

		# -----------------------------------------------------------
		# Sales Order mapping
		# -----------------------------------------------------------

		sales_order = order_info.get(
			"sales_order"
		)

		if sales_order:

			if sales_order not in material_map[key]["sales_orders"]:
				material_map[key]["sales_orders"].append(
					sales_order
				)

			# Keep requirement quantity against each SO
			material_map[key]["sales_order_qty"][
				sales_order
			] = (
				material_map[key]["sales_order_qty"].get(
					sales_order,
					0,
				)
				+ required_qty
			)

		order_info["requirements"].append(
			(
				key,
				required_qty,
			)
		)


def _is_product_bundle(item_code):
	return bool(
		frappe.db.exists(
			"Product Bundle",
			item_code,
		)
	)


def _get_bundle_items(item_code):
	return frappe.get_all(
		"Product Bundle Item",
		filters={
			"parent": item_code,
			"parenttype": "Product Bundle",
		},
		fields=[
			"item_code",
			"qty",
		],
	)


# ---------------------------------------------------------------------
# Raw material
# ---------------------------------------------------------------------

def _add_raw_material_requirement(
	item_code,
	qty,
	warehouse,
	material_map,
	sales_order=None,
):

	item_details = frappe.db.get_value(
		"Item",
		item_code,
		[
			"item_name",
			"stock_uom",
		],
		as_dict=True,
	)

	key = (
		item_code,
		warehouse,
	)

	if key not in material_map:

		material_map[key] = {
			"item_code": item_code,
			"item_name":
				item_details.item_name
				if item_details
				else item_code,
			"warehouse": warehouse,
			"required_qty": 0,
			"uom":
				item_details.stock_uom
				if item_details
				else None,

			"sales_orders": [],
			"sales_order_qty": {},
		}

	material_map[key]["required_qty"] += flt(qty)

	if sales_order:

		if sales_order not in material_map[key]["sales_orders"]:
			material_map[key]["sales_orders"].append(
				sales_order
			)

		material_map[key]["sales_order_qty"][
			sales_order
		] = (
			material_map[key]["sales_order_qty"].get(
				sales_order,
				0,
			)
			+ flt(qty)
		)


# ---------------------------------------------------------------------
# BOM
# ---------------------------------------------------------------------

def _get_default_bom(item_code):

	bom = frappe.db.get_value(
		"BOM",
		{
			"item": item_code,
			"is_active": 1,
			"is_default": 1,
			"docstatus": 1,
		},
		"name",
	)

	if not bom:

		bom = frappe.db.get_value(
			"BOM",
			{
				"item": item_code,
				"is_active": 1,
				"docstatus": 1,
			},
			"name",
		)

	return bom


# ---------------------------------------------------------------------
# Warehouse
# ---------------------------------------------------------------------

def _resolve_project_warehouse(row, company):

	if row.project_warehouse:
		return row.project_warehouse

	if row.get("project"):

		wh = frappe.db.get_value(
			"Warehouse",
			{
				"custom_project": row.project,
				"disabled": 0,
			},
			"name",
		)

		if wh:
			return wh

	return _default_warehouse(company)


def _default_warehouse(company):

	return frappe.db.get_value(
		"Warehouse",
		{
			"company": company,
			"is_group": 0,
		},
		"name",
	)


# ---------------------------------------------------------------------
# Create Material Request
# ---------------------------------------------------------------------

@frappe.whitelist()
def create_material_requests(
	from_date=None,
	to_date=None,
	items=None,
):

	if items:

		if isinstance(items, str):
			items = frappe.parse_json(items)

		shortage_items = [
			m
			for m in items
			if flt(
				m.get(
					"balance_shortage",
					m.get("shortage_qty"),
				)
			) > 0
		]

		to_date = (
			getdate(to_date)
			if to_date
			else getdate(nowdate())
		)

	else:

		to_date = (
			getdate(to_date)
			if to_date
			else (
				getdate(from_date)
				if from_date
				else getdate(nowdate())
			)
		)

		from_date = (
			getdate(from_date)
			if from_date
			else to_date
		)

		result = _compute_mrp(
			from_date,
			to_date,
		)

		shortage_items = [
			m
			for m in result["materials"]
			if m["balance_shortage"] > 0
		]

	if not shortage_items:

		return {
			"created": [],
			"message":
				"No shortage - nothing to request.",
		}

	by_warehouse = {}

	for m in shortage_items:

		by_warehouse.setdefault(
			m["warehouse"],
			[]
		).append(m)

	created = []

	for warehouse, items in by_warehouse.items():

		company = frappe.db.get_value(
			"Warehouse",
			warehouse,
			"company",
		)

		mr = frappe.new_doc(
			"Material Request"
		)

		mr.material_request_type = "Purchase"
		mr.company = company
		mr.transaction_date = to_date
		mr.schedule_date = to_date

		for item in items:

			mr.append(
				"items",
				{
					"item_code":
						item["item_code"],
					"qty":
						item.get(
							"balance_shortage",
							item.get(
								"shortage_qty",
								0,
							),
						),
					"warehouse":
						item["warehouse"],
					"schedule_date":
						to_date,
				},
			)

		mr.insert(
			ignore_permissions=True
		)

		created.append(
			mr.name
		)

	return {
		"created": created
	}