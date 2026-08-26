import frappe
from frappe.utils import (
    today,
    flt,
    cint,
    add_days,
    add_months,
    getdate,
    get_first_day,
    get_last_day,
)


@frappe.whitelist()
def get_dashboard_data(from_date=None, to_date=None):
    """Fetch all dashboard data in a single API call."""
    return {
        "kpis": get_kpis(from_date, to_date),
        "business_flow": get_business_flow(from_date, to_date),
        "actions": get_actions(from_date, to_date),
        "recent_activity": get_recent_activity(from_date, to_date),
        "sales_overview": get_sales_overview(),
        "top_customers": get_top_customers(from_date, to_date),
        "secondary_stats": get_secondary_stats(from_date, to_date),
        "unread_notifications": get_unread_notifications(),
    }


def get_unread_notifications():
    return cint(
        frappe.db.count("Notification Log", {"for_user": frappe.session.user, "read": 0})
    )


# ---------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------

def _count(doctype, filters):
    return cint(frappe.db.count(doctype, filters))


def _pct_change(curr, prev):
    curr, prev = flt(curr), flt(prev)
    if not prev:
        return 100.0 if curr else 0.0
    return round(((curr - prev) / prev) * 100, 1)


def _kpi(value, trend, trend_label="vs yesterday"):
    return {"value": value, "trend": trend, "trend_label": trend_label}


# ---------------------------------------------------------------------
# top KPI cards (with day-over-day / month-over-month trend)
# ---------------------------------------------------------------------

def _date_range_filter(from_date, to_date, field="transaction_date"):
    """Return a filter dict snippet for date range."""
    if from_date and to_date:
        return {field: ["between", [getdate(from_date), getdate(to_date)]]}
    elif from_date:
        return {field: [">=", getdate(from_date)]}
    elif to_date:
        return {field: ["<=", getdate(to_date)]}
    return {}


def get_kpis(from_date=None, to_date=None):
    today_date = today()
    yesterday_date = add_days(today_date, -1)
    month_start = get_first_day(today_date)
    last_month_start = get_first_day(add_months(today_date, -1))
    last_month_end = get_last_day(add_months(today_date, -1))

    # Use date range if provided, otherwise default to today/this month
    so_date = _date_range_filter(from_date, to_date, "transaction_date")
    wo_date = _date_range_filter(from_date, to_date, "planned_start_date")
    mr_date = _date_range_filter(from_date, to_date, "transaction_date")
    dn_date = _date_range_filter(from_date, to_date, "posting_date")
    inv_date = _date_range_filter(from_date, to_date, "posting_date")

    # Total Orders
    total_orders = _count("Sales Order", {"docstatus": ["!=", 2], **so_date})
    so_today = _count("Sales Order", {"docstatus": ["!=", 2], "transaction_date": today_date})
    so_yday = _count("Sales Order", {"docstatus": ["!=", 2], "transaction_date": yesterday_date})

    # Open Orders
    open_orders = _count("Sales Order", {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], **so_date})
    open_today = _count(
        "Sales Order",
        {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], "transaction_date": today_date},
    )
    open_yday = _count(
        "Sales Order",
        {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], "transaction_date": yesterday_date},
    )

    # Scheduled Orders - from Delite Order Schedule
    sched_date = _date_range_filter(from_date, to_date, "schedule_date")
    scheduled_orders = _count("Delite Order Schedule", {**sched_date})
    sched_yday = _count("Delite Order Schedule", {"schedule_date": yesterday_date})

    # RM Pending
    rm_pending = _count("Material Request", {"docstatus": 0, "material_request_type": "Purchase", **mr_date})
    rm_today = _count(
        "Material Request",
        {"docstatus": 0, "material_request_type": "Purchase", "transaction_date": today_date},
    )
    rm_yday = _count(
        "Material Request",
        {"docstatus": 0, "material_request_type": "Purchase", "transaction_date": yesterday_date},
    )

    # Cooking Today
    cooking_today = _count(
        "Work Order", {"docstatus": 1, "status": "In Process", **wo_date}
    )
    cooking_yday = _count(
        "Work Order", {"docstatus": 1, "status": "In Process", "planned_start_date": yesterday_date}
    )

    # Deliveries Today
    deliveries_today = _count("Delivery Note", {"docstatus": 1, **dn_date})
    deliveries_yday = _count("Delivery Note", {"docstatus": 1, "posting_date": yesterday_date})

    # Sales (filtered by date range or this month)
    if from_date or to_date:
        sales_total = flt(
            frappe.db.sql(
                """SELECT COALESCE(SUM(base_grand_total), 0) FROM `tabSales Order`
                WHERE docstatus = 1 AND transaction_date >= %s AND transaction_date <= %s""",
                (from_date or month_start, to_date or today_date),
            )[0][0]
        )
    else:
        sales_total = flt(
            frappe.db.sql(
                """SELECT COALESCE(SUM(base_grand_total), 0) FROM `tabSales Order`
                WHERE docstatus = 1 AND transaction_date >= %s AND transaction_date <= %s""",
                (month_start, today_date),
            )[0][0]
        )
    sales_last_month = flt(
        frappe.db.sql(
            """SELECT COALESCE(SUM(base_grand_total), 0) FROM `tabSales Order`
            WHERE docstatus = 1 AND transaction_date >= %s AND transaction_date <= %s""",
            (last_month_start, last_month_end),
        )[0][0]
    )

    # Receivables (filtered by date range or all)
    receivables = flt(
        frappe.db.sql(
            """SELECT COALESCE(SUM(outstanding_amount), 0) FROM `tabSales Invoice`
            WHERE docstatus = 1 AND outstanding_amount > 0""",
        )[0][0]
    )
    receivables_last_month = flt(
        frappe.db.sql(
            """SELECT COALESCE(SUM(outstanding_amount), 0) FROM `tabSales Invoice`
            WHERE docstatus = 1 AND outstanding_amount > 0 AND posting_date < %s""",
            (month_start,),
        )[0][0]
    )

    return {
        "total_orders": _kpi(cint(total_orders), _pct_change(so_today, so_yday)),
        "open_orders": _kpi(cint(open_orders), _pct_change(open_today, open_yday)),
        "scheduled_orders": _kpi(cint(scheduled_orders), _pct_change(scheduled_orders, sched_yday)),
        "rm_pending": _kpi(cint(rm_pending), _pct_change(rm_today, rm_yday)),
        "cooking_today": _kpi(cint(cooking_today), _pct_change(cooking_today, cooking_yday)),
        "deliveries_today": _kpi(cint(deliveries_today), _pct_change(deliveries_today, deliveries_yday)),
        "sales_total": _kpi(sales_total, _pct_change(sales_total, sales_last_month), "vs last month"),
        "receivables": _kpi(receivables, _pct_change(receivables, receivables_last_month), "vs last month"),
    }


