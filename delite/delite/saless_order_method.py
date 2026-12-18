
import frappe
from frappe.model.naming import make_autoname


def update_naming_series_so(doc, method=None):
    year = frappe.utils.getdate(doc.transaction_date).strftime("%y")
    series = f"SO{year}.#####"

    doc.name = make_autoname(series)
    doc.custom_so_naming = doc.name
