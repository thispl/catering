import frappe
import json
from frappe.utils import flt, cint
from erpnext.stock.doctype.material_request.material_request import make_request_for_quotation, make_purchase_order
from erpnext.buying.doctype.purchase_order.purchase_order import make_purchase_receipt
from erpnext.stock.doctype.purchase_receipt.purchase_receipt import make_purchase_invoice as make_pi_from_pr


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
# Date helpers
# ---------------------------------------------------------------------

def _date_filter(column, from_date=None, to_date=None):
	conditions = []
	if from_date:
		conditions.append(f"{column} >= {frappe.db.escape(from_date)}")
	if to_date:
		conditions.append(f"{column} <= {frappe.db.escape(to_date)}")
	return " AND ".join(conditions)


# ---------------------------------------------------------------------
# Tab lists
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_material_requests(search=None, from_date=None, to_date=None, pending_for=None, limit=50, start=0):
	"""Purchase Material Requests that are not fully ordered."""
	filters = [
		"mr.material_request_type = 'Purchase'",
		"mr.status NOT IN ('Cancelled', 'Stopped')",
	]
	if pending_for in ("rfq", "po"):
		filters.append("mr.docstatus = 1")
	else:
		filters.append("mr.docstatus != 2")
	date_filter = _date_filter("mr.transaction_date", from_date, to_date)
	if date_filter:
		filters.append(date_filter)

	filters_sql = " AND ".join(filters)
	params = []
	if search:
		filters_sql += " AND (mr.name LIKE %s OR mri.item_code LIKE %s OR mri.item_name LIKE %s)"
		params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

	rows = frappe.db.sql(
		f"""SELECT mr.name, mr.transaction_date, mr.schedule_date, mr.status, mr.docstatus,
			COUNT(mri.name) as items, SUM(mri.qty) as total_qty
		FROM `tabMaterial Request` mr
		LEFT JOIN `tabMaterial Request Item` mri ON mri.parent = mr.name
		WHERE {filters_sql}
		GROUP BY mr.name
		HAVING SUM(CASE WHEN mri.ordered_qty < mri.qty THEN 1 ELSE 0 END) > 0
		ORDER BY mr.transaction_date DESC
		LIMIT %s OFFSET %s""",
		tuple(params) + (cint(limit), cint(start)),
		as_dict=True,
	)
	return {"rows": rows, "total": len(rows)}


@frappe.whitelist()
def get_purchase_orders(search=None, from_date=None, to_date=None, pending_for=None, limit=50, start=0):
	"""Purchase Orders pending a next document."""
	filters = [
		"po.docstatus != 2",
		"po.status NOT IN ('Cancelled', 'Closed')",
	]
	date_filter = _date_filter("po.transaction_date", from_date, to_date)
	if date_filter:
		filters.append(date_filter)

	if pending_for == "pi":
		filters.append("po.per_billed < 100")
	else:
		filters.append("po.per_received < 100")

	filters_sql = " AND ".join(filters)
	params = []
	if search:
		filters_sql += " AND (po.name LIKE %s OR poi.item_code LIKE %s OR po.supplier LIKE %s)"
		params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

	rows = frappe.db.sql(
		f"""SELECT po.name, po.transaction_date, po.supplier, po.status, po.docstatus,
			po.per_received, po.per_billed, COUNT(poi.name) as items
		FROM `tabPurchase Order` po
		LEFT JOIN `tabPurchase Order Item` poi ON poi.parent = po.name
		WHERE {filters_sql}
		GROUP BY po.name
		HAVING COUNT(poi.name) > 0
		ORDER BY po.transaction_date DESC
		LIMIT %s OFFSET %s""",
		tuple(params) + (cint(limit), cint(start)),
		as_dict=True,
	)
	return {"rows": rows, "total": len(rows)}


