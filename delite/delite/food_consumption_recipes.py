"""Create Recipes (BOMs) from FOOD CONSUMPTION.xlsx -> PRODUCTION sheet.

The PRODUCTION sheet holds the actual kitchen batch recipes for one day,
in three side-by-side blocks (BREAKFAST / LUNCH / DINNER).  Each block is a
stack of  DISH-<yield><unit>  headers followed by S.NO | NAME | QTY rows.

For every production dish we:
  - map it to a site Dish item (creating the dish when it does not exist),
  - merge batches of the same dish across sessions (sum yields + ingredients),
  - scale the batch down to the dish's serving yield (same convention as the
    existing BOMs: BOM.quantity = serving qty in the dish's stock UOM),
  - deactivate any existing BOM on the dish and submit a fresh one.

Qty parsing notes (verified against the INDENT sheet totals):
  '19KGS' -> 19 kg | '0.60GMS' -> 60 g (sheet writes hectograms as decimal)
  '105LTR'/'0.75OLTR' -> litres | '1300NOS' -> count | '15PKT' -> packet/box

Run:  bench --site catering.teamproit.com execute \\
        delite.delite.food_consumption_recipes.run
"""

import re

import frappe
import openpyxl
from frappe.utils import flt

SHEET = "/home/frappe/frappe/catering-bench/apps/delite/delite/FOOD CONSUMPTION.xlsx"

# ------------------------------------------------------------------ dishes
# production header name -> site dish item_code
DISH_MAP = {
    "IDLY": "DISH-Idly",
    "PONGAL": "DISH-Pongal",
    "KITCHADI": "DISH-Rava-Kichadi",
    "POORI": "DISH-Poori",
    "POTATO MASALA": "DISH-Potato-Masala-Poriyal",
    "BREAKFAST SAMBAR": "DISH-Tiffin-Sambar",
    "SAMBAR": {"BREAKFAST": "DISH-Tiffin-Sambar",
               "LUNCH": "DISH-Mixed-Veg-Sambar",
               "DINNER": "DISH-Tiffin-Sambar"},
    "BREAKFAST CHUTNEY": "DISH-Coconut-Chutney",
    "CHUTNEY": "DISH-Coconut-Chutney",
    "DOSA": "DISH-Dosa",
    "VADA": "DISH-Medu-Vada",
    "WHITE RICE": "DISH-Rice",
    "SAMBAR RICE": "DISH-Sambar-Rice",
    "VARIETY RICE": "DISH-Veg-Mushroom-Biriyani",   # (MUSHROOM BIRYANI)
    "KARAKOZHAMBU": "DISH-Kara-Kuzhambu",
    "RASAM": "DISH-Tomato-Rasam",
    "KOOTU": "DISH-Chow-Chow-Kootu",               # new dish (chow chow)
    "POORIYAL": "DISH-Ladies-Finger-Poriyal",      # new dish (ladies finger)
    "KURUMA": "DISH-White-Channa-Kuruma",
    "CHAPPATHI": "DISH-Chapathi",
    "PAROOTA": "DISH-Parotta",
}

# dishes to create when the code is not on the site yet:
# code -> (item_name, stock_uom, serving yield for the BOM)
NEW_DISHES = {
    "DISH-Chow-Chow-Kootu": ("Chow Chow Kootu", "Kilogram", 0.1),
    "DISH-Ladies-Finger-Poriyal": ("Ladies Finger Poriyal", "Kilogram", 0.08),
}

