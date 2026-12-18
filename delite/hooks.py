app_name = "delite"
app_title = "DELITE Catering"
app_publisher = "DELITE Catering"
app_description = "DELITE Catering ERP POC - UI layer over ERPNext"
app_icon = "fa fa-cutlery"
app_color = "#e87722"
app_email = "info@delite.com"
app_license = "MIT"
app_home = "/app/delite"

develop_version = "1.0.0"

add_to_apps_screen = [
    {
        "name": app_name,
        "logo": None,
        "title": app_title,
        "route": app_home,
        "has_permission": "",
    }
]

app_include_js = [
    "/assets/delite/js/teampro_shell.js",
]

# Remove the auto-created Project and Project Warehouse when a
# Sales Order is cancelled or deleted from the Sales & Orders flow.
doc_events = {
    "Sales Order": {
        "on_cancel": "delite.delite.page.sales_dashboard.sales_dashboard.delete_linked_project_and_warehouse",
        "on_trash": "delite.delite.page.sales_dashboard.sales_dashboard.delete_linked_project_and_warehouse",
        "before_insert": "delite.delite.saless_order_method.update_naming_series_so",
        # "on_submit": "delite.delite.page.sales_dashboard.sales_dashboard.create_warehouse_on_submit"
    }
}
