"""
Import "Menu 3. Amutu Foods" Excel into the catering site.

Creates:
  - Missing UOMs (Kilogram, Bunch, Packet, Pinch)
  - Missing Item Groups (Dish, Menu)
  - Raw Material items (one per unique ingredient)
  - Dish items (one per sheet) + a BOM (recipe) for each
  - 2 Menu items + 2 Product Bundles (each bundling 2 suitable dishes)

Run:
  bench --site catering.teamproit.com execute delite.delite.setup_amutu_menu.run_import
  bench --site catering.teamproit.com execute delite.delite.setup_amutu_menu.run_import --kwargs '{"dry_run": 1}'
"""

import os
import re
import json
from collections import Counter, defaultdict

import frappe
from frappe.utils import flt

import openpyxl

EXCEL_PATH = os.path.join(
	os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
	"apps", "delite", "delite", "4ee4bce88fMenu 3. Amutu Foods.xlsx",
)
# When run from the bench root, the file lives at apps/delite/delite/...
EXCEL_PATH = os.path.join(frappe.get_app_path("delite"), "4ee4bce88fMenu 3. Amutu Foods.xlsx")


# ---------- UOM handling ----------

UOM_MAP = {
	"kg": "Kilogram",
	"g": "Gram",
	"gram": "Gram",
	"gms": "Gram",
	"nos": "Nos",
	"no": "Nos",
	"number": "Nos",
	"lit": "Litre",
	"litre": "Litre",
	"litres": "Litre",
	"liters": "Litre",
	"liter": "Litre",
	"ml": "Millilitre",
	"box": "Box",
	"bunch": "Bunch",
	"pkt": "Packet",
	"packet": "Packet",
	"pinch": "Pinch",
}

# UOMs that must exist in the system (created if missing)
REQUIRED_UOMS = ["Kilogram", "Bunch", "Packet", "Pinch"]

# conversion factor to a base unit (in grams for mass, ml for volume, nos for count)
UOM_BASE = {
	"Kilogram": ("mass", 1000.0),     # 1 kg = 1000 g
	"Gram": ("mass", 1.0),
	"Litre": ("volume", 1000.0),      # 1 L = 1000 ml
	"Millilitre": ("volume", 1.0),
	"Nos": ("count", 1.0),
	"Bunch": ("count", 1.0),
	"Packet": ("count", 1.0),
	"Pinch": ("count", 1.0),
	"Box": ("count", 1.0),
}


def norm_uom(uom):
	if not uom:
		return None
	key = str(uom).strip().lower()
	return UOM_MAP.get(key)


def convert_qty(qty, from_uom, to_uom):
	"""Convert qty from from_uom to to_uom (same physical dimension)."""
	if from_uom == to_uom:
		return flt(qty)
	fb = UOM_BASE.get(from_uom)
	tb = UOM_BASE.get(to_uom)
	if not fb or not tb or fb[0] != tb[0]:
		# not convertible -> return original (caller should keep same uom)
		return flt(qty)
	return flt(qty) * fb[1] / tb[1]


# ---------- quantity parsing ----------

def parse_quantity(qty, uom):
	"""Return (qty_float, resolved_uom) or (None, None) to skip the row."""
	if qty is None or qty == "":
		return None, None

	if isinstance(qty, (int, float)):
		q = flt(qty)
		return q, uom

	s = str(qty).strip().lower()

	# skip "to taste"
	if s in ("to taste", "taste", "as required", "as per taste"):
		return None, None

	# "a pinch" / "1 pinch" -> skip (per user choice to skip to-taste/pinch-no-uom)
	if "pinch" in s:
		return None, None

	# "half"
	if s == "half":
		return 0.5, uom

	# "20 + 30"
	if "+" in s:
		parts = [p for p in re.split(r"\+", s) if p.strip() != ""]
		try:
			return flt(sum(flt(p) for p in parts)), uom
		except Exception:
			return None, None

	# "1 / 500"  -> 1 (with uom resolved to count when uom is "no/g")
	if "/" in s:
		parts = [p for p in re.split(r"/", s) if p.strip() != ""]
		try:
			return flt(parts[0]), uom
		except Exception:
			return None, None

	# "3 or 2", "1.5 or 3", "1 or 60"  -> take the FIRST number
	if " or " in s or s.startswith("or "):
		parts = [p for p in re.split(r"\s+or\s+", s) if p.strip() != ""]
		try:
			return flt(parts[0]), uom
		except Exception:
			return None, None

	# "4 bunch" -> 4 with Bunch uom
	m = re.match(r"^([\d\.]+)\s*(\w+)$", s)
	if m:
		val = flt(m.group(1))
		unit = UOM_MAP.get(m.group(2))
		if unit:
			return val, unit
		return val, uom

	# plain number string
	try:
		return flt(s), uom
	except Exception:
		return None, None


