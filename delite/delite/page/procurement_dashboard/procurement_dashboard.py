import frappe
from frappe.utils import flt, cint


@frappe.whitelist()
def get_dashboard_data():
	return {
		"kpis": get_kpis(),
		"pipeline": get_pipeline(),
	}


def get_kpis():
	mr_pending = cint(
		frappe.db.sql(
			"""SELECT COUNT(*) FROM `tabMaterial Request`
			WHERE docstatus = 1 AND status NOT IN ('Cancelled', 'Stopped')
			AND per_ordered < 100"""
		)[0][0]
	)

	rfq_pending = cint(
		frappe.db.count("Request for Quotation", {"docstatus": 1, "status": ["!=", "Cancelled"]})
	)

	quotation_pending = cint(
		frappe.db.sql(
			"""SELECT COUNT(*) FROM `tabSupplier Quotation` sq
			WHERE sq.docstatus = 1
			AND NOT EXISTS (
				SELECT 1 FROM `tabPurchase Order Item` poi WHERE poi.supplier_quotation = sq.name
			)"""
		)[0][0]
	)

	po_pending = cint(
		frappe.db.sql(
			"""SELECT COUNT(*) FROM `tabPurchase Order`
			WHERE docstatus = 1 AND status NOT IN ('Completed', 'Closed', 'Cancelled')
			AND per_received < 100"""
		)[0][0]
	)

	pr_pending = cint(
		frappe.db.sql(
			"""SELECT COUNT(*) FROM `tabPurchase Receipt`
			WHERE docstatus = 1 AND per_billed < 100"""
		)[0][0]
	)

	pi_pending = cint(
		frappe.db.count(
			"Purchase Invoice", {"docstatus": 1, "outstanding_amount": [">", 0]}
		)
	)

	return {
		"mr_pending": {"value": mr_pending, "trend_label": "not fully ordered"},
		"rfq_pending": {"value": rfq_pending, "trend_label": "awaiting quotes"},
		"quotation_pending": {"value": quotation_pending, "trend_label": "not yet ordered"},
		"po_pending": {"value": po_pending, "trend_label": "to receive"},
		"pr_pending": {"value": pr_pending, "trend_label": "to bill"},
		"pi_pending": {"value": pi_pending, "trend_label": "outstanding"},
	}


def get_pipeline():
	return [
		{"stage": "Material Request", "count": cint(frappe.db.count("Material Request", {"docstatus": 1})), "doctype": "Material Request", "icon": "fa-file-text-o"},
		{"stage": "RFQ", "count": cint(frappe.db.count("Request for Quotation", {"docstatus": 1})), "doctype": "Request for Quotation", "icon": "fa-envelope-o"},
		{"stage": "Supplier Quotation", "count": cint(frappe.db.count("Supplier Quotation", {"docstatus": 1})), "doctype": "Supplier Quotation", "icon": "fa-file-text"},
		{"stage": "Purchase Order", "count": cint(frappe.db.count("Purchase Order", {"docstatus": 1})), "doctype": "Purchase Order", "icon": "fa-shopping-cart"},
		{"stage": "PR / PI", "count": cint(frappe.db.count("Purchase Receipt", {"docstatus": 1})), "doctype": "Purchase Receipt", "icon": "fa-truck"},
	]


# ---------------------------------------------------------------------
# Material Requirement (shortage) view
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_material_requirement(search=None, limit=50, start=0):
	filters_sql = "mr.docstatus = 1 AND mr.status NOT IN ('Cancelled', 'Stopped') AND mri.ordered_qty < mri.qty"
	params = []
	if search:
		filters_sql += " AND mri.item_code LIKE %s"
		params.append(f"%{search}%")

	rows = frappe.db.sql(
		f"""SELECT mri.name as row_name, mri.parent as material_request, mri.item_code, mri.item_name,
			mri.qty, mri.warehouse, mri.schedule_date, mr.transaction_date
		FROM `tabMaterial Request Item` mri
		INNER JOIN `tabMaterial Request` mr ON mr.name = mri.parent
		WHERE {filters_sql}
		ORDER BY mri.schedule_date ASC
		LIMIT %s OFFSET %s""",
		tuple(params) + (cint(limit), cint(start)),
		as_dict=True,
	)

	if not rows:
		return {"rows": []}

	warehouses = list({r.warehouse for r in rows if r.warehouse})
	available_map, project_map = {}, {}
	if warehouses:
		placeholders = ", ".join(["%s"] * len(warehouses))
		wh_projects = frappe.db.sql(
			f"""SELECT name, custom_project FROM `tabWarehouse` WHERE name IN ({placeholders})""",
			tuple(warehouses),
			as_dict=True,
		)
		project_map = {w.name: w.custom_project for w in wh_projects}

	for r in rows:
		bin_qty = frappe.db.get_value(
			"Bin", {"item_code": r.item_code, "warehouse": r.warehouse}, "actual_qty"
		) or 0
		r["available_qty"] = flt(bin_qty)
		r["shortage_qty"] = max(flt(r.qty) - flt(bin_qty), 0)
		r["project_warehouse"] = r.warehouse if project_map.get(r.warehouse) else None

	rows = [r for r in rows if r["shortage_qty"] > 0]
	return {"rows": rows}
