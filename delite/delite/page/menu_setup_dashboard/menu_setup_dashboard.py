import base64
import os
import re
from urllib.parse import urlsplit

import frappe
import requests
from frappe.utils import flt, cint


_IMG_SENTINEL = "NONE"
_IMG_HIT_TTL = 60 * 60 * 24 * 30
_IMG_MISS_TTL = 60 * 60 * 6

_IMG_ALIASES = {
	"atta": "wheat flour",
	"maida": "all purpose flour",
	"jeera": "cumin seeds",
	"hing": "asafoetida",
	"rava": "semolina",
	"sooji": "semolina",
	"besan": "gram flour",
	"poha": "flattened rice",
	"sabudana": "tapioca pearls",
	"idly": "idli",
	"basmati cooked": "cooked rice",
	"ginger garlic paste": "ginger garlic",
	"aloo podi sadham": "aloo masala",
	"chow chow thuvayal": "chayote",
	"thakaali thokku": "tomato pickle",
	"valathandu kootu": "banana stem curry",
	"mint thuvayal": "mint chutney",
	"mailli thuvayal": "coriander chutney",
	"karuvepilai thuvayal": "curry leaves",
	"surakai thuvayal": "bottle gourd",
	"peerkan kaai thuvayal": "ridge gourd",
	"thuvayal parupu": "toor dal",
	"raagi semiya sweet": "ragi mudde",
	"set dosa": "dosa",
	"ghee": "clarified butter",
	"raagi semiya kaaram": "ragi vermicelli",
	"mint rice": "mint rice",
	"malli rice": "coriander rice",
	"semiya upma": "vermicelli upma",
	"semiya kichadi": "vermicelli",
	"jeera pepper rice": "jeera rice",
	"veg soya biriyani": "soya biryani",
	"curry leaves rice": "curry leaf rice",
	"veg mutter bread pulav": "peas pulao",

	"brown onion jeera pulav": "jeera pulao",
	"veg channa pulav": "chana pulao",
	"carrot capsicum rice": "carrot rice",
	"fried onion": "crispy fried onions",
	"curd": "yogurt",
	"channa": "kabuli chana",
	"channa (raw)": "kabuli chana",
	"white channe": "kabuli chana",
	"white channa": "kabuli chana",
	"ajinomotto": "monosodium glutamate",
	"ajinomoto": "monosodium glutamate",
	"channa dhall": "chana dal",
	"moong dhall": "moong dal",
	"toor dhall": "toor dal",
	"urid dhall": "urad dal",
	"kadala paruppu": "chana dal",
	"fried gram dhall": "roasted chana",
	"oil": "cooking oil",
	"refined oil": "sunflower oil",
	"soya small (chunks)": "soya chunks",
	"white sauce": "bechamel",
	"turmeric powder": "turmeric",
	"red chilli powder": "chili powder",
	"dry chilli": "dried red chillies",
	"chow chow": "chayote",
	"coriander leaves (malli)": "fresh coriander",
	"coconut (grated)": "shredded coconut",
	"coconut": "coconut flesh",
	"black pepper": "black peppercorns",
	"pepper": "black pepper",
	"butter": "butter block",
	"sugar": "sugar cubes",
	"boiled rice (raw)": "uncooked rice",
	"rice raw or boiled rice": "uncooked rice",
	"rice raw": "uncooked rice",
	"boiled rice": "steamed rice",
	"boiled rice (cooked)": "steamed rice",
	"idly rice": "uncooked rice",
	"semiya (raw)": "vermicelli",
	"maise": "maize",
	"sundakai": "turkey berry",
	"peerkangai": "ridge gourd",
	"surakaai": "bottle gourd",
	"valathandu": "banana stem",
	"tomato sauce": "tomato ketchup",
	"tamarind mix powder": "tamarind",
	"ginger": "fresh ginger",
	"mint leaves": "mint plant",
	"cashew": "cashew kernels",
	"spices": "indian spices",
	"onion": "red onions",
	"sombu (fennel)": "fennel seeds",
	"roasted peanut": "roasted peanuts",
	"pongal": "ven pongal",
	"avarai sambar": "avarakkai sambar",
	"radish avarai sambar": "avarakkai sambar",
	"brinjal kosthu": "eggplant curry",
	"chapathi combo (chapathi + channa masala)": "chapati",
	"breakfast combo (idly + peanut chutney)": "idli",
}