def resolve_ambiguous_uom(qty, uom_str, ingredient):
	"""For UOMs like 'no or kg', 'kg or nos', 'no/g', 'bunch or g' pick one.

	Heuristic:
	  - 'no or kg' / 'no/g' / 'kg or nos': if qty <= 20 -> Nos, else -> Kilogram
	  - 'bunch or g': -> Bunch
	"""
	s = str(uom_str).strip().lower()
	q = flt(qty) if qty is not None else 0

	if s == "bunch or g":
		return "Bunch"
	if s in ("no or kg", "no/g", "kg or nos", "no or g"):
		# small counts -> Nos, large -> Kilogram
		return "Nos" if q <= 20 else "Kilogram"
	if s == "kg or nos":
		return "Kilogram" if q > 20 else "Nos"
	return None


# ---------- ingredient canonicalisation ----------

# Map of lower-case ingredient -> canonical display name
CANON_OVERRIDES = {
	"oil": "Oil",
	"green chilli": "Green Chilli",
	"green chillies": "Green Chilli",
	"malli": "Coriander Leaves (Malli)",
	"mint": "Mint Leaves",
	"curry leaves": "Curry Leaves",
	"coriander leave": "Coriander Leaves (Malli)",
	"coriander leaves": "Coriander Leaves (Malli)",
	"roasted peanut": "Roasted Peanut",
	"raw (or) roasted peanut": "Roasted Peanut",
	"peanut roasted": "Roasted Peanut",
	"channa - raw": "Channa (Raw)",
	"channa dhall": "Channa Dhall",
	"urid dhall": "Urid Dhall",
	"idly rice": "Idly Rice",
	"basmati rice": "Basmati Rice",
	"boiled rice (raw)": "Boiled Rice (Raw)",
	"ginger garlic paste": "Ginger Garlic Paste",
	"turmeric": "Turmeric",
	"turmeric powder": "Turmeric Powder",
	"chilli powder": "Chilli Powder",
	"coriander powder": "Coriander Powder",
	"garammasala powder": "Garam Masala Powder",
	"chicken masala powder": "Chicken Masala Powder",
	"rock salt": "Rock Salt",
	"fine salt": "Fine Salt",
	"salt": "Salt",
	"salt fine": "Fine Salt",
	"lemon": "Lemon",
	"onion": "Onion",
	"tomato": "Tomato",
	"potato": "Potato",
	"carrot": "Carrot",
	"beans": "Beans",
	"cabbage": "Cabbage",
	"coconut": "Coconut",
	"sugar": "Sugar",
	"milk": "Milk",
	"water": "Water",
	"sombu": "Sombu (Fennel)",
	"jeera": "Jeera (Cumin)",
	"cinnamon": "Cinnamon",
	"bay leaf": "Bay Leaf",
	"star avice": "Star Anise",
	"star avise": "Star Anise",
	"clove": "Clove",
	"cloves": "Clove",
	"cardomom": "Cardamom",
	"maise": "Maise",
	"pepper": "Pepper",
	"ajinomotto": "Ajinomotto",
	"curd": "Curd",
	"asafoetida": "Asafoetida",
	"aseez (asafoetida)": "Asafoetida",
	"origano": "Oregano",
	"lg powder": "LG Powder",
	# duplicate / typo merges
	"cardmom": "Cardamom",
	"green chilly": "Green Chilli",
	"chilli green": "Green Chilli",
	"dry chilly": "Dry Chilli",
	"dry red chilly": "Dry Red Chilli",
	"red chillies": "Red Chilli",
	"urad dhall": "Urid Dhall",
	"chicken masala": "Chicken Masala Powder",
	"garam masala": "Garam Masala Powder",
	"mustard": "Mustard Seeds",
	"mustard seed": "Mustard Seeds",
}


