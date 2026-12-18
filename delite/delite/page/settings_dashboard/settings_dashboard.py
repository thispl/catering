import frappe


@frappe.whitelist()
def get_dashboard_data():
    users = frappe.get_all(
        "User",
        fields=["name", "first_name", "full_name", "role_profile_name", "location", "enabled"],
        filters={"user_type": "System User"},
        order_by="full_name asc",
        limit_page_length=0,
    )
    roles = frappe.get_all(
        "Role",
        fields=["name", "role_name", "disabled", "desk_access"],
        order_by="name asc",
        limit_page_length=0,
    )
    return {"users": users, "roles": roles}