_BLANK_PNG = base64.b64decode(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)


@frappe.whitelist()
def item_image(name):
	url = _resolve_item_image(name)
	if url:
		frappe.local.response["type"] = "redirect"
		frappe.local.response["location"] = url
	else:
		frappe.local.response["type"] = "download"
		frappe.local.response["filename"] = "blank.png"
		frappe.local.response["filecontent"] = _BLANK_PNG


_NON_FOOD_ITEM_WORDS = {
	"agarbathi",
	"agarbatti",
	"incense",
	"container",
	"deepam",
	"soap",
	"detergent",
	"camphor",
	"napkin",
	"tissue",
	"foil",
	"candle",
	"matchstick",
	"bleach",
	"phenyl",
	"cleaner",
	"scrubber",
	"broom",
	"bucket",
	"hamam",
}


_NON_FOOD_ITEM_NAMES = {
	"wheel chips",
	"aluminium container",
	"deepam oil",
	"vim soap",
	"agarbathi",
	"hamam",
}


def _is_non_food_item(item_name):
	if item_name.lower() in _NON_FOOD_ITEM_NAMES:
		return True
	words = set(re.sub(r"[^a-z ]", " ", item_name.lower()).split())
	return bool(words & _NON_FOOD_ITEM_WORDS)


def _resolve_item_image(item_name):
	item_name = (item_name or "").strip()
	if not item_name:
		return None
	if _is_non_food_item(item_name):
		return None

	key = "teampro_img9:" + item_name.lower()
	try:
		cached = frappe.cache().get_value(key)
	except Exception:
		cached = None
	if cached == _IMG_SENTINEL:
		return None
	if cached:
		return cached

	url = None
	for query in _image_queries(_IMG_ALIASES.get(item_name.lower(), item_name)):
		url = (
			_search_ddg_image(query)
			or _search_openverse_image(query)
			or _search_commons_image(query)
			or _search_wikipedia_image(query)
		)
		if url:
			break
	try:
		if url:
			frappe.cache().set_value(key, url, expires_in_sec=_IMG_HIT_TTL)
		else:
			frappe.cache().set_value(key, _IMG_SENTINEL, expires_in_sec=_IMG_MISS_TTL)
	except Exception:
		pass
	return url


def _image_queries(item_name):
	name = re.sub(r"[^a-z0-9 ]", " ", item_name.lower())
	words = [w for w in name.split() if w not in ("veg", "nonveg", "non", "the", "with")]
	queries = []
	for n in range(len(words), 0, -1):
		tail = " ".join(words[-n:])
		queries += [tail, f"{tail} food"]
	return queries[:10]


_IMG_GENERIC_WORDS = {"food", "dish", "item", "the", "and", "with", "new"}

_IMG_FOOD_WORDS = (
	"food", "cuisine", "dish", "meal", "ingredient", "spice", "herb",
	"vegetable", "fruit", "drink", "beverage", "dessert", "sweet",
	"snack", "breakfast", "cooking", "curry", "rice", "bread",
	"dosa", "idli", "chutney", "sambar", "pulao", "pulav", "biryani",
	"masala", "pickle", "salad", "soup", "noodle", "pasta",
	"vermicelli", "flour", "butter", "ghee", "cheese", "milk",
	"yogurt", "yoghurt", "dal", "lentil", "seed", "oil", "grain",
	"cereal", "legume", "edible", "kitchen", "upma", "sevai",
	"kootu", "thokku", "payasam", "kichadi", "khurma", "thuvayal",
	"water",
)


