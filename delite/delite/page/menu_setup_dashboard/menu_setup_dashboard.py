import frappe
from frappe.utils import flt, cint


@frappe.whitelist()
def get_dashboard_data():
	return {"kpis": get_kpis()}


def get_kpis():
	total_items = cint(frappe.db.count("Item", {"disabled": 0}))
	raw_materials = cint(
		frappe.db.count("Item", {"disabled": 0, "item_group": "Raw Material"})
	)
	total_boms = cint(frappe.db.count("BOM", {"docstatus": 1, "is_active": 1}))
	total_menus = cint(frappe.db.count("Product Bundle"))

	# Missing Recipe: non-raw-material items that don't have an active BOM
	missing_bom = frappe.db.sql(
		"""SELECT COUNT(*) FROM `tabItem` i
		WHERE i.disabled = 0
		AND i.item_group = 'Dish'
		AND NOT EXISTS (
			SELECT 1 FROM `tabBOM` b WHERE b.item = i.item_code AND b.is_active = 1 AND b.docstatus = 1
		)
		AND EXISTS (
			SELECT 1 FROM `tabItem Group` ig WHERE ig.name = i.item_group
		)"""
	)[0][0]

	return {
		"total_items": {"value": total_items, "trend": 0, "trend_label": "active"},
		"raw_materials": {"value": raw_materials, "trend": 0, "trend_label": "Raw Material group"},
		"total_boms": {"value": total_boms, "trend": 0, "trend_label": "active"},
		"total_menus": {"value": total_menus, "trend": 0, "trend_label": "bundles"},
		"missing_bom": {"value": int(missing_bom), "trend": 0, "trend_label": "items without a recipe"},
	}


@frappe.whitelist()
def get_items(search=None, item_group=None, limit=50, start=0):
	filters = {"disabled": 0, "item_group": ["!=", "Menu"]}
	if item_group and item_group != "All":
		filters["item_group"] = item_group
	if search:
		filters["item_name"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"Item",
		fields=["name", "item_name", "item_group", "stock_uom", "is_stock_item", "standard_rate"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	if rows:
		item_codes = [r.name for r in rows]
		placeholders = ", ".join(["%s"] * len(item_codes))
		bom_items = {
			r.item for r in frappe.db.sql(
				f"""SELECT DISTINCT item FROM `tabBOM`
				WHERE item IN ({placeholders}) AND is_active = 1 AND docstatus = 1""",
				tuple(item_codes),
				as_dict=True,
			)
		}
		for r in rows:
			r["has_bom"] = r.name in bom_items

	total = frappe.db.count("Item", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_boms(search=None, limit=50, start=0):
	filters = {"docstatus": ["!=", 2]}
	if search:
		filters["item_name"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"BOM",
		fields=["name", "item", "item_name", "quantity", "uom", "is_active", "is_default", "total_cost", "docstatus"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)
	total = frappe.db.count("BOM", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_bom_detail(bom):
	doc = frappe.get_doc("BOM", bom)
	items = [
		{
			"item_code": i.item_code,
			"item_name": i.item_name,
			"qty": i.qty,
			"uom": i.uom,
			"rate": i.rate,
			"amount": i.amount,
		}
		for i in doc.items
	]
	return {
		"name": doc.name,
		"item": doc.item,
		"item_name": doc.item_name,
		"quantity": doc.quantity,
		"uom": doc.uom,
		"is_active": doc.is_active,
		"is_default": doc.is_default,
		"total_cost": doc.total_cost,
		"items": items,
	}


@frappe.whitelist()
def get_bundles(search=None, limit=50, start=0):
	filters = {}
	if search:
		filters["new_item_code"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"Product Bundle",
		fields=["name", "new_item_code", "description"],
		filters=filters,
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	for b in rows:
		item = frappe.db.get_value("Item", b.new_item_code, ["item_name", "standard_rate"], as_dict=True)
		b["item_name"] = item.item_name if item else b.new_item_code
		b["rate"] = item.standard_rate if item else 0
		b["item_count"] = frappe.db.count("Product Bundle Item", {"parent": b.name})

	total = frappe.db.count("Product Bundle", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_bundle_detail(bundle):
	doc = frappe.get_doc("Product Bundle", bundle)
	items = [
		{"item_code": i.item_code, "qty": i.qty, "description": i.description}
		for i in doc.items
	]
	item = frappe.db.get_value("Item", doc.new_item_code, ["item_name", "standard_rate"], as_dict=True)
	return {
		"name": doc.name,
		"new_item_code": doc.new_item_code,
		"item_name": item.item_name if item else doc.new_item_code,
		"rate": item.standard_rate if item else 0,
		"description": doc.description,
		"items": items,
	}