# ---------------------------------------------------------------------
# business flow stepper
# ---------------------------------------------------------------------

def get_business_flow(from_date=None, to_date=None):
    stages = {}

    so_date = _date_range_filter(from_date, to_date, "transaction_date")
    wo_date = _date_range_filter(from_date, to_date, "planned_start_date")
    mr_date = _date_range_filter(from_date, to_date, "transaction_date")
    pr_date = _date_range_filter(from_date, to_date, "posting_date")
    dn_date = _date_range_filter(from_date, to_date, "posting_date")
    inv_date = _date_range_filter(from_date, to_date, "posting_date")
    pe_date = _date_range_filter(from_date, to_date, "posting_date")
    pp_date = _date_range_filter(from_date, to_date, "posting_date")

    stages["sales_order"] = _count(
        "Sales Order", {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], **so_date}
    )
    stages["scheduling"] = _count(
        "Delite Order Schedule", {**_date_range_filter(from_date, to_date, "schedule_date")}
    )
    stages["mrp"] = _count("Production Plan", {"docstatus": ["in", [0, 1]], **pp_date})
    stages["procurement"] = _count(
        "Material Request", {"docstatus": 0, "material_request_type": "Purchase", **mr_date}
    )
    stages["stock"] = _count("Purchase Receipt", {"docstatus": 1, **pr_date})
    stages["rm_notification"] = _count(
        "Purchase Receipt", {"docstatus": 1, **pr_date}
    )
    stages["cooking"] = _count("Work Order", {"docstatus": 1, "status": "In Process", **wo_date})
    stages["delivery"] = _count("Delivery Note", {"docstatus": 1, **dn_date})
    stages["invoice"] = _count("Sales Invoice", {"docstatus": 1, "outstanding_amount": [">", 0], **inv_date})
    stages["payment"] = _count(
        "Payment Entry", {"docstatus": 1, "payment_type": "Receive", **pe_date}
    )

    return stages


# ---------------------------------------------------------------------
# action required
# ---------------------------------------------------------------------