@frappe.whitelist()
def get_purchase_receipts(search=None, from_date=None, to_date=None, pending_for=None, limit=50, start=0):
	"""Purchase Receipts pending a next document."""
	filters = [
		"pr.docstatus = 1",
		"pr.status NOT IN ('Cancelled', 'Closed')",
	]
	date_filter = _date_filter("pr.posting_date", from_date, to_date)
	if date_filter:
		filters.append(date_filter)

	filters.append("pr.per_billed < 100")

	filters_sql = " AND ".join(filters)
	params = []
	if search:
		filters_sql += " AND (pr.name LIKE %s OR pri.item_code LIKE %s OR pr.supplier LIKE %s)"
		params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

	rows = frappe.db.sql(
		f"""SELECT pr.name, pr.posting_date, pr.supplier, pr.status, pr.per_billed,
			COUNT(pri.name) as items
		FROM `tabPurchase Receipt` pr
		LEFT JOIN `tabPurchase Receipt Item` pri ON pri.parent = pr.name
		WHERE {filters_sql}
		GROUP BY pr.name
		HAVING COUNT(pri.name) > 0
		ORDER BY pr.posting_date DESC
		LIMIT %s OFFSET %s""",
		tuple(params) + (cint(limit), cint(start)),
		as_dict=True,
	)
	return {"rows": rows, "total": len(rows)}


@frappe.whitelist()
def get_purchase_invoices(search=None, from_date=None, to_date=None, limit=50, start=0):
	"""Purchase Invoices with outstanding amount."""
	filters = [
		"pi.docstatus = 1",
		"pi.status != 'Cancelled'",
		"pi.outstanding_amount > 0",
	]
	date_filter = _date_filter("pi.posting_date", from_date, to_date)
	if date_filter:
		filters.append(date_filter)

	filters_sql = " AND ".join(filters)
	params = []
	if search:
		filters_sql += " AND (pi.name LIKE %s OR pii.item_code LIKE %s OR pi.supplier LIKE %s)"
		params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])

	rows = frappe.db.sql(
		f"""SELECT pi.name, pi.posting_date, pi.supplier, pi.status, pi.outstanding_amount,
			pi.grand_total, COUNT(pii.name) as items
		FROM `tabPurchase Invoice` pi
		LEFT JOIN `tabPurchase Invoice Item` pii ON pii.parent = pi.name
		WHERE {filters_sql}
		GROUP BY pi.name
		HAVING COUNT(pii.name) > 0
		ORDER BY pi.posting_date DESC
		LIMIT %s OFFSET %s""",
		tuple(params) + (cint(limit), cint(start)),
		as_dict=True,
	)
	return {"rows": rows, "total": len(rows)}


# ---------------------------------------------------------------------
# Create next procurement document from source
# ---------------------------------------------------------------------

@frappe.whitelist()
def create_rfq_from_mr(mr_name):
	mr = frappe.get_doc("Material Request", mr_name)
	if mr.docstatus == 0:
		mr.flags.ignore_permissions = True
		mr.submit()
	rfq = make_request_for_quotation(mr_name)
	return rfq.as_dict()


@frappe.whitelist()
def create_po_from_mr(mr_name, supplier=None):
	mr = frappe.get_doc("Material Request", mr_name)
	if mr.docstatus == 0:
		mr.flags.ignore_permissions = True
		mr.submit()
	args = {"supplier": supplier} if supplier else {}
	po = make_purchase_order(mr_name, args=args)
	return po.as_dict()


@frappe.whitelist()
def create_pr_from_po(po_name):
	po = frappe.get_doc("Purchase Order", po_name)
	if po.docstatus != 1:
		frappe.throw("Purchase Order must be submitted before creating Purchase Receipt.")
	pr = make_purchase_receipt(po_name)
	return pr.as_dict()


@frappe.whitelist()
def create_pi_from_pr(pr_name):
	pr = frappe.get_doc("Purchase Receipt", pr_name)
	if pr.docstatus != 1:
		frappe.throw("Purchase Receipt must be submitted before creating Purchase Invoice.")
	pi = make_pi_from_pr(pr_name)
	return pi.as_dict()


# ---------------------------------------------------------------------
# Legacy material requirement (shortage) view - kept for compatibility
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_material_requirement(search=None, limit=50, start=0):
	filters_sql = "mr.docstatus = 1 AND mr.material_request_type = 'Purchase' AND mr.status NOT IN ('Cancelled', 'Stopped') AND mri.ordered_qty < mri.qty"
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
	project_map = {}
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
