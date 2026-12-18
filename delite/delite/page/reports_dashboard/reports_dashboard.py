import frappe

BASIC_REPORTS = {
    "General Ledger",
    "Accounts Receivable",
    "Accounts Receivable Summary",
    "Accounts Payable",
    "Accounts Payable Summary",
    "Balance Sheet",
    "Profit and Loss Statement",
    "Trial Balance",
    "Trial Balance (Simple)",
    "Cash Flow",
    "Stock Balance",
    "Stock Ledger",
    "Sales Analytics",
    "Purchase Analytics",
    "Stock Analytics",
    "Sales Order Analysis",
    "Purchase Order Analysis",
    "Gross Profit",
    "Customer Ledger Summary",
    "Supplier Ledger Summary",
    "Salary Register",
    "Employee Leave Balance",
    "Monthly Attendance Sheet",
}

@frappe.whitelist()
def get_dashboard_data(search=None):
    search_lower = (search or "").lower()
    reports = frappe.get_all("Report", fields=["name", "report_name", "module", "ref_doctype", "report_type"], filters={"disabled": 0}, limit_page_length=0)

    module_map = {
        "Selling": "Sales",
        "Buying": "Purchase",
        "Stock": "Inventory",
        "Manufacturing": "Production",
        "Accounts": "Finance",
        "HR": "HR & Payroll",
        "Payroll": "HR & Payroll",
        "Loan Management": "HR & Payroll",
        "CRM": "Sales",
        "Projects": "Sales",
        "Quality Management": "Production",
    }
    delivery_doctypes = {"Delivery Note", "Delivery Trip", "Shipment"}
    categories = {}

    for r in reports:
        if r.report_name not in BASIC_REPORTS:
            continue
        if search_lower and search_lower not in r.report_name.lower() and search_lower not in r.name.lower():
            continue
        cat = module_map.get(r.module)
        if not cat and r.ref_doctype in delivery_doctypes:
            cat = "Delivery"
        if not cat:
            cat = r.module or "Other"
        categories.setdefault(cat, []).append({"name": r.name, "report_name": r.report_name, "ref_doctype": r.ref_doctype or ""})

    order = ["Sales", "Purchase", "Inventory", "Production", "Delivery", "Finance", "HR & Payroll"]
    sorted_categories = []
    for cat in order:
        if cat in categories:
            sorted_categories.append({"category": cat, "reports": sorted(categories[cat], key=lambda x: x["report_name"])})
    for cat in sorted(categories):
        if cat not in order:
            sorted_categories.append({"category": cat, "reports": sorted(categories[cat], key=lambda x: x["report_name"])})

    return {"categories": sorted_categories}