def get_actions(from_date=None, to_date=None):
    mr_date = _date_range_filter(from_date, to_date, "transaction_date")
    wo_date = _date_range_filter(from_date, to_date, "planned_start_date")
    so_date = _date_range_filter(from_date, to_date, "transaction_date")

    rm_shortage = _count(
        "Material Request", {"docstatus": 0, "material_request_type": "Purchase", "status": "Draft", **mr_date}
    )

    end_date = to_date or today()
    rm_ready = frappe.db.sql(
        """SELECT COUNT(DISTINCT wo.name) FROM `tabWork Order` wo
        WHERE wo.docstatus = 1 AND wo.status = 'Not Started'
        AND wo.planned_start_date <= %s
        AND (%s IS NULL OR wo.planned_start_date >= %s)
        AND NOT EXISTS (
            SELECT 1 FROM `tabWork Order Item` woi
            LEFT JOIN `tabBin` b
                ON b.item_code = woi.item_code AND b.warehouse = wo.source_warehouse
            WHERE woi.parent = wo.name AND COALESCE(b.actual_qty, 0) < woi.required_qty
        )""",
        (end_date, from_date, from_date),
    )[0][0]

    cooking_pending = _count("Work Order", {"docstatus": 1, "status": "Not Started", **wo_date})

    so_where = "WHERE docstatus = 1 AND status NOT IN ('Completed', 'Closed') AND per_delivered < 100"
    if from_date or to_date:
        so_where += f" AND transaction_date >= '{from_date or '2000-01-01'}' AND transaction_date <= '{to_date or today()}'"
    delivery_pending = frappe.db.sql(f"SELECT COUNT(*) FROM `tabSales Order` {so_where}")[0][0]

    inv_where = "WHERE docstatus = 1 AND status NOT IN ('Completed', 'Closed') AND per_billed < 100"
    if from_date or to_date:
        inv_where += f" AND transaction_date >= '{from_date or '2000-01-01'}' AND transaction_date <= '{to_date or today()}'"
    invoice_pending = frappe.db.sql(f"SELECT COUNT(*) FROM `tabSales Order` {inv_where}")[0][0]

    return {
        "rm_shortage": cint(rm_shortage),
        "rm_ready": cint(rm_ready),
        "cooking_pending": cint(cooking_pending),
        "delivery_pending": cint(delivery_pending),
        "invoice_pending": cint(invoice_pending),
    }


# ---------------------------------------------------------------------
# unified recent activity feed
# ---------------------------------------------------------------------

def get_recent_activity(from_date=None, to_date=None):
    events = []

    so_date = _date_range_filter(from_date, to_date, "transaction_date")
    pp_date = _date_range_filter(from_date, to_date, "posting_date")
    pr_date = _date_range_filter(from_date, to_date, "posting_date")
    wo_date = _date_range_filter(from_date, to_date, "planned_start_date")
    dn_date = _date_range_filter(from_date, to_date, "posting_date")

    for row in frappe.db.get_all(
        "Sales Order",
        fields=["name", "customer", "status", "modified"],
        filters={"docstatus": ["!=", 2], **so_date},
        order_by="modified desc",
        limit=5,
    ):
        events.append(
            {
                "doctype": "Sales Order",
                "name": row.name,
                "title": "Sales Order Created" if row.status == "Draft" else f"Sales Order {row.status}",
                "reference": row.name,
                "date": row.modified,
                "status": row.status,
            }
        )

    for row in frappe.db.get_all(
        "Production Plan",
        fields=["name", "status", "modified"],
        filters={"docstatus": ["!=", 2], **pp_date},
        order_by="modified desc",
        limit=5,
    ):
        events.append(
            {
                "doctype": "Production Plan",
                "name": row.name,
                "title": f"MRP Run {row.status}",
                "reference": row.name,
                "date": row.modified,
                "status": row.status,
            }
        )

    for row in frappe.db.get_all(
        "Purchase Receipt",
        fields=["name", "supplier", "status", "modified"],
        filters={"docstatus": ["!=", 2], **pr_date},
        order_by="modified desc",
        limit=5,
    ):
        events.append(
            {
                "doctype": "Purchase Receipt",
                "name": row.name,
                "title": "Purchase Receipt",
                "reference": row.name,
                "date": row.modified,
                "status": row.status,
            }
        )

    for row in frappe.db.get_all(
        "Work Order",
        fields=["name", "production_item", "status", "modified"],
        filters={"docstatus": ["!=", 2], **wo_date},
        order_by="modified desc",
        limit=5,
    ):
        events.append(
            {
                "doctype": "Work Order",
                "name": row.name,
                "title": "Cooking Started" if row.status == "In Process" else f"Cooking {row.status}",
                "reference": row.name,
                "date": row.modified,
                "status": row.status,
            }
        )

    for row in frappe.db.get_all(
        "Delivery Note",
        fields=["name", "customer", "status", "docstatus", "modified"],
        filters={"docstatus": ["!=", 2], **dn_date},
        order_by="modified desc",
        limit=5,
    ):
        events.append(
            {
                "doctype": "Delivery Note",
                "name": row.name,
                "title": "Delivery Completed" if row.docstatus == 1 else "Delivery Note",
                "reference": row.name,
                "date": row.modified,
                "status": row.status,
            }
        )

    events.sort(key=lambda e: e["date"], reverse=True)
    return events[:8]