def canonical_ingredient(name):
	if not name:
		return None
	raw = str(name).strip()
	key = raw.lower().strip()
	if key in CANON_OVERRIDES:
		return CANON_OVERRIDES[key]
	# title case fallback
	return raw.title()


def slugify(name):
	s = re.sub(r"[^A-Za-z0-9]+", "-", str(name)).strip("-")
	return s


# ---------- Excel parsing ----------

def parse_workbook():
	wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
	dishes = []
	for ws in wb.worksheets:
		dish_name = ws.title.strip()
		ingredients = []
		yield_qty = None
		yield_uom = None

		in_recipe = False
		in_portion = False
		for row in ws.iter_rows(values_only=True):
			cells = [c for c in row]
			first = cells[0] if cells else None
			if first is None:
				continue
			first_s = str(first).strip()

			if first_s == "Ingredient":
				in_recipe = True
				in_portion = False
				continue
			if first_s.startswith("STANDARD PORTION"):
				in_recipe = False
				in_portion = True
				continue
			if first_s == "Desc":
				continue

			if in_recipe:
				ing = first_s
				qty = cells[1] if len(cells) > 1 else None
				uom = cells[2] if len(cells) > 2 else None
				if not ing:
					continue
				ingredients.append({"raw_ingredient": ing, "qty": qty, "uom": uom})
			elif in_portion:
				if first_s == "Total Yield":
					yield_qty = cells[1] if len(cells) > 1 else None
					yield_uom = cells[2] if len(cells) > 2 else None
					in_portion = False  # only need the first portion's yield

		dishes.append(
			{
				"dish_name": dish_name,
				"ingredients": ingredients,
				"yield_qty": yield_qty,
				"yield_uom": yield_uom,
			}
		)
	return dishes


def build_plan(dishes):
	"""Resolve ingredients, UOMs, quantities; pick stock UOM per ingredient."""
	# ingredient -> Counter of normalized UOM
	ing_uom_counts = defaultdict(Counter)
	ing_canon = {}

	resolved_dishes = []
	for d in dishes:
		lines = []
		for ing in d["ingredients"]:
			q, u = parse_quantity(ing["qty"], ing["uom"])
			if q is None:
				continue
			# resolve ambiguous uom strings first (these override any mapping)
			amb = resolve_ambiguous_uom(q, ing["uom"], ing["raw_ingredient"]) if ing["uom"] else None
			if amb:
				u = amb
			elif u is None:
				# no uom returned by parse_quantity -> try normalising the raw uom
				u = norm_uom(ing["uom"])
			else:
				# normalise the uom returned by parse_quantity (may be raw like 'kg')
				nu = norm_uom(u)
				u = nu or u
			if u is None:
				# no uom at all and not a pinch/to-taste (already skipped) -> skip
				continue

			canon = canonical_ingredient(ing["raw_ingredient"])
			if not canon:
				continue
			ing_canon[canon.lower()] = canon
			ing_uom_counts[canon.lower()][u] += 1
			lines.append({"ingredient": canon, "qty": flt(q), "uom": u})

		resolved_dishes.append(
			{
				"dish_name": d["dish_name"],
				"ingredients": lines,
				"yield_qty": d["yield_qty"],
				"yield_uom": norm_uom(d["yield_uom"]) if d["yield_uom"] else None,
			}
		)

	# pick stock uom per ingredient (most common)
	ing_stock_uom = {}
	for key, counter in ing_uom_counts.items():
		ing_stock_uom[key] = counter.most_common(1)[0][0]

	# convert each line qty to the ingredient's stock uom
	for d in resolved_dishes:
		for line in d["ingredients"]:
			stock_uom = ing_stock_uom[line["ingredient"].lower()]
			if line["uom"] != stock_uom:
				line["qty"] = convert_qty(line["qty"], line["uom"], stock_uom)
				line["uom"] = stock_uom

	return resolved_dishes, ing_stock_uom, ing_canon