_IMG_PEOPLE_RE = re.compile(
	r"\b(people|person|man|men|woman|women|girl|boy|child|children|baby|chef|cook|cooks|"
	r"baker|vendor|seller|farmer|worker|waiter|diner|customer|human|portrait|face|hand|hands|"
	r"eating|drinking|preparing|serving|tasting|pilgrim|devotee)s?\b",
	re.I,
)


def _is_food_related(*texts):
	text = " ".join(t or "" for t in texts).lower()
	return any(w in text for w in _IMG_FOOD_WORDS)


_IMG_REJECT_RE = re.compile(
	r"\b(deer|animal|wildlife|skeleton|skull|fossil|insect|butterfly|moth|"
	r"dog|cat|horse|map|logo|poster|sign|coin|stamp|"
	r"temple|church|mosque|monument|building|statue|sculpture|festival|celebration|"
	r"procession|dance|wedding|ceremony|diagram|chart|graph)s?\b",
	re.I,
)


def _has_people(*texts):
	text = " ".join(t or "" for t in texts)
	return bool(_IMG_PEOPLE_RE.search(text))


def _is_bad_subject(*texts):
	text = " ".join(t or "" for t in texts)
	return bool(_IMG_REJECT_RE.search(text))


_IMG_VARIANTS = {
	"pulav": "pulao", "pulavv": "pulao", "pilaf": "pulao", "palav": "pulao",
	"palaw": "pulao", "palao": "pulao", "polau": "pulao", "palo": "pulao", "polu": "pulao",
	"biriyani": "biryani", "biriani": "biryani", "beriyani": "biryani", "buriyani": "biryani", "briani": "biryani",
	"chillies": "chilli", "chilies": "chilli", "chile": "chilli", "kernels": "kernel", "leaves": "leaf",
	"idly": "idli", "dose": "dosa", "dosai": "dosa",
	"channa": "chana", "channe": "chana", "chole": "chana",
	"dhall": "dal", "dhal": "dal", "paruppu": "dal", "parupu": "dal",
	"mutter": "matar", "muttar": "matar", "mattar": "matar",
	"soya": "soy", "semiya": "vermicelli", "sevai": "vermicelli", "sawian": "vermicelli", "semia": "vermicelli",
	"karuvepilai": "curry", "karuveppilai": "curry",
	"sombu": "fennel", "saunf": "fennel",
	"jeera": "cumin", "zeera": "cumin",
	"hing": "asafoetida", "perungayam": "asafoetida",
	"thakaali": "tomato", "thakkali": "tomato",
	"malli": "coriander", "mailli": "coriander", "kothamalli": "coriander", "cilantro": "coriander",
	"peerkangai": "ridge", "peerkan": "ridge", "luffa": "ridge",
	"surakai": "bottle", "surakaai": "bottle", "lagenaria": "bottle",
	"valathandu": "banana", "vazhaithandu": "banana",
	"sundakai": "turkey", "sundakkai": "turkey",
	"sadham": "rice", "saadham": "rice", "chawal": "rice",
	"ragi": "finger", "raagi": "finger",
	"atta": "wheat", "maida": "flour", "besan": "gram",
	"kurma": "khurma", "korma": "khurma",
	"thokku": "pickle", "thuvayal": "chutney", "thogayal": "chutney",
	"chow": "chayote", "chowchow": "chayote",
}


def _canon_word(w):
	w = _IMG_VARIANTS.get(w, w)
	if len(w) > 4 and w.endswith("s"):
		w = w[:-1]
	return w


def _title_matches(title, query):
	title_words = {_canon_word(w) for w in re.findall(r"[a-z0-9]+", (title or "").lower())}
	query_words = {
		_canon_word(w)
		for w in re.findall(r"[a-z0-9]+", query.lower())
		if len(w) >= 3 and w not in _IMG_GENERIC_WORDS
	}
	return bool(query_words) and query_words <= title_words


def _search_ddg_image(query):
	try:
		try:
			from ddgs import DDGS
		except ImportError:
			from duckduckgo_search import DDGS
		results = DDGS().images(query, max_results=8) or []
	except Exception:
		return None
	for r in results:
		title = r.get("title") or ""
		src = r.get("thumbnail") or r.get("image") or ""
		if (
			src
			and _is_food_related(title)
			and not _has_people(title)
			and not _is_bad_subject(title)
			and _title_matches(title, query)
		):
			return src
	return None