# ---------------------------------------------------------------------
# sales trend chart (current month, daily)
# ---------------------------------------------------------------------

@frappe.whitelist()
def get_sales_overview(period="this_month"):
    if period == "last_month":
        month_start = get_first_day(add_months(today(), -1))
        month_end = get_last_day(add_months(today(), -1))
    else:
        month_start = get_first_day(today())
        month_end = today()

    rows = frappe.db.sql(
        """SELECT transaction_date, SUM(base_grand_total) as total
        FROM `tabSales Order`
        WHERE docstatus = 1 AND transaction_date >= %s AND transaction_date <= %s
        GROUP BY transaction_date""",
        (month_start, month_end),
        as_dict=True,
    )
    totals_by_date = {getdate(r.transaction_date).isoformat(): flt(r.total) for r in rows}

    labels, values = [], []
    d = getdate(month_start)
    end = getdate(month_end)
    while d <= end:
        labels.append(d.strftime("%d %b"))
        values.append(totals_by_date.get(d.isoformat(), 0))
        d = add_days(d, 1)

    return {"labels": labels, "values": values}


# ---------------------------------------------------------------------
# top customers this month
# ---------------------------------------------------------------------

def get_top_customers(from_date=None, to_date=None):
    start = from_date or get_first_day(today())
    end = to_date or today()
    rows = frappe.db.sql(
        """SELECT customer, customer_name, SUM(base_grand_total) as total
        FROM `tabSales Order`
        WHERE docstatus = 1 AND transaction_date >= %s AND transaction_date <= %s
        GROUP BY customer
        ORDER BY total DESC
        LIMIT 5""",
        (start, end),
        as_dict=True,
    )
    return [
        {
            "customer": r.customer,
            "customer_name": r.customer_name or r.customer,
            "total": flt(r.total),
        }
        for r in rows
    ]


# ---------------------------------------------------------------------
# secondary stat row (procurement / production / payments snapshot)
# ---------------------------------------------------------------------

def get_secondary_stats(from_date=None, to_date=None):
    def stat(value, route):
        return {"value": value, "route": route}

    mr_date = _date_range_filter(from_date, to_date, "transaction_date")
    rfq_date = _date_range_filter(from_date, to_date, "transaction_date")
    po_date = _date_range_filter(from_date, to_date, "transaction_date")
    pr_date = _date_range_filter(from_date, to_date, "posting_date")
    wo_date = _date_range_filter(from_date, to_date, "planned_start_date")
    so_date = _date_range_filter(from_date, to_date, "transaction_date")
    pe_date = _date_range_filter(from_date, to_date, "posting_date")

    mr_pending = _count("Material Request", {"docstatus": 1, "status": ["in", ["Pending", "Partially Ordered"]], **mr_date})
    rfq_pending = _count("Request for Quotation", {"docstatus": 1, "status": ["!=", "Cancelled"], **rfq_date})
    po_pending = _count(
        "Purchase Order", {"docstatus": 1, "status": ["not in", ["Completed", "Closed", "Cancelled"]], **po_date}
    )
    pr_pending = _count("Purchase Receipt", {"docstatus": 0, **pr_date})
    cooking_in_progress = _count("Work Order", {"docstatus": 1, "status": "In Process", **wo_date})
    ready_for_delivery = _count(
        "Sales Order",
        {"docstatus": 1, "status": ["not in", ["Completed", "Closed"]], "per_delivered": ["<", 100], **so_date},
    )
    pe_start = from_date or today()
    pe_end = to_date or today()
    payments_received = flt(
        frappe.db.sql(
            """SELECT COALESCE(SUM(paid_amount), 0) FROM `tabPayment Entry`
            WHERE docstatus = 1 AND payment_type = 'Receive' AND posting_date >= %s AND posting_date <= %s""",
            (pe_start, pe_end),
        )[0][0]
    )

    return {
        "mr_pending": stat(cint(mr_pending), "material-request"),
        "rfq_pending": stat(cint(rfq_pending), "request-for-quotation"),
        "po_pending": stat(cint(po_pending), "purchase-order"),
        "pr_pending": stat(cint(pr_pending), "purchase-receipt"),
        "cooking_in_progress": stat(cint(cooking_in_progress), "work-order"),
        "ready_for_delivery": stat(cint(ready_for_delivery), "sales-order"),
        "payments_received": stat(payments_received, "payment-entry"),
    }