# ---------- creation ----------

def ensure_uoms():
	for u in REQUIRED_UOMS:
		if not frappe.db.exists("UOM", u):
			doc = frappe.get_doc({"doctype": "UOM", "uom_name": u, "must_be_whole_number": 0})
			doc.insert(ignore_permissions=True)
	# count UOMs may receive fractional quantities (e.g. 1.5 Nos) -> allow fractions
	for u in ("Nos", "Bunch", "Packet", "Box", "Pinch"):
		if frappe.db.exists("UOM", u):
			frappe.db.set_value("UOM", u, "must_be_whole_number", 0)
	frappe.db.commit()


def ensure_item_groups():
	for name in ("Dish", "Menu"):
		if not frappe.db.exists("Item Group", name):
			doc = frappe.get_doc(
				{
					"doctype": "Item Group",
					"item_group_name": name,
					"parent_item_group": "All Item Groups",
					"is_group": 0,
				}
			)
			doc.insert(ignore_permissions=True)
			frappe.db.commit()


def get_or_create_item(item_code, item_name, item_group, stock_uom, is_stock_item=1):
	if frappe.db.exists("Item", item_code):
		return frappe.get_doc("Item", item_code)
	doc = frappe.get_doc(
		{
			"doctype": "Item",
			"item_code": item_code,
			"item_name": item_name,
			"item_group": item_group,
			"stock_uom": stock_uom,
			"is_stock_item": is_stock_item,
			"include_item_in_manufacturing": 1 if item_group in ("Dish", "Raw Material") else 0,
			"disabled": 0,
		}
	)
	doc.insert(ignore_permissions=True)
	return doc


def get_or_create_bom(dish_code, dish_name, yield_qty, yield_uom, items):
	# check existing active bom
	existing = frappe.db.get_value("BOM", {"item": dish_code, "is_active": 1, "docstatus": 1}, "name")
	if existing:
		return existing
	doc = frappe.get_doc(
		{
			"doctype": "BOM",
			"item": dish_code,
			"item_name": dish_name,
			"quantity": flt(yield_qty) if yield_qty else 1,
			"uom": yield_uom or "Nos",
			"is_active": 1,
			"is_default": 1,
			"with_operations": 0,
			"items": [
				{
					"item_code": it["item_code"],
					"qty": flt(it["qty"]),
					"uom": it["uom"],
					"stock_uom": it["uom"],
				}
				for it in items
			],
		}
	)
	doc.insert(ignore_permissions=True)
	doc.submit()
	return doc.name


def get_or_create_bundle(menu_code, menu_name, dish_codes):
	if frappe.db.exists("Product Bundle", menu_code):
		return frappe.get_doc("Product Bundle", menu_code)
	# create the menu item first
	get_or_create_item(menu_code, menu_name, "Menu", "Nos", is_stock_item=0)
	doc = frappe.get_doc(
		{
			"doctype": "Product Bundle",
			"new_item_code": menu_code,
			"description": menu_name,
			"items": [
				{"item_code": code, "qty": 1, "uom": "Nos", "description": name}
				for code, name in dish_codes
			],
		}
	)
	doc.insert(ignore_permissions=True)
	return doc


