import frappe
from frappe.utils import today, getdate
from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry


@frappe.whitelist()
def get_dashboard_data(search=None, from_date=None, to_date=None):
    company = frappe.defaults.get_user_default("company") or frappe.db.get_single_value("Global Defaults", "default_company")
    # now = today()
    today_date = getdate()

    # ---- Sales side ----
    # To Be Invoiced: Sales Orders that are not fully billed
    so_filters = {"docstatus": 1, "status": ["not in", ["Closed", "Cancelled"]]}
    if company:
        so_filters["company"] = company
    if search:
        so_filters["customer"] = ["like", f"%{search}%"]
    if from_date and to_date:
        so_filters["transaction_date"] = ["between", [getdate(from_date), getdate(to_date)]]
    elif from_date:
        so_filters["transaction_date"] = [">=", getdate(from_date)]
    elif to_date:
        so_filters["transaction_date"] = ["<=", getdate(to_date)]
    sales_orders = frappe.get_all("Sales Order", filters=so_filters, fields=["name", "customer", "base_grand_total", "per_billed"])
    to_be_invoiced = sum((so.base_grand_total or 0) * (1 - (so.per_billed or 0) / 100) for so in sales_orders)

    # Sales Invoices for received, outstanding, overdue
    inv_filters = {"docstatus": 1}
    if company:
        inv_filters["company"] = company
    if search:
        inv_filters["customer"] = ["like", f"%{search}%"]
    if from_date and to_date:
        inv_filters["posting_date"] = ["between", [getdate(from_date), getdate(to_date)]]
    elif from_date:
        inv_filters["posting_date"] = [">=", getdate(from_date)]
    elif to_date:
        inv_filters["posting_date"] = ["<=", getdate(to_date)]
    invoices = frappe.get_all("Sales Invoice", filters=inv_filters, fields=["name", "customer", "posting_date", "due_date", "status", "base_grand_total", "outstanding_amount"], order_by="posting_date desc", limit_page_length=50)

    received = sum((inv.base_grand_total or 0) - (inv.outstanding_amount or 0) for inv in invoices)
    outstanding = sum(inv.outstanding_amount or 0 for inv in invoices)
    # overdue = sum(inv.outstanding_amount or 0 for inv in invoices if (inv.due_date or "") < now and inv.outstanding_amount > 0)
    

    # today_date = getdate(today())
    # today_date = getdate(today)

    overdue = sum(
        inv.outstanding_amount or 0
        for inv in invoices
        if inv.due_date
        and getdate(inv.due_date) < today_date
        and inv.outstanding_amount > 0
    )

    sales_rows = []
    for inv in invoices:
        dn_rows = frappe.get_all("Sales Invoice Item", filters={"parent": inv.name, "delivery_note": ["!=", ""]}, fields=["delivery_note"], distinct=True)
        dn = ", ".join([d.delivery_note for d in dn_rows if d.delivery_note]) or "-"
        so_rows = frappe.get_all("Sales Invoice Item", filters={"parent": inv.name, "sales_order": ["!=", ""]}, fields=["sales_order"], distinct=True)
        so = ", ".join([s.sales_order for s in so_rows if s.sales_order]) or "-"
        # status = "Overdue" if (inv.due_date or "") < now and inv.outstanding_amount > 0 else inv.status
        status = "Overdue" if inv.due_date and getdate(inv.due_date) < today_date and inv.outstanding_amount > 0 else inv.status
        sales_rows.append({
            "sales_order": so,
            "customer": inv.customer,
            "delivery_note": dn,
            "invoice": inv.name,
            "amount": frappe.utils.fmt_money(inv.base_grand_total),
            "status": status,
        })

    # ---- Purchase side ----
    # To Be Billed: Purchase Orders that are not fully billed
    po_filters = {"docstatus": 1, "status": ["not in", ["Closed", "Cancelled"]]}
    if company:
        po_filters["company"] = company
    if search:
        po_filters["supplier"] = ["like", f"%{search}%"]
    if from_date and to_date:
        po_filters["transaction_date"] = ["between", [getdate(from_date), getdate(to_date)]]
    elif from_date:
        po_filters["transaction_date"] = [">=", getdate(from_date)]
    elif to_date:
        po_filters["transaction_date"] = ["<=", getdate(to_date)]
    purchase_orders = frappe.get_all("Purchase Order", filters=po_filters, fields=["name", "supplier", "base_grand_total", "per_billed"])
    to_be_billed = sum((po.base_grand_total or 0) * (1 - (po.per_billed or 0) / 100) for po in purchase_orders)

    # Purchase Invoices for paid, outstanding, overdue
    pi_filters = {"docstatus": 1}
    if company:
        pi_filters["company"] = company
    if search:
        pi_filters["supplier"] = ["like", f"%{search}%"]
    if from_date and to_date:
        pi_filters["posting_date"] = ["between", [getdate(from_date), getdate(to_date)]]
    elif from_date:
        pi_filters["posting_date"] = [">=", getdate(from_date)]
    elif to_date:
        pi_filters["posting_date"] = ["<=", getdate(to_date)]
    pi_invoices = frappe.get_all("Purchase Invoice", filters=pi_filters, fields=["name", "supplier", "posting_date", "due_date", "status", "base_grand_total", "outstanding_amount"], order_by="posting_date desc", limit_page_length=50)

    pi_paid = sum((inv.base_grand_total or 0) - (inv.outstanding_amount or 0) for inv in pi_invoices)
    pi_outstanding = sum(inv.outstanding_amount or 0 for inv in pi_invoices)
    # pi_overdue = sum(inv.outstanding_amount or 0 for inv in pi_invoices if (inv.due_date or "") < now and inv.outstanding_amount > 0)
    pi_overdue = sum(
        inv.outstanding_amount or 0
        for inv in pi_invoices
        if inv.due_date
        and getdate(inv.due_date) < today_date
        and inv.outstanding_amount > 0
    )

    purchase_rows = []
    for inv in pi_invoices:
        po_rows = frappe.get_all("Purchase Invoice Item", filters={"parent": inv.name, "purchase_order": ["!=", ""]}, fields=["purchase_order"], distinct=True)
        po = ", ".join([p.purchase_order for p in po_rows if p.purchase_order]) or "-"
        # status = "Overdue" if (inv.due_date or "") < now and inv.outstanding_amount > 0 else inv.status
        status = "Overdue" if inv.due_date and getdate(inv.due_date) < today_date and inv.outstanding_amount > 0 else inv.status
        purchase_rows.append({
            "purchase_order": po,
            "supplier": inv.supplier,
            "invoice": inv.name,
            "amount": frappe.utils.fmt_money(inv.base_grand_total),
            "status": status,
        })

    return {
        "kpis": {
            "to_be_invoiced": {"value": frappe.utils.fmt_money(to_be_invoiced), "trend_label": "unbilled sales orders"},
            "received": {"value": frappe.utils.fmt_money(received), "trend_label": "collected from customers"},
            "outstanding": {"value": frappe.utils.fmt_money(outstanding), "trend_label": "open sales invoices"},
            "overdue": {"value": frappe.utils.fmt_money(overdue), "trend_label": "past due from customers"},
            "to_be_billed": {"value": frappe.utils.fmt_money(to_be_billed), "trend_label": "unbilled purchase orders"},
            "pi_paid": {"value": frappe.utils.fmt_money(pi_paid), "trend_label": "paid to suppliers"},
            "pi_outstanding": {"value": frappe.utils.fmt_money(pi_outstanding), "trend_label": "open purchase invoices"},
            "pi_overdue": {"value": frappe.utils.fmt_money(pi_overdue), "trend_label": "past due to suppliers"},
        },
        "sales_rows": sales_rows,
        "purchase_rows": purchase_rows,
    }


@frappe.whitelist()
def make_payment_entry(invoice_doctype, invoice_name):
    """Create a draft Payment Entry for the given Sales or Purchase Invoice."""
    pe = get_payment_entry(invoice_doctype, invoice_name)
    pe.insert(ignore_permissions=True)
    return {"payment_entry": pe.name}


@frappe.whitelist()
def make_journal_entry():
    """Create a new blank Journal Entry and return its name."""
    je = frappe.new_doc("Journal Entry")
    je.voucher_type = "Journal Entry"
    je.posting_date = today()
    je.insert(ignore_permissions=True)
    return {"journal_entry": je.name}
