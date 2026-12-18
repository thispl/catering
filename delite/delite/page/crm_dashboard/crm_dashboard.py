import frappe
from frappe.utils import today, flt, cint, add_days, get_first_day, get_last_day, add_months, getdate


@frappe.whitelist()
def get_dashboard_data(from_date=None, to_date=None):
	"""KPI summary for the CRM landing screen."""
	return {
		"kpis": get_kpis(from_date, to_date),
	}

def _date_filter(filters, from_date, to_date, field="modified"):
	if from_date:
		filters[field] = [">=", getdate(from_date)]
	if to_date:
		if field in filters:
			filters[field] = ["between", [getdate(from_date), getdate(to_date)]]
		else:
			filters[field] = ["<=", getdate(to_date)]


@frappe.whitelist()
def get_leads(search=None, status=None, limit=50, start=0, from_date=None, to_date=None):
	filters = {}
	if status and status != "All":
		filters["status"] = status
	if search:
		filters["lead_name"] = ["like", f"%{search}%"]
	_date_filter(filters, from_date, to_date, "modified")

	rows = frappe.get_all(
		"Lead",
		fields=["name", "lead_name", "company_name", "email_id", "mobile_no", "status", "utm_source", "modified"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)
	total = frappe.db.count("Lead", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_opportunities(search=None, status=None, limit=50, start=0, from_date=None, to_date=None):
	filters = {}
	if status and status != "All":
		filters["status"] = status
	if search:
		filters["party_name"] = ["like", f"%{search}%"]
	_date_filter(filters, from_date, to_date, "transaction_date")

	rows = frappe.get_all(
		"Opportunity",
		fields=[
			"name", "party_name", "customer_name", "opportunity_from", "status",
			"opportunity_amount", "transaction_date", "modified",
		],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)
	total = frappe.db.count("Opportunity", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_customers(search=None, customer_group=None, limit=50, start=0, from_date=None, to_date=None):
	filters = {"disabled": 0}
	if customer_group and customer_group != "All":
		filters["customer_group"] = customer_group
	if search:
		filters["customer_name"] = ["like", f"%{search}%"]
	_date_filter(filters, from_date, to_date, "modified")

	rows = frappe.get_all(
		"Customer",
		fields=["name", "customer_name", "customer_group", "customer_type", "mobile_no", "email_id", "disabled"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	for row in rows:
		if not row.mobile_no or not row.email_id:
			contact = frappe.db.sql(
				"""SELECT c.mobile_no, c.email_id FROM `tabContact` c
				INNER JOIN `tabDynamic Link` dl ON dl.parent = c.name
				WHERE dl.link_doctype = 'Customer' AND dl.link_name = %s
				ORDER BY c.is_primary_contact DESC LIMIT 1""",
				(row.name,),
				as_dict=True,
			)
			if contact:
				row.mobile_no = row.mobile_no or contact[0].mobile_no
				row.email_id = row.email_id or contact[0].email_id

	total = frappe.db.count("Customer", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_customer_detail(customer):
	"""Everything needed for the Customer Detail slide-over."""
	customer_doc = frappe.db.get_value(
		"Customer",
		customer,
		["name", "customer_name", "customer_group", "customer_type", "territory", "mobile_no", "email_id"],
		as_dict=True,
	)
	if not customer_doc:
		frappe.throw(frappe._("Customer not found"))

	contact = frappe.db.sql(
		"""SELECT c.name, c.first_name, c.last_name, c.mobile_no, c.email_id, c.phone
		FROM `tabContact` c
		INNER JOIN `tabDynamic Link` dl ON dl.parent = c.name
		WHERE dl.link_doctype = 'Customer' AND dl.link_name = %s
		ORDER BY c.is_primary_contact DESC LIMIT 1""",
		(customer,),
		as_dict=True,
	)

	orders = frappe.get_all(
		"Sales Order",
		fields=["name", "transaction_date", "delivery_date", "grand_total", "status", "per_delivered", "per_billed"],
		filters={"customer": customer, "docstatus": ["!=", 2]},
		order_by="transaction_date desc",
		limit_page_length=10,
	)

	deliveries = frappe.get_all(
		"Delivery Note",
		fields=["name", "posting_date", "status", "grand_total"],
		filters={"customer": customer, "docstatus": ["!=", 2]},
		order_by="posting_date desc",
		limit_page_length=10,
	)

	invoices = frappe.get_all(
		"Sales Invoice",
		fields=["name", "posting_date", "status", "grand_total", "outstanding_amount"],
		filters={"customer": customer, "docstatus": ["!=", 2]},
		order_by="posting_date desc",
		limit_page_length=10,
	)

	payments = frappe.get_all(
		"Payment Entry",
		fields=["name", "posting_date", "paid_amount", "mode_of_payment"],
		filters={"party_type": "Customer", "party": customer, "docstatus": 1, "payment_type": "Receive"},
		order_by="posting_date desc",
		limit_page_length=10,
	)

	summary = {
		"total_orders": len(orders),
		"total_order_value": sum(flt(o.grand_total) for o in orders),
		"outstanding": sum(flt(i.outstanding_amount) for i in invoices),
	}

	return {
		"customer": customer_doc,
		"contact": contact[0] if contact else None,
		"orders": orders,
		"deliveries": deliveries,
		"invoices": invoices,
		"payments": payments,
		"summary": summary,
	}


def get_kpis(from_date=None, to_date=None):
	month_start = get_first_day(today())
	last_month_start = get_first_day(add_months(today(), -1))
	last_month_end = get_last_day(add_months(today(), -1))

	# Build date filter for Lead (creation field)
	lead_df = {}
	if from_date and to_date:
		lead_df = {"creation": ["between", [getdate(from_date), getdate(to_date)]]}
	elif from_date:
		lead_df = {"creation": [">=", getdate(from_date)]}
	elif to_date:
		lead_df = {"creation": ["<=", getdate(to_date)]}

	# Build date filter for Opportunity (transaction_date field)
	opp_df = {}
	if from_date and to_date:
		opp_df = {"transaction_date": ["between", [getdate(from_date), getdate(to_date)]]}
	elif from_date:
		opp_df = {"transaction_date": [">=", getdate(from_date)]}
	elif to_date:
		opp_df = {"transaction_date": ["<=", getdate(to_date)]}

	# Build date filter for Customer (creation field)
	cust_df = {}
	if from_date and to_date:
		cust_df = {"creation": ["between", [getdate(from_date), getdate(to_date)]]}
	elif from_date:
		cust_df = {"creation": [">=", getdate(from_date)]}
	elif to_date:
		cust_df = {"creation": ["<=", getdate(to_date)]}

	# Build date filter for Quotation (transaction_date field)
	quot_df = {}
	if from_date and to_date:
		quot_df = {"transaction_date": ["between", [getdate(from_date), getdate(to_date)]]}
	elif from_date:
		quot_df = {"transaction_date": [">=", getdate(from_date)]}
	elif to_date:
		quot_df = {"transaction_date": ["<=", getdate(to_date)]}

	# Total Leads - apply date filter if provided
	total_leads = cint(frappe.db.count("Lead", lead_df)) if lead_df else cint(frappe.db.count("Lead"))

	# New Leads - use date filter or default to this month
	new_leads_this_month = cint(
		frappe.db.count("Lead", lead_df) if lead_df else frappe.db.count("Lead", {"creation": [">=", month_start]})
	)
	new_leads_last_month = cint(
		frappe.db.count("Lead", {"creation": ["between", [last_month_start, last_month_end]]})
	)

	# Opportunities - apply date filter
	total_opportunities = cint(
		frappe.db.count("Opportunity", {"status": ["not in", ["Lost", "Closed"]], **opp_df})
	)

	# Customers - apply date filter
	total_customers = cint(frappe.db.count("Customer", {"disabled": 0, **cust_df}))
	new_customers_this_month = cint(
		frappe.db.count("Customer", {"disabled": 0, "creation": [">=", month_start]})
	)

	# Quotations - apply date filter
	total_quotations = cint(frappe.db.count("Quotation", {"docstatus": ["!=", 2], **quot_df}))

	# Conversion Rate - apply date filter
	converted_this_month = cint(
		frappe.db.count("Lead", {"status": "Converted", **lead_df}) if lead_df
		else frappe.db.count("Lead", {"status": "Converted", "creation": [">=", month_start]})
	)
	conversion_rate = round((converted_this_month / new_leads_this_month) * 100, 1) if new_leads_this_month else 0.0

	lead_trend = _pct_change(new_leads_this_month, new_leads_last_month)

	return {
		"total_leads": {"value": total_leads, "trend": lead_trend, "trend_label": "vs last month"},
		"new_leads": {"value": new_leads_this_month, "trend": lead_trend, "trend_label": "vs last month"},
		"opportunities": {"value": total_opportunities, "trend": 0, "trend_label": "open"},
		"quotations": {"value": total_quotations, "trend": 0, "trend_label": "open"},
		"customers": {"value": total_customers, "trend": new_customers_this_month, "trend_label": "new this month"},
		"conversion_rate": {"value": conversion_rate, "trend": 0, "trend_label": "this month"},
	}


@frappe.whitelist()
def get_quotations(search=None, status=None, limit=50, start=0, from_date=None, to_date=None):
	filters = {"docstatus": ["!=", 2]}
	if status and status != "All":
		filters["status"] = status
	if search:
		filters["customer_name"] = ["like", f"%{search}%"]
	_date_filter(filters, from_date, to_date, "transaction_date")

	rows = frappe.get_all(
		"Quotation",
		fields=[
			"name", "customer_name", "status", "transaction_date",
			"grand_total", "modified",
		],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)
	total = frappe.db.count("Quotation", filters)
	return {"rows": rows, "total": total}


def _pct_change(curr, prev):
	curr, prev = flt(curr), flt(prev)
	if not prev:
		return 100.0 if curr else 0.0
	return round(((curr - prev) / prev) * 100, 1)