# Two bundles, each with 2 suitable dishes
BUNDLES = [
	{
		"menu_code": "MENU-Breakfast-Combo",
		"menu_name": "Breakfast Combo (Idly + Peanut Chutney)",
		"dishes": ["Idly", "Peanut Chutney"],
	},
	{
		"menu_code": "MENU-Chapathi-Combo",
		"menu_name": "Chapathi Combo (Chapathi + Channa Masala)",
		"dishes": ["Chapathi", "Channa Masala"],
	},
]


def run_import(dry_run=0):
	dry_run = int(dry_run)
	dishes = parse_workbook()
	plan, ing_stock_uom, ing_canon = build_plan(dishes)

	# summary
	frappe.logger().info("Amutu import: %d dishes, %d unique ingredients", len(plan), len(ing_stock_uom))
	print("=" * 60)
	print("DRY RUN SUMMARY" if dry_run else "IMPORT")
	print("=" * 60)
	print("Dishes: %d" % len(plan))
	print("Unique ingredients: %d" % len(ing_stock_uom))
	print("Bundles: %d" % len(BUNDLES))

	# report any dish missing yield
	for d in plan:
		if not d["yield_qty"] or not d["yield_uom"]:
			print("  WARNING: dish %r missing yield -> %r %r" % (d["dish_name"], d["yield_qty"], d["yield_uom"]))

	if dry_run:
		print("\n-- Ingredient -> stock UOM --")
		for key in sorted(ing_stock_uom):
			print("  %-40s %s" % (ing_canon[key], ing_stock_uom[key]))
		print("\n-- First 3 dishes --")
		for d in plan[:3]:
			print("  %s  (yield %s %s)" % (d["dish_name"], d["yield_qty"], d["yield_uom"]))
			for it in d["ingredients"]:
				print("     - %-30s %s %s" % (it["ingredient"], it["qty"], it["uom"]))
		print("\nDry run complete. Re-run without dry_run to create records.")
		return

	# ---- real import ----
	ensure_uoms()
	ensure_item_groups()

	# 1. Raw material items
	rm_created = 0
	for key, stock_uom in ing_stock_uom.items():
		canon = ing_canon[key]
		code = "RM-" + slugify(canon)
		get_or_create_item(code, canon, "Raw Material", stock_uom, is_stock_item=1)
		rm_created += 1
	frappe.db.commit()
	print("Raw materials: %d" % rm_created)

	# 2. Dish items + BOMs
	dish_created = 0
	bom_created = 0
	dish_code_by_name = {}
	for d in plan:
		dish_name = d["dish_name"].strip()
		dish_code = "DISH-" + slugify(dish_name)
		yield_uom = d["yield_uom"] or "Nos"
		yield_qty = flt(d["yield_qty"]) if d["yield_qty"] else 1
		get_or_create_item(dish_code, dish_name, "Dish", yield_uom, is_stock_item=1)
		dish_created += 1
		dish_code_by_name[dish_name] = dish_code

		items = []
		for it in d["ingredients"]:
			rm_code = "RM-" + slugify(it["ingredient"])
			items.append({"item_code": rm_code, "qty": it["qty"], "uom": it["uom"]})
		if not items:
			print("  skip BOM for %s (no ingredients)" % dish_name)
			continue
		get_or_create_bom(dish_code, dish_name, yield_qty, yield_uom, items)
		bom_created += 1
	frappe.db.commit()
	print("Dishes: %d | BOMs: %d" % (dish_created, bom_created))

	# 3. Product bundles
	bundle_created = 0
	for b in BUNDLES:
		pairs = []
		for dn in b["dishes"]:
			code = dish_code_by_name.get(dn.strip())
			if not code:
				print("  WARNING: dish %r not found for bundle %s" % (dn, b["menu_code"]))
				continue
			pairs.append((code, dn))
		if len(pairs) < 2:
			print("  skip bundle %s (need 2 dishes)" % b["menu_code"])
			continue
		get_or_create_bundle(b["menu_code"], b["menu_name"], pairs)
		bundle_created += 1
	frappe.db.commit()
	print("Product Bundles: %d" % bundle_created)

	print("=" * 60)
	print("DONE")
	print("=" * 60)