# ------------------------------------------------------------- ingredients
# production ingredient name -> raw-material item_code
ING_MAP = {
    "IDLY RICE": "RM-Idly-Rice",
    "ORID DHAL": "RM-Urid-Dhall",
    "BENGAL GRAM": "RM-Channa-Dhall",
    "BENGAL GRAM DHAL": "RM-Channa-Dhall",
    "MOONG DHAL": "RM-Moong-Dhall",
    "TOOR DHAL": "RM-Toor-Dhall",
    "THOOR DHAL": "RM-Toor-Dhall",
    "FRIED GRAM DHAL": "RM-Fried-Gram-Dhall",
    "PONGAL RICE": "RM-Rice-Raw",
    "BOILED RICE": "RM-Boiled-Rice",
    "BIOLED RICE": "RM-Boiled-Rice",
    "BASMATHI CUT RICE": "RM-Basmati-Rice",
    "BASMATHI RICE": "RM-Basmati-Rice",
    "SALT": "RM-Salt",
    "SALT POWDER": "RM-Salt",
    "CRYSTAL SALT": "RM-Salt",
    "WATER": "RM-Water",
    "OIL": "RM-Oil",
    "COCONUT OIL": "RM-Coconut-Oil",
    "GHEE": "RM-Ghee",
    "BLACK PEPPER": "RM-Black-Pepper",
    "JEERA": "RM-Jeera-Cumin",
    "SOMBU": "RM-Sombu-Fennel",
    "MUSTARD": "RM-Mustard-Seeds",
    "METHI SEED": "RM-Methi-Seeds",
    "CASHEWNUT": "RM-Cashew",
    "CURRY LEAVES": "RM-Curry-Leaves",
    "GINGER": "RM-Ginger",
    "GARLIC": "RM-Garlic",
    "RAVA": "RM-Rava",
    "ATTA": "RM-Atta",
    "MAIDHA": "RM-Maida",
    "PATTAI": "RM-Cinnamon",
    "CLOVES": "RM-Clove",
    "CARDAMOM": "RM-Cardamom",
    "MARATI MOKKU": "RM-Marati-Mokku",
    "KASTHURI METHI": "RM-Kasturi-Methi",
    "L.G POWDER": "RM-L-G-Powder",
    "L.G KATTI": "RM-L-G-Katti",
    "MALLI": "RM-Coriander-Leaves-Malli",
    "MINT": "RM-Mint-Leaves",
    "DHANIYA POWDER": "RM-Coriander-Powder",
    "CHILLY POWDER": "RM-Chilli-Powder",
    "RED CHILLY": "RM-Dry-Chilli",
    "TURMERIC POWDER": "RM-Turmeric-Powder",
    "GARAM MASALA": "RM-Garam-Masala-Powder",
    "BIRYANI MASALA": "RM-biryani-masala",
    "SAMBAR POWDER": "RM-Sambar-Masala",
    "RASAM POWDER": "RM-Rasam-Masala",
    "CHICKEN MASALA": "RM-Chicken-Masala-Powder",
    "CHANNA MASALA": "RM-Channa-Masala",
    "SUNDAVATHAL": "RM-Sunda-Vathal",
    "TAMARIND": "RM-Tamarind",
    "ONION": "RM-Onion",
    "TOMATO": "RM-Tomato",
    "POTATO": "RM-Potato",
    "CARROT": "RM-Carrot",
    "BEANS": "RM-Beans",
    "GREEN PEAS": "RM-Green-Peas",
    "GREEN CHILLY": "RM-Green-Chilli",
    "BRINJAL": "RM-Brinjal",
    "DRUMSTICK": "RM-Drumstick",
    "MANGO": "RM-Raw-Mango",
    "RED PUMPKIN": "RM-Red-Pumpkin",
    "COCONUT": "RM-Coconut-Grated",
    "MUSHROOM": "RM-Mushroom",
    "CURD": "RM-Curd",
    "CHOW CHOW": "RM-Chow-Chow",
    "LADIES FINGER": "RM-Ladies-Finger",
    "WHITE CHANNA": "RM-White-Channa",
}

# raw materials to create when missing (code -> (item_name, stock_uom))
NEW_RAWS = {
    "RM-Channa-Masala": ("Channa Masala", "Gram"),
    "RM-Red-Pumpkin": ("Red Pumpkin", "Kilogram"),
}

