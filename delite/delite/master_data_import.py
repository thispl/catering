"""One-shot master data import for DELITE canteen.

Reads DELITE RECIPE TEMPLATE.xlsx and creates:
  - Raw Material items  (RM-*)   - only missing ones
  - Dish items          (DISH-*) - only missing ones
  - Recipes             (BOM)    - per-serving yield, skipped if dish already has a BOM
  - Menus               (MENU-* item + Product Bundle)

Run:  bench --site catering.teamproit.com execute delite.delite.master_data_import.run
"""

import re
from urllib.parse import quote

import frappe
import openpyxl
from frappe.utils import cint, flt

TEMPLATE = "/home/frappe/frappe/catering-bench/apps/delite/delite/DELITE RECIPE TEMPLATE.xlsx"

# ------------------------------------------------------------------ lookups
# template raw-material name -> existing site item_name (skip creating)
ING_ALIAS = {
    "Cooking Salt": "Salt", "Sunflower Oil": "Oil", "Urad Dhall": "Urid Dhall",
    "Thoor Dhall": "Toor Dhall", "Mustard": "Mustard Seeds",
    "Bengal Gram Dhall": "Channa Dhall", "Dried Gram Dhall": "Fried Gram Dhall",
    "Dried Chilly": "Dry Chilli", "Chilly Powder": "Chilli Powder",
    "Garam Masala": "Garam Masala Powder", "Jeera": "Jeera (Cumin)",
    "Coriander Seed": "Coriander Seeds", "Coriander Leaves": "Coriander Leaves (Malli)",
    "Coconut": "Coconut (Grated)", "Suji": "Rava", "Biriyani Masala": "Biryani Masala",
    "Groundnut": "Peanut", "Sweet Corn": "Corn", "Ridge Gourd": "Peerkangai",
    "Bottle Gourd": "Surakaai", "Banana Stem": "Valathandu", "Cashew Split": "Cashew",
    "Pongal Rice": "Rice Raw", "Steam Rice": "Rice", "Sombu": "Sombu (Fennel)",
    "Maida": "Maida",
}

# template dish name -> existing site dish item_name (don't create item/BOM)
DISH_ALIAS = {
    "Plain Dosa": "Dosa", "Mushroom Biryani": "Veg Mushroom Biriyani",
    "Chappathi": "Chapathi", "White Rice": "Rice", "Rava Upma": "Rava upma",
    "Tamarind Rice": "Tamarind Rice", "Lemon Rice": "Lemon Rice",
    "Coconut Rice": "Coconut Rice", "Tomato Rice": "Tomato Rice",
    "Mint Rice": "Mint rice", "Veg Pulav": "Veg Pulav", "Set Dosa": "Set Dosa",
    "Podi Dosa": "Podi Dosa", "Onion Dosa": "Onion Dosa", "Idly": "Idly",
    "Poori": "Poori", "Mint Chutney": "Mint Chutney",
    "Peanut Chutney": "Peanut Chutney", "Apple Juice": "Apple Juice",
}

# qty conversion: multiply template qty by this to get qty in site stock UOM
CONV = {
    ("Kg", "Kilogram"): 1, ("Kg", "Gram"): 1000, ("Kg", "Litre"): 1, ("Kg", "Millilitre"): 1000,
    ("Gram", "Gram"): 1, ("Gram", "Kilogram"): 0.001, ("Gram", "Millilitre"): 1,
    ("Gram", "Litre"): 0.001, ("Gram", "Bunch"): 0.02, ("Gram", "Box"): 0.005,
    ("Gram", "Nos"): 0.05,
    ("Litre", "Litre"): 1, ("Litre", "Millilitre"): 1000, ("Litre", "Gram"): 1000,
    ("Litre", "Kilogram"): 1,
    ("Nos", "Nos"): 1, ("Nos", "Kilogram"): 0.15, ("Nos", "Litre"): 0.2, ("Nos", "Gram"): 150,
    ("Packet", "Packet"): 1,
}

# dish UOM + serving qty (BOM yield = 1 serving)
LITRE_SERVE = {"Fresh Juice": 0.2, "Beverage": 0.2, "Soup": 0.15, "Rasam": 0.1,
               "Sambar": 0.1, "Kuruma": 0.1, "Gravy": 0.1, "Chutney": 0.03}
KG_SERVE = {"Variety Rice": 0.2, "Rice": 0.2, "Poriyal": 0.08, "Kootu": 0.1,
            "Tiffin": 0.15, "Snacks": 0.06, "Sides": 0.05}
NOS_SERVE = {  # piece-counted dishes -> qty per serving
    "Egg Dosa": 1, "Onion Dosa": 1, "Ghee Dosa": 1, "Onion Uthappam": 1,
    "Podi Uthappam": 1, "Plain Uthappam": 1, "Nice Dosa": 1, "Veg Dosa": 1,
    "Kal Dosa": 1, "Parotta": 2, "Medu Vada": 1, "Masala Vada": 1,
    "Veg Samosa": 1, "Gulab Jamun": 1, "Idly Upma": 2,
}
# existing aliased dishes -> per-person qty for menu bundles
EXISTING_SERVE = {
    "Dosa": ("Nos", 1), "Veg Mushroom Biriyani": ("Kilogram", 0.2),
    "Chapathi": ("Nos", 2), "Rice": ("Kilogram", 0.2), "Rava upma": ("Kilogram", 0.15),
    "Tamarind Rice": ("Kilogram", 0.2), "Lemon Rice": ("Kilogram", 0.2),
    "Coconut Rice": ("Kilogram", 0.2), "Tomato Rice": ("Kilogram", 0.2),
    "Mint rice": ("Kilogram", 0.2), "Veg Pulav": ("Kilogram", 0.2),
    "Set Dosa": ("Nos", 2), "Podi Dosa": ("Nos", 1), "Onion Dosa": ("Nos", 1),
    "Idly": ("Nos", 2), "Poori": ("Nos", 2), "Mint Chutney": ("Litre", 0.03),
    "Peanut Chutney": ("Litre", 0.03), "Apple Juice": ("Litre", 0.2),
}
# raw items used directly in menus -> per-person qty
RAW_SERVE = {"Curd": 0.05, "Appalam": 1, "Rice Vadagam": 1, "Banana": 1,
             "Mango Pickle": 15, "Lemon Pickle": 15, "Ginger Pickle": 15,
             "Gongura Pickle": 15, "Mixed Pickle": 15, "Veg Puffs": 1}

UOM_MAP = {"Kg": "Kilogram", "Gram": "Gram", "Litre": "Litre",
           "ml": "Millilitre", "Nos": "Nos", "Packet": "Packet"}

report = {"created_items": [], "created_dishes": [], "created_boms": [],
          "created_menus": [], "skipped": [], "warnings": []}


