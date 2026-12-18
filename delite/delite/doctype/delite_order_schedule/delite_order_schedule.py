import json

import frappe
from frappe.model.document import Document
from frappe.utils import flt, getdate
from erpnext.controllers.accounts_controller import update_child_qty_rate


class DeliteOrderSchedule(Document):
    def after_insert(self):
        self.update_sales_order_qty()

    def on_update(self):
        self.update_sales_order_qty()

    def after_delete(self):
        self.update_sales_order_qty()

    def update_sales_order_qty(self):
        if not self.sales_order_item:
            return

        total_scheduled = flt(
            frappe.db.sql(
                """SELECT SUM(qty) FROM `tabDelite Order Schedule`
                WHERE sales_order_item = %s AND docstatus < 2""",
                self.sales_order_item,
            )[0][0]
            or 0
        )

        so_item = frappe.db.get_value(
            "Sales Order Item",
            self.sales_order_item,
            [
                "name",
                "parent",
                "item_code",
                "qty",
                "rate",
                "uom",
                "conversion_factor",
                "description",
                "delivery_date",
            ],
            as_dict=True,
        )
        if not so_item:
            return

        # If no schedule left, keep the SO qty at least at 1 or the original ordered qty.
        # If scheduled, the SO item qty becomes the scheduled total.
        new_qty = total_scheduled if total_scheduled > 0 else flt(so_item.qty)

        # update_child_qty_rate treats trans_items as the complete item list —
        # child rows missing from it are deleted. Always send every SO line and
        # change only the scheduled row's qty.
        all_items = frappe.get_all(
            "Sales Order Item",
            filters={"parent": so_item.parent},
            fields=["name", "item_code", "qty", "rate", "uom", "conversion_factor", "description", "delivery_date"],
            order_by="idx",
        )
        trans_items = json.dumps(
            [
                {
                    "docname": item.name,
                    "item_code": item.item_code,
                    "qty": new_qty if item.name == so_item.name else flt(item.qty),
                    "rate": flt(item.rate),
                    "uom": item.uom,
                    "conversion_factor": flt(item.conversion_factor) or 1,
                    "description": item.description,
                    "delivery_date": (
                        getdate(item.delivery_date).isoformat() if item.delivery_date else None
                    ),
                }
                for item in all_items
            ]
        )

        update_child_qty_rate(
            parent_doctype="Sales Order",
            trans_items=trans_items,
            parent_doctype_name=so_item.parent,
            child_docname="items",
        )