# conversion into a stock UOM from a parsed base unit (kg | l | nos | pkt)
TO_STOCK = {
    ("kg", "Kilogram"): 1, ("kg", "Gram"): 1000, ("kg", "Litre"): 1,
    ("kg", "Millilitre"): 1000, ("kg", "Bunch"): 50, ("kg", "Nos"): 5,
    ("l", "Litre"): 1, ("l", "Millilitre"): 1000,
    ("l", "Kilogram"): 1, ("l", "Gram"): 1000,
    ("nos", "Nos"): 1, ("nos", "Kilogram"): 0.15, ("nos", "Gram"): 150,
    ("pkt", "Box"): 1, ("pkt", "Packet"): 1, ("pkt", "Nos"): 1,
    ("pkt", "Kilogram"): 0.2,
}

SESSIONS = [(0, "BREAKFAST"), (4, "LUNCH"), (8, "DINNER")]  # 0-indexed S.NO col

report = {"deactivated": [], "created_boms": [], "created_dishes": [],
          "created_items": [], "skipped": [], "warnings": []}


def parse_qty(raw):
    """'19KGS' -> (19,'kg'); '0.60GMS' -> (0.06,'kg'); '15PKT' -> (15,'pkt').

    The sheet writes spice quantities as decimal "GMS" that really mean
    hectograms: 0.60GMS = 60 g = 0.06 kg (verified against INDENT totals).
    """
    if raw is None:
        return None, None
    s = re.sub(r"\s+", "", str(raw).upper())
    m = re.match(r"^([\d.]+)([A-Z]+)$", s)
    if not m:
        return None, None
    num, unit = flt(m.group(1)), m.group(2)
    unit = unit.replace("OLTR", "LTR")                       # '0.75OLTR' typo
    if unit in ("KG", "KGS"):
        return num, "kg"
    if unit in ("G", "GM", "GMS", "GRAM", "GRAMS"):
        return num * 0.1, "kg"
    if unit in ("L", "LTR", "LTRS"):
        return num, "l"
    if unit == "ML":
        return num * 0.001, "l"
    if unit in ("PKT", "PKTS"):
        return num, "pkt"
    if unit in ("NO", "NOS"):
        return num, "nos"
    return None, None


def parse_dish_head(text):
    """'IDLY-1300NOS' -> ('IDLY', 1300, 'nos')."""
    m = re.match(r"^(.+?)-\s*([\d.]+)\s*(KGS?|LTR|NOS?)(.*)$",
                 re.sub(r"\s+", " ", str(text).upper()).strip())
    if not m:
        return None
    unit = {"KG": "kg", "KGS": "kg", "LTR": "l",
            "NO": "nos", "NOS": "nos"}[m.group(3)]
    return m.group(1).strip(), flt(m.group(2)), unit


def load_batches():
    """PRODUCTION sheet -> {item_code: {yield, unit, lines:{ing:(qty,base)}}}.

    Batches of the same dish across sessions are merged (sums), so the BOM
    holds a weighted-average recipe.  lines values are summed per base unit.
    """
    ws = openpyxl.load_workbook(SHEET, data_only=True)["PRODUCTION"]
    rows = []
    for r in ws.iter_rows(min_row=1):
        vals = [c.value for c in r] + [None] * 12
        rows.append(vals[:12])
    dishes = {}
    for col, session in SESSIONS:
        cur = None
        for r in rows:
            sno, name, qty = r[col], r[col + 1], r[col + 2]
            if name is None or str(name).strip() in ("", "NAME", session):
                continue
            if sno is None:                                  # dish header row
                head = parse_dish_head(name)
                if not head:
                    report["warnings"].append(f"Bad header {session}: {name}")
                    cur = None
                    continue
                dname, yld, yunit = head
                mp = DISH_MAP.get(dname)
                code = mp.get(session) if isinstance(mp, dict) else mp
                if not code:
                    report["warnings"].append(
                        f"No dish map for '{dname}' ({session}) - skipped")
                    cur = None
                    continue
                cur = dishes.setdefault(
                    code, {"yield": 0.0, "unit": yunit, "lines": {}})
                cur["yield"] += yld
                continue
            if cur is None:
                continue
            q, base = parse_qty(qty)
            if q is None:
                report["skipped"].append(
                    f"{session}: {name} '{qty}' unparseable - line skipped")
                continue
            key = re.sub(r"\s+", " ", str(name).upper()).strip()
            prev = cur["lines"].get(key, (0, base))
            cur["lines"][key] = (prev[0] + q, base)
    return dishes