def _search_openverse_image(query):
	try:
		resp = requests.get(
			"https://api.openverse.org/v1/images/",
			params={
				"q": query,
				"per_page": "8",
				"filter_dead": "true",
				"fields": "url,thumbnail,width,height,title",
			},
			timeout=4,
			headers={
				"User-Agent": "teampro-catering/1.0 (https://catering.teamproit.com)",
				"X-Requested-With": "teampro-catering",
			},
		)
		if resp.status_code != 200:
			return None
		results = resp.json().get("results") or []
	except Exception:
		return None
	for r in results:
		src = r.get("thumbnail") or r.get("url")
		if (
			src
			and _is_food_related(r.get("title"))
			and not _has_people(r.get("title"))
			and not _is_bad_subject(r.get("title"))
			and _title_matches(r.get("title"), query)
			and (r.get("width") or 0) >= 400
		):
			return src
	return None


def _is_photo_url(url):
	path = urlsplit(url.split("?")[0].lower()).path
	return path.endswith((".jpg", ".jpeg"))


def _search_wikipedia_image(query):
	try:
		resp = requests.get(
			"https://en.wikipedia.org/w/api.php",
			params={
				"action": "query",
				"generator": "search",
				"gsrsearch": query,
				"gsrlimit": "4",
				"prop": "pageimages|categories",
				"cllimit": "50",
				"piprop": "thumbnail",
				"pithumbsize": "400",
				"format": "json",
			},
			timeout=4,
			headers={"User-Agent": "teampro-catering/1.0 (https://catering.teamproit.com)"},
		)
		pages = (resp.json().get("query") or {}).get("pages") or {}
	except Exception:
		return None
	for p in sorted(pages.values(), key=lambda x: x.get("index", 99)):
		thumb = p.get("thumbnail") or {}
		src = thumb.get("source")
		cats = " ".join(c.get("title", "") for c in p.get("categories") or [])
		if (
			src
			and _is_photo_url(src)
			and (thumb.get("width") or 0) >= 100
			and _title_matches(p.get("title"), query)
			and _is_food_related(p.get("title"), cats)
			and not _has_people(p.get("title"), cats)
			and not _is_bad_subject(p.get("title"), cats)
		):
			return src
	return None


def _search_commons_image(query):
	try:
		resp = requests.get(
			"https://commons.wikimedia.org/w/api.php",
			params={
				"action": "query",
				"generator": "search",
				"gsrsearch": query,
				"gsrnamespace": "6",
				"gsrlimit": "8",
				"prop": "imageinfo|categories",
				"cllimit": "50",
				"iiprop": "url|mime",
				"iiurlwidth": "400",
				"format": "json",
			},
			timeout=4,
			headers={"User-Agent": "teampro-catering/1.0 (https://catering.teamproit.com)"},
		)
		pages = (resp.json().get("query") or {}).get("pages") or {}
	except Exception:
		return None
	for p in sorted(pages.values(), key=lambda x: x.get("index", 99)):
		info = (p.get("imageinfo") or [{}])[0]
		cats = " ".join(c.get("title", "") for c in p.get("categories") or [])
		if (
			info.get("mime") == "image/jpeg"
			and info.get("thumburl")
			and _is_food_related(p.get("title"), cats)
			and not _has_people(p.get("title"), cats)
			and not _is_bad_subject(p.get("title"), cats)
			and _title_matches(p.get("title"), query)
		):
			return info["thumburl"]
	return None


@frappe.whitelist()
def get_dashboard_data():
	return {"kpis": get_kpis()}


