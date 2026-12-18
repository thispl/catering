import frappe
from frappe.utils import today, get_first_day, get_last_day


def _company():
    return frappe.defaults.get_user_default("company") or frappe.db.get_single_value("Global Defaults", "default_company")


@frappe.whitelist()
def get_dashboard_data(search=None):
    company = _company()
    now = today()
    month_start = get_first_day(now)
    month_end = get_last_day(now)

    emp_filters = {"status": "Active"}
    if company:
        emp_filters["company"] = company
    if search:
        emp_filters["employee_name"] = ["like", f"%{search}%"]

    employees = frappe.get_all(
        "Employee",
        filters=emp_filters,
        fields=["name", "employee_name", "department", "designation", "status"],
        limit_page_length=0,
    )

    attendance_count = _safe_count("Attendance", {"attendance_date": now, "status": "Present", "docstatus": 1})
    leaves_count = _safe_count("Leave Application", {"from_date": ["between", [month_start, month_end]], "status": "Approved", "docstatus": 1})
    permission_count = _safe_count("Permission", {"permission_date": ["between", [month_start, month_end]], "docstatus": 1})
    overtime_count = _safe_count("Overtime", {"overtime_date": ["between", [month_start, month_end]], "docstatus": 1})
    payroll_count = _safe_count("Salary Slip", {"start_date": ["between", [month_start, month_end]], "docstatus": 1})

    rows = []
    for emp in employees[:50]:
        shift = "-"
        sa = frappe.get_all(
            "Shift Assignment",
            filters={"employee": emp.name, "start_date": ["<=", now], "status": "Active"},
            fields=["shift_type"],
            order_by="start_date desc",
            limit=1,
        )
        if sa:
            shift = sa[0].shift_type
        rows.append({
            "name": emp.name,
            "employee_name": emp.employee_name,
            "department": emp.department,
            "designation": emp.designation,
            "status": emp.status,
            "shift": shift,
        })

    return {
        "kpis": {
            "employees": {"value": len(employees), "trend_label": "active"},
            "attendance": {"value": attendance_count, "trend_label": "present today"},
            "leaves": {"value": leaves_count, "trend_label": "this month"},
            "permission": {"value": permission_count, "trend_label": "this month"},
            "overtime": {"value": overtime_count, "trend_label": "this month"},
            "payroll": {"value": payroll_count, "trend_label": "this month"},
        },
        "filters": {
            "employees": {"doctype": "Employee", "filters": emp_filters},
            "attendance": {"doctype": "Attendance", "filters": {"attendance_date": now, "status": "Present", "docstatus": 1}},
            "leaves": {"route": ["Workspaces", "Leaves"]},
            "permission": {"doctype": "Permission", "filters": {"permission_date": ["between", [month_start, month_end]], "docstatus": 1}},
            "overtime": {"doctype": "Overtime", "filters": {"overtime_date": ["between", [month_start, month_end]], "docstatus": 1}},
            "payroll": {"route": ["Workspaces", "Payroll"]},
        },
        "rows": rows,
    }


def _safe_count(doctype, filters):
    try:
        return frappe.db.count(doctype, filters)
    except Exception:
        return 0


@frappe.whitelist()
def create_employee(**data):
    company = _company()
    doc = frappe.get_doc({
        "doctype": "Employee",
        "first_name": data.get("first_name") or data.get("employee_name", "").split()[0],
        "employee_name": data.get("employee_name") or data.get("first_name"),
        "gender": data.get("gender"),
        "date_of_birth": data.get("date_of_birth"),
        "date_of_joining": data.get("date_of_joining"),
        "company": data.get("company") or company,
        "department": data.get("department"),
        "designation": data.get("designation"),
        "status": data.get("status") or "Active",
    })
    doc.insert()
    return doc.name


@frappe.whitelist()
def create_attendance(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))
    doc = frappe.get_doc({
        "doctype": "Attendance",
        "employee": emp.name,
        "attendance_date": data.get("attendance_date"),
        "status": data.get("status") or "Present",
        "company": emp.company,
    })
    doc.insert()
    try:
        doc.submit()
    except Exception:
        pass
    return doc.name


@frappe.whitelist()
def create_leave_application(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))
    doc = frappe.get_doc({
        "doctype": "Leave Application",
        "employee": emp.name,
        "leave_type": data.get("leave_type"),
        "from_date": data.get("from_date"),
        "to_date": data.get("to_date"),
        "company": emp.company,
        "status": "Approved",
        "description": data.get("description") or "",
    })
    doc.insert()
    try:
        doc.submit()
    except Exception:
        pass
    return doc.name


@frappe.whitelist()
def create_attendance_request(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))
    doc = frappe.get_doc({
        "doctype": "Attendance Request",
        "employee": emp.name,
        "company": emp.company,
        "from_date": data.get("from_date"),
        "to_date": data.get("to_date"),
        "half_day": data.get("half_day") or 0,
        "half_day_date": data.get("half_day_date") if data.get("half_day") else None,
        "reason": data.get("reason") or "On Duty",
    })
    doc.insert()
    try:
        doc.submit()
    except Exception:
        pass
    return doc.name


@frappe.whitelist()
def create_timesheet(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))

    ts = frappe.new_doc("Timesheet")
    ts.employee = emp.name
    ts.company = emp.company
    ts.start_date = data.get("start_date")
    ts.end_date = data.get("end_date") or data.get("start_date")
    ts.status = data.get("status") or "Draft"
    ts.append("time_logs", {
        "activity_type": data.get("activity_type") or "",
        "from_time": f"{data.get('start_date')} 09:00:00",
        "to_time": f"{data.get('end_date') or data.get('start_date')} 17:00:00",
        "hours": 8,
        "billing_hours": 8,
    })
    ts.insert()
    try:
        ts.submit()
    except Exception:
        pass
    return ts.name


@frappe.whitelist()
def create_permission(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))
    doc = frappe.get_doc({
        "doctype": "Permission",
        "employee": emp.name,
        "company": data.get("company") or emp.company,
        "permission_date": data.get("permission_date"),
        "reason": data.get("reason") or "On Duty",
        "from_time": data.get("from_time"),
        "to_time": data.get("to_time"),
        "hours": data.get("hours") or 0,
        "description": data.get("description") or "",
    })
    doc.insert()
    try:
        doc.submit()
    except Exception:
        pass
    return doc.name


@frappe.whitelist()
def create_overtime(**data):
    emp = frappe.get_doc("Employee", data.get("employee"))
    doc = frappe.get_doc({
        "doctype": "Overtime",
        "employee": emp.name,
        "company": data.get("company") or emp.company,
        "overtime_date": data.get("overtime_date"),
        "from_time": data.get("from_time"),
        "to_time": data.get("to_time"),
        "hours": data.get("hours"),
        "rate": data.get("rate") or 0,
        "salary_component": data.get("salary_component") or _get_default_salary_component(),
        "reason": data.get("reason") or "",
    })
    doc.insert()
    try:
        doc.submit()
    except Exception:
        pass
    return doc.name


def _get_default_salary_component():
    comp = frappe.db.get_value("Salary Component", "Overtime", "name")
    if not comp:
        try:
            doc = frappe.get_doc({
                "doctype": "Salary Component",
                "salary_component": "Overtime",
                "salary_component_abbr": "OT",
                "type": "Earning",
            })
            doc.insert()
            comp = doc.name
        except Exception:
            comp = None
    return comp