def stock_uom(code):
    return frappe.db.get_value("Item", code, "stock_uom")


def to_stock_qty(qty, base, code, ctx):
    f = TO_STOCK.get((base, stock_uom(code)))
    if f is None:
        report["warnings"].append(f"{ctx}: no conv {base}; kept qty")
        return qty
    return qty * f


def ensure_item(code, name, group, uom):
    if frappe.db.exists("Item", code):
        return
    frappe.get_doc({"doctype": "Item", "item_code": code, "item_name": name,
                    "item_group": group, "stock_uom": uom,
                    "is_stock_item": 1}).insert()
    key = "created_dishes" if group == "Dish" else "created_items"
    report[key].append(code)


def deactivate_boms(item_code):
    """is_active=0 on every BOM of the dish (keeps history; reversible)."""
    old = frappe.get_all("BOM", filters={"item": item_code, "is_active": 1},
                         fields=["name", "docstatus"])
    for b in old:
        frappe.db.set_value("BOM", b.name, "is_active", 0)
        report["deactivated"].append(b.name)


@frappe.whitelist()
def run():
    dishes = load_batches()
    company = frappe.defaults.get_global_default("company") or \
        frappe.db.get_single_value("Global Defaults", "default_company")

    for code, (name, uom) in NEW_RAWS.items():
        ensure_item(code, name, "Raw Material", uom)
    for code, (name, uom, _srv) in NEW_DISHES.items():
        ensure_item(code, name, "Dish", uom)

    for code, data in dishes.items():
        if not frappe.db.exists("Item", code):
            report["warnings"].append(f"Dish item missing: {code} - skipped")
            continue
        if data["yield"] <= 0:
            report["warnings"].append(f"{code}: zero yield - skipped")
            continue

        # serving yield for the new BOM: keep the old BOM's quantity so the
        # per-serving convention is preserved; fall back to NEW_DISHES / 1.
        srv = (NEW_DISHES.get(code, (0, 0, 0))[2]
               or frappe.db.get_value(
                   "BOM", {"item": code, "docstatus": 1, "is_active": 1},
                   "quantity")
               or frappe.db.get_value(
                   "BOM", {"item": code, "docstatus": 1}, "quantity")
               or 1)

        bom_items = []
        for ing, (qty, base) in data["lines"].items():
            rcode = ING_MAP.get(ing)
            if not rcode:
                report["warnings"].append(f"{code}: unmapped '{ing}' - skipped")
                continue
            if not frappe.db.exists("Item", rcode):
                report["warnings"].append(f"{code}: missing item {rcode}")
                continue
            per_yield = qty / data["yield"] * srv
            stock_q = to_stock_qty(per_yield, base, rcode, f"{code}/{ing}")
            bom_items.append({"item_code": rcode, "qty": round(stock_q, 5)})

        if not bom_items:
            report["warnings"].append(f"{code}: no usable ingredients - skipped")
            continue

        deactivate_boms(code)
        doc = frappe.get_doc({
            "doctype": "BOM", "item": code, "quantity": srv,
            "company": company, "is_active": 1, "is_default": 1,
            "items": bom_items,
        })
        doc.insert()
        doc.submit()
        frappe.db.set_value("Item", code, "default_bom", doc.name)
        report["created_boms"].append(
            {"bom": doc.name, "dish": code, "yield_uom": data["unit"],
             "batch_yield": data["yield"], "serve_qty": srv,
             "lines": len(bom_items)})

    frappe.db.commit()
    return report