def kebab(name):
    return re.sub(r"-+", "-", re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-"))


def load():
    wb = openpyxl.load_workbook(TEMPLATE, data_only=True)
    raw = [[c.value for c in r] for r in wb["RAW MATERIALS"].iter_rows(min_row=2) if r[1].value]
    dishes = [[c.value for c in r] for r in wb["DISHES"].iter_rows(min_row=2) if r[1].value]
    recipes = [[c.value for c in r] for r in wb["RECIPES"].iter_rows(min_row=2) if r[0].value]
    menus = [[c.value for c in r] for r in wb["MENUS"].iter_rows(min_row=2) if r[0].value]
    return raw, dishes, recipes, menus


def item_map():
    """item_name (lower) -> (item_code, stock_uom, item_group)

    item_name is NOT unique (DISH-Rice and RM-Rice share 'Rice'), so when
    duplicates exist the LAST one wins per group preference: Dish/Menu/Consumable
    beat Raw Material here, while resolve_raw prefers Raw Material explicitly.
    """
    out = {}
    pref = {"Raw Material": 0, "Consumable": 0, "Dish": 1, "Menu": 1}
    for i in frappe.get_all("Item", fields=["name", "item_name", "stock_uom", "item_group"]):
        key = i.item_name.strip().lower()
        if key not in out or pref.get(i.item_group, 0) >= pref.get(out[key][2], 0):
            out[key] = (i.name, i.stock_uom, i.item_group)
    return out


def item_code_by_name(name, group):
    """Find item_code for an item_name restricted to a group."""
    rows = frappe.get_all(
        "Item",
        filters={"item_name": name, "item_group": group},
        fields=["name", "stock_uom"],
    )
    return (rows[0].name, rows[0].stock_uom) if rows else (None, None)


def create_item(code, name, group, uom, is_stock=1):
    if frappe.db.exists("Item", code):
        return code
    doc = frappe.get_doc({
        "doctype": "Item", "item_code": code, "item_name": name,
        "item_group": group, "stock_uom": uom, "is_stock_item": is_stock,
    })
    doc.insert()
    return doc.name


def resolve_raw(name, uom_hint, group, items, to_create):
    """Return (item_code, stock_uom) for a template raw-material name."""
    alias = ING_ALIAS.get(name) or name
    for grp in ("Raw Material", "Consumable"):
        code, suom = item_code_by_name(alias.strip().title(), grp)
        if code:
            return code, suom
    # fall back: any group match (exact item_name, case-insensitive via map)
    key = alias.strip().lower()
    if key in items:
        code, suom, _ = items[key]
        return code, suom
    code = "RM-" + kebab(name.title())
    to_create[key] = (code, name.strip().title(), group, UOM_MAP.get(uom_hint, "Kilogram"))
    return code, UOM_MAP.get(uom_hint, "Kilogram")


def conv_qty(qty, from_uom, to_uom, ctx):
    f = CONV.get((from_uom, to_uom))
    if f is None:
        report["warnings"].append(f"No UOM conversion {from_uom}->{to_uom} ({ctx}); kept qty")
        return qty
    return round(qty * f, 4)


def dish_uom_qty(name, cat):
    if name in NOS_SERVE:
        return "Nos", NOS_SERVE[name]
    if cat in LITRE_SERVE:
        return "Litre", LITRE_SERVE[cat]
    if cat == "Dessert":
        return ("Litre", 0.15) if name == "Custard" else ("Nos", 1)
    return "Kilogram", KG_SERVE.get(cat, 0.1)


@frappe.whitelist()
def run():
    raw, dishes, recipes, menus = load()
    items = item_map()
    existing_boms = {b.item for b in frappe.get_all(
        "BOM", filters={"docstatus": 1, "is_active": 1}, fields=["item"])}
    company = frappe.defaults.get_global_default("company") or \
        frappe.db.get_single_value("Global Defaults", "default_company")

    # ---- 1. raw materials -------------------------------------------------
    to_create = {}
    for _, name, uom, group, src, _ in raw:
        resolve_raw(name, uom, group, items, to_create)
    for key, (code, name, group, uom) in to_create.items():
        create_item(code, name, group, uom)
        report["created_items"].append(code)
        items[key] = (code, uom, group)

    # ---- 2. dishes --------------------------------------------------------
    dish_code = {}   # template dish -> (item_code, stock_uom, serve_qty)
    dish_cat = {}
    for _, name, cat, _uom, _serve, _src, _rem in dishes:
        dish_cat[name] = cat
        alias = DISH_ALIAS.get(name)
        if alias:
            acode, asuom = item_code_by_name(alias, "Dish")
            if acode:
                dish_code[name] = (acode, asuom, EXISTING_SERVE.get(alias, (asuom, 1))[1])
                continue
        if name.strip().lower() in items and items[name.strip().lower()][2] in ("Dish", "Menu"):
            code, suom, _ = items[name.strip().lower()]
            dish_code[name] = (code, suom, 1)
            continue
        suom, sqty = dish_uom_qty(name, cat)
        code = "DISH-" + kebab(name)
        create_item(code, name, "Dish", suom)
        report["created_dishes"].append(code)
        items[name.strip().lower()] = (code, suom, "Dish")
        dish_code[name] = (code, suom, sqty)

    # ---- 3. recipes (BOMs) -------------------------------------------------
    bom_lines = {}
    for dish, ing, qty, uom, _ in recipes:
        bom_lines.setdefault(dish, []).append((ing, flt(qty), uom))

    for dish, lines in bom_lines.items():
        if dish not in dish_code:
            report["warnings"].append(f"Recipe for unknown dish: {dish}")
            continue
        code, suom, serve_qty = dish_code[dish]
        if code in existing_boms:
            report["skipped"].append(f"BOM exists: {code}")
            continue
        bom_items = []
        for ing, qty, uom in lines:
            rcode, ruom = resolve_raw(ing, uom, "Raw Material", items, {})
            bom_items.append({
                "item_code": rcode,
                "qty": conv_qty(qty, uom, ruom, f"{dish}/{ing}"),
            })
        doc = frappe.get_doc({
            "doctype": "BOM", "item": code, "quantity": serve_qty,
            "company": company, "is_active": 1, "items": bom_items,
        })
        doc.insert()
        doc.submit()
        report["created_boms"].append(doc.name)

    # ---- 4. menus (Product Bundles) ---------------------------------------
    menu_items = {}
    for menu, _day, _date, _ses, item, ityp, _qty, _rem in menus:
        menu_items.setdefault(menu, []).append((item, ityp))

    for menu, lines in menu_items.items():
        code = "MENU-" + kebab(menu)
        if code in {i[0] for i in items.values()}:
            report["skipped"].append(f"Menu exists: {code}")
            continue
        create_item(code, menu, "Menu", "Nos", is_stock=0)
        bundle_items = []
        for item, ityp in lines:
            if ityp == "Dish":
                if item not in dish_code:
                    report["warnings"].append(f"Menu {menu}: unknown dish {item}")
                    continue
                icode, _suom, sqty = dish_code[item]
                bundle_items.append({"item_code": icode, "qty": sqty})
            else:
                icode, iuom = resolve_raw(item, "Nos", "Raw Material", items, {})
                bundle_items.append({"item_code": icode, "qty": RAW_SERVE.get(item, 1)})
        bundle = frappe.get_doc({
            "doctype": "Product Bundle", "new_item_code": code, "items": bundle_items,
        })
        bundle.insert()
        report["created_menus"].append(code)

    frappe.db.commit()
    return report


@frappe.whitelist()
def fix_conflicts():
    """Repair dishes whose names collide with raw-material item_names.

    First run wrongly resolved Milk/Boost/Horlicks/Hot Chocolate/White Rice
    to RM-* items, creating BOMs on raw materials and RM-Rice bundle lines.
    """
    out = {"deleted_boms": [], "created": [], "fixed_bundle_lines": 0}

    # 1. remove BOMs wrongly created on raw materials.
    #    ERPNext auto-set bom_no on BOM Item lines using those items
    #    (sub-assembly link) - clear the refs so cancel is allowed.
    bad_items = ["RM-Milk", "RM-Rice", "RM-Boost", "RM-Horlicks", "RM-Hot-Chocolate"]
    bad_boms = [b.name for b in frappe.get_all(
        "BOM", filters={"item": ["in", bad_items]}, fields=["name"])]
    if bad_boms:
        frappe.db.sql(
            "UPDATE `tabBOM Item` SET bom_no = NULL WHERE bom_no IN ({})".format(
                ", ".join(["%s"] * len(bad_boms))),
            tuple(bad_boms),
        )
    for name in bad_boms:
        doc = frappe.get_doc("BOM", name)
        if doc.docstatus == 1:
            doc.cancel()
        frappe.delete_doc("BOM", name, force=True)
        out["deleted_boms"].append(name)

    # 2. create the 4 missing beverage dishes + recipes (Litre, 0.2 L/serve)
    company = frappe.defaults.get_global_default("company") or \
        frappe.db.get_single_value("Global Defaults", "default_company")
    drink_recipes = {
        "Milk": [("RM-Milk", 200), ("RM-Sugar", 15)],
        "Boost": [("RM-Milk", 200), ("RM-Boost", 10), ("RM-Sugar", 5)],
        "Horlicks": [("RM-Milk", 200), ("RM-Horlicks", 10), ("RM-Sugar", 5)],
        "Hot Chocolate": [("RM-Milk", 200), ("RM-Coco-Powder", 8), ("RM-Sugar", 15)],
    }
    for name, lines in drink_recipes.items():
        code = create_item("DISH-" + kebab(name), name, "Dish", "Litre")
        doc = frappe.get_doc({
            "doctype": "BOM", "item": code, "quantity": 0.2,
            "company": company, "is_active": 1,
            "items": [{"item_code": i, "qty": q} for i, q in lines],
        })
        doc.insert()
        doc.submit()
        out["created"].append((code, doc.name))

    # 3. lunch menus: RM-Rice line should be the White Rice dish -> DISH-Rice
    for pbi in frappe.get_all("Product Bundle Item", filters={"item_code": "RM-Rice"}, fields=["name"]):
        frappe.db.set_value("Product Bundle Item", pbi.name, "item_code", "DISH-Rice")
        out["fixed_bundle_lines"] += 1

    frappe.db.commit()
    return out


@frappe.whitelist()
def add_stock(item_code, qty, warehouse, rate=10):
    """Quick Material Receipt for testing - puts stock into a warehouse."""
    se = frappe.get_doc({
        "doctype": "Stock Entry",
        "stock_entry_type": "Material Receipt",
        "items": [{"item_code": item_code, "qty": flt(qty),
                   "t_warehouse": warehouse, "basic_rate": flt(rate)}],
    })
    se.insert()
    se.submit()
    return {"name": se.name}


DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
DAY_DATES = {"Monday": "16-11-2026", "Tuesday": "17-11-2026", "Wednesday": "18-11-2026",
             "Thursday": "19-11-2026", "Friday": "20-11-2026", "Saturday": "21-11-2026",
             "Sunday": "22-11-2026"}


@frappe.whitelist()
def rename_menus_to_numbered():
    """Replace MENU-{Day}-{Session} with MENU-{Session}-{N} (Mon=1..Sun=7).

    Day+date is kept in the menu item description so the weekly cycle is clear.
    """
    out = {"renamed": [], "deleted": []}
    old = [b.new_item_code for b in frappe.get_all(
        "Product Bundle", filters={"new_item_code": ["like", "MENU-%"]}, fields=["new_item_code"])]
    for code in old:
        parts = code[5:].split("-")  # e.g. Monday-Lunch
        day = parts[0]
        if day not in DAY_ORDER:
            continue  # keep MENU-Apple-Juice and combos untouched
        session = "-".join(parts[1:])
        n = DAY_ORDER.index(day) + 1
        new_code = f"MENU-{session}-{n}"
        new_name = f"{session.replace('-', ' ')} {n}"

        bundle = frappe.get_doc("Product Bundle", code)
        lines = [{"item_code": i.item_code, "qty": i.qty} for i in bundle.items]
        create_item(new_code, new_name, "Menu", "Nos", is_stock=0)
        frappe.db.set_value("Item", new_code, "description",
                            f"{day} ({DAY_DATES[day]}) - weekly cycle menu #{n}")
        nb = frappe.get_doc({"doctype": "Product Bundle",
                             "new_item_code": new_code, "items": lines,
                             "description": f"{day} ({DAY_DATES[day]})"})
        nb.insert()
        out["renamed"].append((code, new_code))
        frappe.delete_doc("Product Bundle", code, force=True)
        frappe.delete_doc("Item", code, force=True)
        out["deleted"].append(code)
    frappe.db.commit()
    return out


@frappe.whitelist()
def audit():
    """Compare template (raw/dishes/recipes/menus) against site data."""
    raw, dishes, recipes, menus = load()
    items = item_map()
    item_names = {i.item_name.strip().lower() for i in frappe.get_all("Item", fields=["item_name"])}
    item_groups = {i.name: i.item_group for i in frappe.get_all("Item", fields=["name", "item_group"])}
    bom_items = {b.item for b in frappe.get_all(
        "BOM", filters={"docstatus": 1, "is_active": 1}, fields=["item"])}
    bundles = {b.name for b in frappe.get_all("Product Bundle", fields=["name"])}
    bundle_lines = {}
    for l in frappe.get_all("Product Bundle Item", fields=["parent", "item_code"]):
        bundle_lines.setdefault(l.parent, []).append(l.item_code)

    out = {"missing_raw": [], "missing_dishes": [], "dishes_no_bom": [],
           "missing_menus": [], "menu_line_diff": [], "unused_template_raws": []}

    # raw materials: resolvable via alias -> raw/consumable group, or exact name
    for _, name, uom, group, src, _ in raw:
        alias = ING_ALIAS.get(name) or name
        found = False
        for grp in ("Raw Material", "Consumable"):
            code, _u = item_code_by_name(alias.strip().title(), grp)
            if code:
                found = True
                break
        if not found and alias.strip().lower() in item_names:
            found = True
        if not found and ("RM-" + kebab(name.title())) in item_groups:
            found = True
        if not found:
            out["missing_raw"].append(name)

    # dishes: alias -> Dish group, or DISH-code / dish-group name match
    for _, name, cat, _u, _s, _src, _r in dishes:
        code = None
        alias = DISH_ALIAS.get(name)
        if alias:
            code, _u = item_code_by_name(alias, "Dish")
        if not code:
            code, _u = item_code_by_name(name, "Dish")
        if not code and ("DISH-" + kebab(name)) in item_groups:
            code = "DISH-" + kebab(name)
        if not code:
            out["missing_dishes"].append(name)
        elif code not in bom_items:
            out["dishes_no_bom"].append((name, code))

    # menus: expect MENU-{Session}-{N}
    expected = {}
    for menu, day, _date, ses, item, ityp, _q, _r in menus:
        n = DAY_ORDER.index(day) + 1
        code = f"MENU-{ses.replace(' ', '-')}-{n}"
        expected.setdefault(code, []).append((item, ityp))
    for code, lines in expected.items():
        if code not in bundles:
            out["missing_menus"].append(code)
            continue
        actual = bundle_lines.get(code, [])
        if len(actual) != len(lines):
            out["menu_line_diff"].append((code, len(lines), len(actual)))

    out["counts"] = {"raw_template": len(raw), "dishes_template": len(dishes),
                     "menus_expected": len(expected)}
    return out


@frappe.whitelist()
def attach_images():
    """Attach images to items from the IMAGES sheet.

    Row format: item code OR item name | image URL (http/https) or absolute
    file path on this server. Creates a File attached to the Item image field.
    Not run by default - fill the sheet first, then execute this method.
    """
    import os
    import requests

    wb = openpyxl.load_workbook(TEMPLATE, data_only=True)
    if "IMAGES" not in wb.sheetnames:
        return {"attached": [], "failed": [("all", "no IMAGES sheet")]}

    out = {"attached": [], "failed": []}
    for row in wb["IMAGES"].iter_rows(min_row=2, values_only=True):
        item_ref, src = (str(row[0] or "").strip(), str(row[1] or "").strip())
        if not item_ref or not src:
            continue

        item_code = item_ref if frappe.db.exists("Item", item_ref) else \
            frappe.db.get_value("Item", {"item_name": item_ref}, "name")
        if not item_code:
            out["failed"].append((item_ref, "item not found"))
            continue

        try:
            if src.startswith(("http://", "https://")):
                resp = requests.get(src, timeout=10,
                                    headers={"User-Agent": "delite-catering/1.0"})
                if resp.status_code != 200:
                    out["failed"].append((item_ref, f"HTTP {resp.status_code}"))
                    continue
                content = resp.content
                fname = os.path.basename(src.split("?")[0]) or f"{item_code}.jpg"
            elif os.path.exists(src):
                with open(src, "rb") as fh:
                    content = fh.read()
                fname = os.path.basename(src)
            else:
                out["failed"].append((item_ref, "not a URL and file not found"))
                continue

            fdoc = frappe.get_doc({
                "doctype": "File", "file_name": fname, "content": content,
                "attached_to_doctype": "Item", "attached_to_name": item_code,
                "attached_to_field": "image", "is_private": 0,
            })
            fdoc.save(ignore_permissions=True)
            frappe.db.set_value("Item", item_code, "image", fdoc.file_url)
            out["attached"].append((item_code, fdoc.file_url))
        except Exception as e:  # noqa: BLE001
            out["failed"].append((item_ref, str(e)[:120]))

    frappe.db.commit()
    return out


TEST_DOCTYPES_ORDER = [
    "Sales Invoice", "Delivery Note", "Payment Entry", "Stock Entry",
    "Job Card", "Work Order", "Purchase Receipt", "Purchase Invoice",
    "Purchase Order", "Material Request", "Production Plan",
    "Stock Reconciliation", "Journal Entry", "Delite Order Schedule",
    "Sales Order",
]


@frappe.whitelist()
def cleanup_test_docs():
    """Cancel + delete test transactions created by Administrator / groupteampro.com.

    Master data (Item, BOM, Product Bundle, Item Group, UOM, Warehouse,
    Customer, Supplier, Company) is untouched.
    """
    owners = ["Administrator"]
    owners += [u.name for u in frappe.get_all(
        "User", filters={"name": ["like", "%groupteampro.com"]}, fields=["name"])]

    out = {"cancelled": [], "deleted": [], "failed": []}
    for dt in TEST_DOCTYPES_ORDER:
        if not frappe.db.table_exists(dt):
            continue
        for row in frappe.get_all(dt, filters={"owner": ["in", owners]},
                                  fields=["name", "docstatus"]):
            try:
                if row.docstatus == 1:
                    doc = frappe.get_doc(dt, row.name)
                    doc.cancel()
                    out["cancelled"].append(row.name)
                frappe.delete_doc(dt, row.name, force=True)
                out["deleted"].append(row.name)
                frappe.db.commit()  # keep progress; a later failure only loses this doc's work
            except Exception as e:  # noqa: BLE001
                frappe.db.rollback()
                out["failed"].append((row.name, str(e)[:150]))

    frappe.db.commit()
    return out


# tables purged wholesale by purge_test_docs (test data only)
PURGE_TABLES = [
    "tabPOS Closing Entry", "tabPOS Closing Entry Detail",
    "tabPOS Opening Entry", "tabPOS Opening Entry Detail",
    "tabPOS Invoice", "tabPOS Invoice Item",
    "tabPayment Entry", "tabPayment Entry Reference", "tabPayment Entry Deduction",
    "tabPayment Ledger Entry",
    "tabSales Invoice", "tabSales Invoice Item", "tabSales Invoice Advance",
    "tabSales Invoice Timesheet", "tabSales Invoice Payment",
    "tabDelivery Note", "tabDelivery Note Item", "tabDelivery Trip",
    "tabStock Entry", "tabStock Entry Detail",
    "tabJob Card", "tabJob Card Item", "tabJob Card Time Log",
    "tabWork Order", "tabWork Order Item",
    "tabPurchase Receipt", "tabPurchase Receipt Item",
    "tabPurchase Invoice", "tabPurchase Invoice Item", "tabPurchase Invoice Advance",
    "tabPurchase Order", "tabPurchase Order Item", "tabPurchase Order Item Supplied",
    "tabMaterial Request", "tabMaterial Request Item",
    "tabProduction Plan", "tabProduction Plan Item", "tabProduction Plan Sales Order",
    "tabProduction Plan Material Request", "tabProduction Plan Sub Assembly Item",
    "tabStock Reconciliation", "tabStock Reconciliation Item",
    "tabJournal Entry", "tabJournal Entry Account",
    "tabRepost Item Valuation", "tabStock Reservation Entry",
    "tabSerial and Batch Bundle", "tabSerial and Batch Entry",
    "tabSerial No", "tabBatch",
    "tabDelite Order Schedule",
    "tabSales Order", "tabSales Order Item", "tabPayment Schedule",
    "tabBin", "tabStock Ledger Entry",
]
VOUCHER_TYPES = (
    "Sales Invoice", "POS Invoice", "Delivery Note", "Stock Entry",
    "Purchase Receipt", "Purchase Invoice", "Stock Reconciliation",
    "Journal Entry", "Payment Entry", "Sales Order", "Purchase Order",
)


@frappe.whitelist()
def purge_test_docs():
    """Hard-delete ALL test transaction rows (SQL level).

    Needed because submitted stock docs can't be cancelled once downstream
    consumption exists. Masters (Item/BOM/Bundle/Warehouse/Customer/etc.)
    are untouched. GL/SLE rows restricted to our voucher types.
    """
    out = {"deleted_rows": {}, "gl_sle_deleted": 0, "errors": []}
    tables = {t[0] for t in frappe.db.sql("SHOW TABLES")}

    voucher_in = ", ".join(["%s"] * len(VOUCHER_TYPES))
    for t in PURGE_TABLES:
        if t not in tables:
            continue
        try:
            if t == "tabStock Ledger Entry":
                n = frappe.db.sql(
                    f"SELECT COUNT(*) FROM `{t}` WHERE voucher_type IN ({voucher_in})",
                    VOUCHER_TYPES)[0][0]
                frappe.db.sql(
                    f"DELETE FROM `{t}` WHERE voucher_type IN ({voucher_in})",
                    VOUCHER_TYPES)
            else:
                n = frappe.db.sql(f"SELECT COUNT(*) FROM `{t}`")[0][0]
                frappe.db.sql(f"DELETE FROM `{t}`")
            out["deleted_rows"][t] = n
        except Exception as e:  # noqa: BLE001
            out["errors"].append((t, str(e)[:150]))

    if "tabGL Entry" in tables:
        try:
            frappe.db.sql(
                f"DELETE FROM `tabGL Entry` WHERE voucher_type IN ({voucher_in})",
                VOUCHER_TYPES)
        except Exception as e:  # noqa: BLE001
            out["errors"].append(("tabGL Entry", str(e)[:150]))

    frappe.db.commit()
    return out


@frappe.whitelist()
def delete_docs(docs):
    """Cancel + delete specific documents by name.

    docs: [{"doctype": ..., "name": ...}] or [{"dt": ..., "dn": ...}]
    Falls back to row-level purge (doc + child rows + SLE/GL) when normal
    cancel/delete is blocked by links.
    """
    if isinstance(docs, str):
        docs = frappe.parse_json(docs)
    out = {"deleted": [], "purged": [], "failed": []}
    for d in docs:
        dt, dn = d.get("doctype") or d.get("dt"), d.get("name") or d.get("dn")
        if not (dt and dn) or not frappe.db.exists(dt, dn):
            out["failed"].append((dn or dt, "not found"))
            continue
        try:
            doc = frappe.get_doc(dt, dn)
            if doc.docstatus == 1:
                doc.cancel()
            frappe.delete_doc(dt, dn, force=True)
            frappe.db.commit()
            out["deleted"].append(dn)
        except Exception:
            frappe.db.rollback()
            try:
                meta = frappe.get_meta(dt)
                frappe.db.sql("DELETE FROM `tabGL Entry` WHERE voucher_no = %s", dn)
                frappe.db.sql("DELETE FROM `tabStock Ledger Entry` WHERE voucher_no = %s", dn)
                for cf in meta.get_table_fields():
                    frappe.db.sql(f"DELETE FROM `tab{cf.options}` WHERE parent = %s", dn)
                frappe.db.sql(f"DELETE FROM `tab{dt}` WHERE name = %s", dn)
                frappe.db.commit()
                out["purged"].append(dn)
            except Exception as e:  # noqa: BLE001
                frappe.db.rollback()
                out["failed"].append((dn, str(e)[:150]))
    return out


# ------------------------------------------------------------------
# CKV store stock take (10/12/2026) -> "Mehta Stock Details" warehouse
# ------------------------------------------------------------------

CKV_WAREHOUSE = "Mehta Stock Details"
CKV_POSTING_DATE = "2026-12-10"

# sheet items missing on the site: code -> (item_name, stock_uom)
CKV_NEW_ITEMS = {
    "RM-Basmati-Cut-Rice": ("Basmati Cut Rice", "Kilogram"),
    "RM-White-Sesame": ("White Sesame", "Kilogram"),
    "RM-Egg-Curry-Masala": ("Egg Curry Masala", "Gram"),
    "RM-Gulab-Jamun-Mix": ("Gulab Jamun Mix", "Gram"),
}

# CKV sheet rows: (item_code, sheet_uom, sheet_qty, rate per sheet uom)
# sheet_uom G### = a packet of ### grams
# CKV_STOCK_V1 = first stock take (earlier batch already in the warehouse)
CKV_STOCK_V1 = [
    ("RM-Boiled-Rice", "KG", 2106, 68),
    ("RM-Idly-Rice", "KG", 832, 40),
    ("RM-Rice-Raw", "KG", 581, 41),            # PONGAL RICE
    ("RM-Basmati-Rice", "KG", 168.3, 200),     # BASMATHI RICE
    ("RM-Basmati-Cut-Rice", "KG", 576, 77),    # BASMATHI CUT RICE
    ("RM-Toor-Dhall", "KG", 35.5, 132),
    ("RM-Moong-Dhall", "KG", 19, 120),
    ("RM-Channa-Dhall", "KG", 19, 108),        # BENGAL GRAM DAL
    ("RM-Urid-Dhall", "KG", 41, 140),
    ("RM-Fried-Gram-Dhall", "KG", 4.5, 125),   # DRIED GRAM DAL
    ("RM-Salt-Powder", "KG", 15, 11),          # POWDER SALT
    ("RM-Rock-Salt", "KG", 0, 11),
    ("RM-Tamarind", "KG", 13, 108),
    ("RM-Jaggery", "KG", 1.5, 75),
    ("RM-Atta", "KG", 4, 50),
    ("RM-Maida", "KG", 68, 32),
    ("RM-Black-Chenna", "KG", 8.5, 98),
    ("RM-White-Chenna", "KG", 0, 98),
    ("RM-Green-Peas", "KG", 3.3, 68),
    ("RM-White-Peas", "KG", 6, 68),
    ("RM-Green-Moong-Whole", "KG", 5.7, 112),  # GREEN MOONG HOLE
    ("RM-White-Karamani", "KG", 1.7, 108),
    ("RM-Sugar", "KG", 5, 64),
    ("RM-Besan-Flour", "KG", 0.5, 125),
    ("RM-Rice-Flour", "KG", 0.5, 75),
    ("RM-Corn-Flour", "KG", 1.5, 72),
    ("RM-Oil", "LIT", 20, 180),                # SUNLAND OIL
    ("RM-Coconut-Oil", "LIT", 0, 295),
    ("RM-Gingely-Oil", "LIT", 0, 295),         # GINJILLY OIL
    ("RM-Mustard-Seeds", "KG", 2, 115),
    ("RM-Methi-Seeds", "KG", 0.8, 104),        # METHI SEED
    ("RM-Sombu-Fennel", "KG", 1.1, 220),       # ANI SEED
    ("RM-Jeera-Cumin", "KG", 0.5, 295),        # CUMIN SEED
    ("RM-Black-Pepper", "KG", 2.6, 895),       # BLACK PEPPER WHOLE
    ("RM-Coriander-Seeds", "KG", 1, 220),      # CORIENDER SEED WHOLE
    ("RM-Dry-Chilli", "KG", 0, 295),           # DRIED CHILLY
    ("RM-Roasted-Peanut", "KG", 1, 188),
    ("RM-Rava", "KG", 8, 68),                  # SOOJI RAVA
    ("RM-Cardamom", "KG", 0, 0),
    ("RM-Cinnamon", "KG", 0.6, 295),           # CHINNAMAN STICK
    ("RM-Clove", "KG", 0, 0),                  # CLOVES
    ("RM-Star-Aniseed", "KG", 0, 585),         # STAR ANI SEED
    ("RM-Marati-Mokku", "KG", 0.4, 695),
    ("RM-Kasturi-Methi", "PKT", 0, 25),
    ("RM-Cashew", "KG", 0, 880),               # CASHEW SPLIT
    ("RM-Cashew-Powder", "KG", 0.35, 420),
    ("RM-Sunda-Vathal", "KG", 1.2, 295),
    ("RM-Manathakkali-Vathal", "KG", 1.5, 335),
    ("RM-Ghee", "LIT", 0, 895),
    ("RM-Thalippu-Vadagam", "KG", 0.4, 125),   # THALIPU VADAKAM
    ("RM-Tomato-Sauce", "NOS", 2, 52),
    ("RM-Kalpasi", "KG", 0.3, 695),
    ("RM-White-Sesame", "KG", 1.2, 245),
    ("RM-Chilli-Powder", "G500", 44, 170),
    ("RM-Coriander-Powder", "G500", 50, 150),
    ("RM-Turmeric-Powder", "G500", 45, 155),
    ("RM-Sambar-Masala", "G50", 26, 20),       # SAMBAR POWDER
    ("RM-Rasam-Masala", "G50", 43, 20),        # RASAM POWDER
    ("RM-Garam-Masala-Powder", "G50", 60, 24.5),
    ("RM-Chicken-Masala-Powder", "G50", 65, 18.5),
    ("RM-L-G-Katti", "G50", 85, 65),           # ASAFOETIDA BLOCK
    ("RM-L-G-Powder", "G50", 40, 79),          # ASAFOETIDIA POWDER
    ("RM-Idly-Podi", "G50", 60, 16),
    ("RM-biryani-masala", "G50", 14, 29),      # BIRIYANI MASALA
    ("RM-Channa-Masala", "G50", 34, 20),       # CHENNA MASALA
    ("RM-Egg-Curry-Masala", "G20", 26, 10),
    ("RM-Gulab-Jamun-Mix", "G175", 10, 110),
    ("RM-Soya-Sauce", "NOS", 8, 52),
    ("RM-Chilly-Sauce", "NOS", 1, 45),
    ("RM-Rice-Sevai", "KG", 11, 165),
    ("RM-Vermicelli-Kg-S", "G200", 5, 23),     # VERMICELLI
    ("RM-Red-Rajma", "KG", 0.5, 115),
    ("RM-Motchai", "KG", 0, 112),
    ("RM-Meal-Maker", "KG", 0, 108),
]

# CKV_STOCK = latest stock take (new arrivals, some at revised rates)
CKV_STOCK = [
    ("RM-Boiled-Rice", "KG", 0, 68),
    ("RM-Idly-Rice", "KG", 0, 40),
    ("RM-Rice-Raw", "KG", 0, 41),              # PONGAL RICE
    ("RM-Basmati-Rice", "KG", 0, 97),          # BASMATHI RICE
    ("RM-Basmati-Cut-Rice", "KG", 0, 77),      # BASMATHI CUT RICE
    ("RM-Toor-Dhall", "KG", 200, 132),
    ("RM-Moong-Dhall", "KG", 150, 125),
    ("RM-Channa-Dhall", "KG", 40, 108),        # BENGAL GRAM DAL
    ("RM-Urid-Dhall", "KG", 180, 140),
    ("RM-Fried-Gram-Dhall", "KG", 120, 125),   # DRIED GRAM DAL
    ("RM-Salt-Powder", "KG", 50, 11),          # POWDER SALT
    ("RM-Rock-Salt", "KG", 75, 11),
    ("RM-Tamarind", "KG", 20, 108),
    ("RM-Jaggery", "KG", 10, 75),
    ("RM-Atta", "KG", 270, 50),
    ("RM-Maida", "KG", 120, 52),
    ("RM-Black-Chenna", "KG", 12, 98),
    ("RM-White-Chenna", "KG", 20, 98),
    ("RM-Green-Peas", "KG", 10, 68),
    ("RM-White-Peas", "KG", 10, 68),
    ("RM-Green-Moong-Whole", "KG", 5, 118),    # GREEN MOONG HOLE
    ("RM-White-Karamani", "KG", 5, 108),
    ("RM-Sugar", "KG", 5, 64),
    ("RM-Besan-Flour", "KG", 3, 98),
    ("RM-Rice-Flour", "KG", 3, 58),
    ("RM-Corn-Flour", "KG", 2, 75),
    ("RM-Oil", "LIT", 420, 180),               # SUNLAND OIL
    ("RM-Coconut-Oil", "LIT", 5, 295),
    ("RM-Gingely-Oil", "LIT", 3, 295),         # GINJILLY OIL
    ("RM-Mustard-Seeds", "KG", 5, 118),
    ("RM-Methi-Seeds", "KG", 4, 108),          # METHI SEED
    ("RM-Sombu-Fennel", "KG", 3, 220),         # ANI SEED
    ("RM-Jeera-Cumin", "KG", 6, 295),          # CUMIN SEED
    ("RM-Black-Pepper", "KG", 2, 895),         # BLACK PEPPER WHOLE
    ("RM-Coriander-Seeds", "KG", 6, 220),      # CORIENDER SEED WHOLE
    ("RM-Dry-Chilli", "KG", 0, 295),           # DRIED CHILLY
    ("RM-Roasted-Peanut", "KG", 2, 188),
    ("RM-Rava", "KG", 15, 72),                 # SOOJI RAVA
    ("RM-Cardamom", "KG", 0.3, 3490),
    ("RM-Cinnamon", "KG", 1.5, 295),           # CHINNAMAN STICK
    ("RM-Clove", "KG", 0.4, 1250),             # CLOVES
    ("RM-Star-Aniseed", "KG", 0.3, 545),       # STAR ANI SEED
    ("RM-Marati-Mokku", "KG", 0.5, 695),
    ("RM-Kasturi-Methi", "PKT", 5, 25),
    ("RM-Cashew", "KG", 2, 880),               # CASHEW SPLIT
    ("RM-Cashew-Powder", "KG", 5, 420),
    ("RM-Sunda-Vathal", "KG", 0, 295),
    ("RM-Manathakkali-Vathal", "KG", 0, 335),
    ("RM-Ghee", "LIT", 2, 895),
    ("RM-Thalippu-Vadagam", "KG", 1, 128),     # THALIP VADAKAM
    ("RM-Tomato-Sauce", "NOS", 0, 72),
    ("RM-Kalpasi", "KG", 0, 695),
    ("RM-White-Sesame", "KG", 0, 245),
    ("RM-Chilli-Powder", "G500", 0, 170),
    ("RM-Coriander-Powder", "G500", 0, 150),
    ("RM-Turmeric-Powder", "G400", 0, 155),
    ("RM-Sambar-Masala", "G50", 0, 20),        # SAMBAR POWDER
    ("RM-Rasam-Masala", "G50", 0, 26),         # RASAM POWDER
    ("RM-Garam-Masala-Powder", "G50", 0, 24.5),
    ("RM-Chicken-Masala-Powder", "G50", 0, 18.5),
    ("RM-L-G-Katti", "G50", 0, 65),            # ASAFOETIDA BLOCK
    ("RM-L-G-Powder", "G50", 0, 70),           # ASAFOETIDA POWDER
    ("RM-Idly-Podi", "G50", 0, 16),
    ("RM-biryani-masala", "G50", 0, 29),       # BIRIYANI MASALA
    ("RM-Channa-Masala", "G50", 0, 20),        # CHENNA MASALA
    ("RM-Egg-Curry-Masala", "G20", 0, 10),
    ("RM-Gulab-Jamun-Mix", "G175", 0, 110),
    ("RM-Soya-Sauce", "NOS", 0, 52),
    ("RM-Chilly-Sauce", "NOS", 0, 45),
    ("RM-Rice-Sevai", "KG", 13, 165),
    ("RM-Vermicelli-Kg-S", "G200", 0, 23),     # VERMICELLI
    ("RM-Red-Rajma", "KG", 0, 115),
    ("RM-Motchai", "KG", 3, 112),
    ("RM-Meal-Maker", "KG", 2, 108),
]

# VEGETABLE STOCK CKV 10/12/2026 - separate arrivals batch
CKV_VEG_STOCK = [
    ("RM-Onion", "KG", 50, 48),
    ("RM-Tomato", "KG", 45, 20),
    ("RM-Coconut", "KG", 25, 58),              # whole nuts, ~0.5 kg each
    ("RM-Carrot", "KG", 4, 35),
    ("RM-Beans", "KG", 2, 40),
    ("RM-Coriander-Leaves-Malli", "KG", 2, 60),  # CORIENDER LEAFS
    ("RM-Mint-Leaves", "KG", 2, 40),           # ~50 g per bunch
    ("RM-Curry-Leaves", "KG", 1.5, 30),
    ("RM-Green-Chilli", "KG", 0, 0),
    ("RM-Drumstick", "KG", 2, 100),
    ("RM-Brinjal", "KG", 5, 25),
    ("RM-Raw-Mango", "KG", 1, 60),
    ("RM-Radish", "KG", 2, 25),                # RADDISH
    ("RM-Ginger", "KG", 3, 70),
    ("RM-Cucumber", "KG", 0, 0),
    ("RM-White-Pumpkin", "KG", 15, 20),
    ("RM-Avarai", "KG", 8, 60),                # FLAT BEANS
    ("RM-Chow-Chow", "KG", 20, 30),
    ("RM-Surakaai", "KG", 4, 20),              # BOTTLE GOURD
    ("RM-Capsicum", "KG", 1, 50),
    ("RM-Lemon", "KG", 5, 130),
    ("RM-Small-Onion", "KG", 2, 150),
    ("RM-Kovakkai", "KG", 40, 30),
    ("RM-Garlic", "KG", 5, 130),
]

# (sheet_uom, item stock_uom) -> qty multiplier; rate is divided by it
CKV_CONV = {
    ("KG", "Kilogram"): 1, ("KG", "Gram"): 1000,
    ("KG", "Nos"): 2, ("KG", "Bunch"): 20,
    ("LIT", "Litre"): 1, ("LIT", "Millilitre"): 1000, ("LIT", "Kilogram"): 1,
    ("NOS", "Nos"): 1, ("NOS", "Kilogram"): 0.15, ("NOS", "Litre"): 0.2,
    ("NOS", "Millilitre"): 200,
    ("PKT", "Packet"): 1, ("PKT", "Kilogram"): 0.5,
    ("G500", "Gram"): 500, ("G500", "Kilogram"): 0.5,
    ("G50", "Gram"): 50, ("G50", "Kilogram"): 0.05,
    ("G20", "Gram"): 20, ("G20", "Kilogram"): 0.02,
    ("G200", "Gram"): 200, ("G200", "Kilogram"): 0.2,
    ("G175", "Gram"): 175, ("G175", "Kilogram"): 0.175,
    ("G400", "Gram"): 400, ("G400", "Kilogram"): 0.4,
}


CKV_REMARKS = f"CKV STOCK 10/12/2026 - {CKV_WAREHOUSE}"


@frappe.whitelist()
def import_ckv_stock():
    """Sync the latest CKV sheet into "Mehta Stock Details" (batch 2).

    Cancels + reposts the receipt tagged with the base remarks, so
    re-runs replace this batch without touching earlier batches."""
    return _import_ckv(CKV_STOCK, CKV_REMARKS, "23:00:00")


@frappe.whitelist()
def import_ckv_stock_v1():
    """Sync the first CKV sheet as a separate earlier batch (batch 1).

    Its own remarks tag keeps it independent from batch 2; the earlier
    posting_time makes FIFO consume this batch's stock first."""
    return _import_ckv(CKV_STOCK_V1, CKV_REMARKS + " (batch 1)", "09:00:00")


@frappe.whitelist()
def import_ckv_veg_stock():
    """Sync the VEGETABLE STOCK CKV 10/12/2026 sheet as its own batch."""
    return _import_ckv(CKV_VEG_STOCK, "CKV VEGETABLE STOCK 10/12/2026 - "
                       + CKV_WAREHOUSE, "23:30:00")


def _import_ckv(rows, remarks, posting_time):
    out = {"warehouse": None, "created_items": [], "stock_entry": None,
           "cancelled": [], "received": [], "zero_qty": [], "skipped": []}

    company = frappe.defaults.get_global_default("company") or \
        frappe.db.get_single_value("Global Defaults", "default_company")

    # idempotent re-sync: cancel this batch's earlier receipt so re-runs
    # replace it instead of duplicating it
    for prev in frappe.get_all(
        "Stock Entry",
        filters={"remarks": remarks, "docstatus": 1},
        fields=["name"],
    ):
        frappe.get_doc("Stock Entry", prev.name).cancel()
        out["cancelled"].append(prev.name)

    # warehouse
    wh = frappe.db.get_value(
        "Warehouse", {"warehouse_name": CKV_WAREHOUSE, "company": company}, "name")
    if not wh:
        wh = frappe.get_doc({
            "doctype": "Warehouse", "warehouse_name": CKV_WAREHOUSE,
            "company": company,
            "parent_warehouse": frappe.db.get_value(
                "Warehouse", {"company": company, "is_group": 1}, "name"),
        }).insert().name
    out["warehouse"] = wh

    # missing items
    stock_uoms = {i.name: i.stock_uom for i in frappe.get_all(
        "Item", fields=["name", "stock_uom"])}
    for code, (name, uom) in CKV_NEW_ITEMS.items():
        if code not in stock_uoms:
            create_item(code, name, "Raw Material", uom)
            out["created_items"].append(code)
            stock_uoms[code] = uom

    # build receipt lines
    lines = []
    for code, sheet_uom, qty, rate in rows:
        suom = stock_uoms.get(code)
        if not suom:
            out["skipped"].append((code, "item not found"))
            continue
        if flt(qty) <= 0:
            out["zero_qty"].append(code)
            continue
        factor = CKV_CONV.get((sheet_uom, suom))
        if factor is None:
            out["skipped"].append((code, f"no conversion {sheet_uom}->{suom}"))
            continue
        lines.append({
            "item_code": code, "qty": flt(qty) * factor,
            "t_warehouse": wh, "basic_rate": flt(rate) / factor,
        })
        out["received"].append((code, flt(qty) * factor, suom))

    if lines:
        se = frappe.get_doc({
            "doctype": "Stock Entry", "stock_entry_type": "Material Receipt",
            "posting_date": CKV_POSTING_DATE, "posting_time": posting_time,
            "set_posting_time": 1,
            "company": company, "remarks": remarks,
            "items": lines,
        })
        se.insert()
        se.submit()
        out["stock_entry"] = se.name

    frappe.db.commit()
    return out


# ------------------------------------------------------------------
# CKV supplier master (commodity-based Supplier Groups)
# ------------------------------------------------------------------

# parent group -> [leaf groups]
CKV_SUPPLIER_GROUPS = {
    "Food & Beverage": [
        "Vegetables & Produce", "Dairy & Eggs", "Meat & Poultry",
        "Rice & Grains", "Grocery & Provisions", "Bakery & Confectionery",
        "Beverages", "Frozen & Desserts",
    ],
    "Non-Food": [
        "Disposables & Packaging", "Housekeeping & Cleaning",
        "Utilities & Fuel",
    ],
}

# (supplier_name, leaf supplier group) - grouped by commodity supplied
CKV_SUPPLIERS = [
    ("J.S Draders", "Grocery & Provisions"),           # PROVISION
    ("GMR Vegetables", "Vegetables & Produce"),
    ("Sri Sakthi Ganapathy", "Dairy & Eggs"),          # MILK
    ("Shivsankar Agencies", "Utilities & Fuel"),       # GAS
    ("Jayakrishna&Co", "Rice & Grains"),
    ("Sri Sai Kalki Traders", "Rice & Grains"),
    ("Mahasakthi Agencies", "Disposables & Packaging"),
    ("Rasi Enterprises", "Dairy & Eggs"),              # EGG
    ("Yamuna Marketing", "Beverages"),                 # SOFT DRINKS
    ("Amman Agencies", "Bakery & Confectionery"),      # BISCUITS
    ("Tina Foods", "Bakery & Confectionery"),          # BREAD/SANDWICH
    ("Celebrownz", "Bakery & Confectionery"),          # BROWNIE CAKE
    ("Immanuvel Enterprises", "Grocery & Provisions"), # AACHI MASALA
    ("M.S Vel&Co", "Grocery & Provisions"),            # TEA/COFFEE POWDER
    ("R.S Enterprises", "Beverages"),                  # COFFEE BEAN/CUPS
    ("Sri Ganapathy Agencies", "Beverages"),           # GOLI SODA
    ("Rajbanu Retail", "Frozen & Desserts"),           # ICE CREAM
    ("Sri Bala Associate", "Beverages"),               # BISLERI
    ("Sri Murugan Agency", "Housekeeping & Cleaning"), # WASHING ITEMS
    ("Ranjani Enterprises", "Grocery & Provisions"),   # SUGAR,SALT SACHETS
    ("Sithi Vinayagar Traders", "Beverages"),          # TROPICANO
    ("Dosthi Bakery", "Bakery & Confectionery"),       # CAKE&BUN
    ("S.R Chicken", "Meat & Poultry"),
    ("Santhi Subramaniam", "Grocery & Provisions"),    # IDIYAPPAM
]


@frappe.whitelist()
def import_suppliers():
    """Create the CKV supplier master with commodity Supplier Groups."""
    out = {"created_groups": [], "created_suppliers": [], "skipped": []}

    for parent, children in CKV_SUPPLIER_GROUPS.items():
        if not frappe.db.exists("Supplier Group", parent):
            frappe.get_doc({
                "doctype": "Supplier Group", "supplier_group_name": parent,
                "parent_supplier_group": "All Supplier Groups", "is_group": 1,
            }).insert()
            out["created_groups"].append(parent)
        for leaf in children:
            if frappe.db.exists("Supplier Group", leaf):
                continue
            frappe.get_doc({
                "doctype": "Supplier Group", "supplier_group_name": leaf,
                "parent_supplier_group": parent, "is_group": 0,
            }).insert()
            out["created_groups"].append(leaf)

    for name, group in CKV_SUPPLIERS:
        if frappe.db.exists("Supplier", name):
            out["skipped"].append(name)
            continue
        frappe.get_doc({
            "doctype": "Supplier", "supplier_name": name,
            "supplier_group": group, "supplier_type": "Company",
        }).insert()
        out["created_suppliers"].append(name)

    frappe.db.commit()
    return out