def get_kpis():
	total_items = cint(frappe.db.count("Item", {"disabled": 0}))
	raw_materials = cint(
		frappe.db.count("Item", {"disabled": 0, "item_group": "Raw Material"})
	)
	total_boms = cint(frappe.db.count("BOM", {"docstatus": 1, "is_active": 1}))
	total_menus = cint(frappe.db.count("Product Bundle"))

	# Missing Recipe: non-raw-material items that don't have an active BOM
	missing_bom = frappe.db.sql(
		"""SELECT COUNT(*) FROM `tabItem` i
		WHERE i.disabled = 0
		AND i.item_group = 'Dish'
		AND NOT EXISTS (
			SELECT 1 FROM `tabBOM` b WHERE b.item = i.item_code AND b.is_active = 1 AND b.docstatus = 1
		)
		AND EXISTS (
			SELECT 1 FROM `tabItem Group` ig WHERE ig.name = i.item_group
		)"""
	)[0][0]

	return {
		"total_items": {"value": total_items, "trend": 0, "trend_label": "active"},
		"raw_materials": {"value": raw_materials, "trend": 0, "trend_label": "Raw Material group"},
		"total_boms": {"value": total_boms, "trend": 0, "trend_label": "active"},
		"total_menus": {"value": total_menus, "trend": 0, "trend_label": "bundles"},
		"missing_bom": {"value": int(missing_bom), "trend": 0, "trend_label": "items without a recipe"},
	}


