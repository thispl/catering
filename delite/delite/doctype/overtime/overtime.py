import frappe
from frappe.model.document import Document
from frappe.utils import flt


class Overtime(Document):
    def validate(self):
        if self.hours and self.rate:
            self.amount = flt(self.hours) * flt(self.rate)

    def on_submit(self):
        if not self.amount:
            return

        salary_component = self.salary_component or _get_or_create_component("Overtime")
        if not salary_component:
            return

        additional_salary = frappe.get_doc({
            "doctype": "Additional Salary",
            "employee": self.employee,
            "company": self.company,
            "salary_component": salary_component,
            "amount": self.amount,
            "payroll_date": self.overtime_date,
            "ref_doctype": self.doctype,
            "ref_docname": self.name,
        })
        additional_salary.insert()
        additional_salary.submit()
        self.db_set("additional_salary", additional_salary.name)

    def on_cancel(self):
        if self.additional_salary:
            try:
                additional_salary = frappe.get_doc("Additional Salary", self.additional_salary)
                if additional_salary.docstatus == 1:
                    additional_salary.cancel()
            except Exception:
                pass


def _get_or_create_component(component_name):
    component = frappe.db.get_value("Salary Component", component_name, "name")
    if not component:
        try:
            doc = frappe.get_doc({
                "doctype": "Salary Component",
                "salary_component": component_name,
                "salary_component_abbr": "OT",
                "type": "Earning",
            })
            doc.insert()
            component = doc.name
        except Exception:
            component = None
    return component