@frappe.whitelist()
def get_items(search=None, item_group=None, limit=50, start=0):
	filters = {"disabled": 0, "item_group": ["!=", "Menu"]}
	if item_group and item_group != "All":
		filters["item_group"] = item_group
	if search:
		filters["item_name"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"Item",
		fields=["name", "item_name", "item_group", "stock_uom", "is_stock_item", "standard_rate", "image"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	if rows:
		item_codes = [r.name for r in rows]
		placeholders = ", ".join(["%s"] * len(item_codes))
		bom_items = {
			r.item for r in frappe.db.sql(
				f"""SELECT DISTINCT item FROM `tabBOM`
				WHERE item IN ({placeholders}) AND is_active = 1 AND docstatus = 1""",
				tuple(item_codes),
				as_dict=True,
			)
		}
		for r in rows:
			r["has_bom"] = r.name in bom_items

	total = frappe.db.count("Item", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_uoms():
	return [
		u.name
		for u in frappe.get_all("UOM", filters={"enabled": 1}, order_by="name asc")
	]


@frappe.whitelist()
def get_item_options(item_group=None):
	filters = {"disabled": 0}
	if item_group:
		filters["item_group"] = item_group
	return frappe.get_all(
		"Item",
		fields=["name", "item_name", "stock_uom"],
		filters=filters,
		order_by="item_name asc",
	)


def _create_item(item_name, item_code, item_group, stock_uom, standard_rate, description, is_stock_item=1):
	item_name = (item_name or "").strip()
	item_code = (item_code or "").strip() or item_name

	if not item_name:
		frappe.throw("Item Name is required")
	if not stock_uom:
		frappe.throw("UOM is required")

	doc = frappe.get_doc(
		{
			"doctype": "Item",
			"item_code": item_code,
			"item_name": item_name,
			"item_group": item_group,
			"stock_uom": stock_uom,
			"is_stock_item": cint(is_stock_item),
			"standard_rate": flt(standard_rate),
			"description": description or "",
		}
	)
	doc.insert()
	_attach_item_image(doc)
	return doc


def _attach_item_image(item_doc):
	try:
		url = _resolve_item_image(item_doc.item_name)
		if not url:
			return
		resp = requests.get(
			url,
			timeout=6,
			headers={"User-Agent": "teampro-catering/1.0 (https://catering.teamproit.com)"},
		)
		if resp.status_code != 200 or not resp.content or len(resp.content) > 5 * 1024 * 1024:
			return
		if not (resp.headers.get("Content-Type") or "").startswith("image/"):
			return

		ext = os.path.splitext(urlsplit(url).path)[1] or ".jpg"
		file_doc = frappe.get_doc(
			{
				"doctype": "File",
				"file_name": f"{item_doc.name}{ext}",
				"attached_to_doctype": "Item",
				"attached_to_name": item_doc.name,
				"attached_to_field": "image",
				"content": resp.content,
				"is_private": 0,
			}
		)
		file_doc.save(ignore_permissions=True)
		item_doc.db_set("image", file_doc.file_url)
	except Exception:
		frappe.log_error(title="Item image fetch failed")


def _parse_items(items):
	if isinstance(items, str):
		items = frappe.parse_json(items)
	return [
		{"item_code": (i.get("item_code") or "").strip(), "qty": flt(i.get("qty"))}
		for i in (items or [])
		if i.get("item_code")
	]


@frappe.whitelist()
def create_raw_material(item_name, item_code=None, stock_uom=None, standard_rate=0, description=None):
	doc = _create_item(
		item_name, item_code, "Raw Material", stock_uom, standard_rate, description, is_stock_item=1
	)
	return {"name": doc.name, "item_code": doc.item_code, "item_name": doc.item_name}


@frappe.whitelist()
def create_dish(item_name, item_code=None, stock_uom=None, standard_rate=0, description=None):
	doc = _create_item(
		item_name, item_code, "Dish", stock_uom, standard_rate, description, is_stock_item=1
	)
	return {"name": doc.name, "item_code": doc.item_code, "item_name": doc.item_name}


@frappe.whitelist()
def create_recipe(item=None, quantity=1, items=None):
	items = _parse_items(items)
	if not item:
		frappe.throw("Please select a dish")
	if not items:
		frappe.throw("Add at least one ingredient")

	company = frappe.defaults.get_global_default("company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)
	doc = frappe.get_doc(
		{
			"doctype": "BOM",
			"item": item,
			"quantity": flt(quantity) or 1,
			"company": company,
			"is_active": 1,
			"items": [{"item_code": i["item_code"], "qty": i["qty"]} for i in items],
		}
	)
	doc.insert()
	doc.submit()
	return {"name": doc.name, "item": doc.item, "item_name": doc.item_name}


@frappe.whitelist()
def create_menu(item_name, item_code=None, standard_rate=0, description=None, items=None):
	items = _parse_items(items)
	if not items:
		frappe.throw("Add at least one dish")

	item = _create_item(
		item_name, item_code, "Menu", "Nos", standard_rate, description, is_stock_item=0
	)
	bundle = frappe.get_doc(
		{
			"doctype": "Product Bundle",
			"new_item_code": item.name,
			"description": description or "",
			"items": [{"item_code": i["item_code"], "qty": i["qty"]} for i in items],
		}
	)
	bundle.insert()
	return {"name": bundle.name, "item_code": item.name, "item_name": item.item_name}


@frappe.whitelist()
def get_item_detail(item):
	doc = frappe.get_doc("Item", item)
	actual_qty = flt(
		frappe.db.sql(
			"SELECT COALESCE(SUM(actual_qty), 0) FROM `tabBin` WHERE item_code = %s", item
		)[0][0]
	)
	stock_by_warehouse = frappe.db.sql(
		"""SELECT b.warehouse, w.warehouse_name, b.actual_qty, b.projected_qty
		FROM `tabBin` b
		LEFT JOIN `tabWarehouse` w ON w.name = b.warehouse
		WHERE b.item_code = %s AND b.actual_qty != 0
		ORDER BY b.warehouse""",
		item,
		as_dict=True,
	)
	recipes = frappe.get_all(
		"BOM",
		filters={"item": item, "docstatus": ["!=", 2]},
		fields=["name", "quantity", "uom", "is_active", "is_default", "total_cost", "docstatus"],
		order_by="is_default desc, modified desc",
		limit=10,
	)
	used_in = frappe.db.sql(
		"""SELECT b.name, b.item, b.item_name, bi.qty, bi.uom
		FROM `tabBOM Item` bi
		JOIN `tabBOM` b ON b.name = bi.parent
		WHERE bi.item_code = %s AND b.docstatus != 2
		ORDER BY b.modified DESC LIMIT 10""",
		item,
		as_dict=True,
	)
	in_menus = frappe.db.sql(
		"""SELECT pb.name, pb.new_item_code, i.item_name, pbi.qty
		FROM `tabProduct Bundle Item` pbi
		JOIN `tabProduct Bundle` pb ON pb.name = pbi.parent
		LEFT JOIN `tabItem` i ON i.name = pb.new_item_code
		WHERE pbi.item_code = %s LIMIT 10""",
		item,
		as_dict=True,
	)
	return {
		"name": doc.name,
		"item_name": doc.item_name,
		"item_code": doc.item_code,
		"item_group": doc.item_group,
		"stock_uom": doc.stock_uom,
		"standard_rate": doc.standard_rate,
		"is_stock_item": doc.is_stock_item,
		"disabled": doc.disabled,
		"description": doc.description,
		"image": doc.image,
		"actual_qty": actual_qty,
		"stock_by_warehouse": stock_by_warehouse,
		"recipes": recipes,
		"used_in_recipes": used_in,
		"in_menus": in_menus,
	}


@frappe.whitelist()
def get_boms(search=None, status=None, limit=50, start=0):
	if status == "Draft":
		filters = {"docstatus": 0}
	elif status == "Inactive":
		filters = {"docstatus": 1, "is_active": 0}
	elif status == "All":
		filters = {"docstatus": ["!=", 2]}
	else:
		# default: show only active, submitted recipes
		filters = {"docstatus": 1, "is_active": 1}
	if search:
		filters["item_name"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"BOM",
		fields=["name", "item", "item_name", "quantity", "uom", "is_active", "is_default", "total_cost", "docstatus"],
		filters=filters,
		order_by="modified desc",
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)
	if rows:
		images = {
			i.name: i.image
			for i in frappe.get_all(
				"Item",
				filters={"name": ["in", list({r.item for r in rows})]},
				fields=["name", "image"],
			)
		}
		for r in rows:
			r["item_image"] = images.get(r.item)
	total = frappe.db.count("BOM", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_bom_detail(bom):
	doc = frappe.get_doc("BOM", bom)
	items = [
		{
			"item_code": i.item_code,
			"item_name": i.item_name,
			"qty": i.qty,
			"uom": i.uom,
			"rate": i.rate,
			"amount": i.amount,
		}
		for i in doc.items
	]
	return {
		"name": doc.name,
		"item": doc.item,
		"item_name": doc.item_name,
		"image": frappe.db.get_value("Item", doc.item, "image"),
		"quantity": doc.quantity,
		"uom": doc.uom,
		"is_active": doc.is_active,
		"is_default": doc.is_default,
		"total_cost": doc.total_cost,
		"items": items,
	}


@frappe.whitelist()
def get_bundles(search=None, limit=50, start=0):
	filters = {}
	if search:
		filters["new_item_code"] = ["like", f"%{search}%"]

	rows = frappe.get_all(
		"Product Bundle",
		fields=["name", "new_item_code", "description"],
		filters=filters,
		limit_page_length=cint(limit),
		limit_start=cint(start),
	)

	for b in rows:
		item = frappe.db.get_value("Item", b.new_item_code, ["item_name", "standard_rate", "image"], as_dict=True)
		b["item_name"] = item.item_name if item else b.new_item_code
		b["rate"] = item.standard_rate if item else 0
		b["item_image"] = item.image if item else None
		b["item_count"] = frappe.db.count("Product Bundle Item", {"parent": b.name})

	total = frappe.db.count("Product Bundle", filters)
	return {"rows": rows, "total": total}


@frappe.whitelist()
def get_bundle_detail(bundle):
	doc = frappe.get_doc("Product Bundle", bundle)
	items = [
		{"item_code": i.item_code, "qty": i.qty, "description": i.description}
		for i in doc.items
	]
	item = frappe.db.get_value("Item", doc.new_item_code, ["item_name", "standard_rate", "image"], as_dict=True)
	return {
		"name": doc.name,
		"new_item_code": doc.new_item_code,
		"item_name": item.item_name if item else doc.new_item_code,
		"rate": item.standard_rate if item else 0,
		"image": item.image if item else None,
		"description": doc.description,
		"items": items,
	}
