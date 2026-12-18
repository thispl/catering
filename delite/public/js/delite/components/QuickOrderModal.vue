<template>
	<div class="delite-modal-overlay" @click.self="$emit('close')">
		<div class="delite-modal">
			<div class="delite-modal-header">
				<div class="delite-modal-title"><i class="fa fa-plus" /> New Sales Order</div>
				<div class="delite-modal-close" @click="$emit('close')"><i class="fa fa-times" /></div>
			</div>
			<div class="delite-modal-body">
				<div class="delite-form-row">
					<label>Customer</label>
					<input
						type="text"
						class="delite-input"
						placeholder="Search customer..."
						v-model="customerSearch"
						@input="debouncedSearchCustomers"
					/>
					<div v-if="customers.length" class="delite-suggestions">
						<div v-for="c in customers" :key="c.name" class="delite-suggestion" @click="selectCustomer(c)">
							{{ c.customer_name }}
						</div>
					</div>
				</div>
				<div class="delite-form-row">
					<label>Order Date</label>
					<input type="date" class="delite-input" v-model="orderDate" />
				</div>
				<div class="delite-form-row">
					<label>Delivery Date</label>
					<input type="date" class="delite-input" v-model="deliveryDate" />
				</div>
				<div class="delite-form-row">
					<label>Project Name</label>
					<input type="text" class="delite-input" v-model="projectName" placeholder="Optional project name" />
				</div>

				<div class="delite-form-row">
					<label>Add Item / Bundle</label>
					<input
						type="text"
						class="delite-input"
						placeholder="Search menu bundle or item..."
						v-model="itemSearch"
						@input="debouncedSearchItems"
					/>
					<div v-if="bundles.length || items.length" class="delite-suggestions">
						<div v-for="b in bundles" :key="b.name" class="delite-suggestion" @click="addBundle(b)">
							<b>{{ b.new_item_code }}</b> — {{ b.item_name }} (Bundle)
						</div>
						<div v-for="it in items" :key="it.item_code" class="delite-suggestion" @click="addItem(it)">
							{{ it.item_code }} — {{ it.item_name }}
						</div>
					</div>
				</div>

				<div class="delite-order-lines">
					<div v-for="(line, i) in lines" :key="i" class="delite-order-line">
						<div class="delite-line-name">{{ line.item_name }}</div>
						<input type="number" class="delite-input delite-qty" v-model.number="line.qty" min="1" />
						<input type="number" class="delite-input delite-rate" v-model.number="line.rate" placeholder="Rate" />
						<button class="delite-btn-icon" @click="removeLine(i)"><i class="fa fa-trash" /></button>
					</div>
				</div>
			</div>
			<div class="delite-modal-footer">
				<div v-if="error" class="delite-modal-error">{{ error }}</div>
				<button class="delite-btn" :disabled="saving" @click="create">{{ saving ? 'Creating...' : 'Create Sales Order' }}</button>
			</div>
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const emit = defineEmits(["close", "created"]);
const { call } = useFrappeCall();

const customerSearch = ref("");
const customers = ref([]);
const selectedCustomer = ref(null);
const orderDate = ref(frappe.datetime.nowdate());
const deliveryDate = ref(frappe.datetime.add_days(frappe.datetime.nowdate(), 1));
const projectName = ref("");
const itemSearch = ref("");
const bundles = ref([]);
const items = ref([]);
const lines = ref([]);
const saving = ref(false);
const error = ref(null);

let debounceC, debounceI;

function debouncedSearchCustomers() {
	clearTimeout(debounceC);
	debounceC = setTimeout(searchCustomers, 300);
}

async function searchCustomers() {
	if (!customerSearch.value) {
		customers.value = [];
		return;
	}
	const result = await frappe.db.get_list("Customer", {
		fields: ["name", "customer_name"],
		filters: { customer_name: ["like", `%${customerSearch.value}%`] },
		limit: 10,
	});
	customers.value = result || [];
}

function selectCustomer(c) {
	selectedCustomer.value = c;
	customerSearch.value = c.customer_name;
	customers.value = [];
}

function debouncedSearchItems() {
	clearTimeout(debounceI);
	debounceI = setTimeout(searchItems, 300);
}

async function searchItems() {
	if (!itemSearch.value) {
		bundles.value = [];
		items.value = [];
		return;
	}
	const result = await call("delite.delite.page.sales_dashboard.sales_dashboard.get_menu_bundles", { search: itemSearch.value });
	bundles.value = result.bundles || [];
	items.value = result.items || [];
}

function addBundle(b) {
	lines.value.push({ item_code: b.new_item_code, item_name: b.item_name, qty: 1, rate: b.rate || 0 });
	clearItemSearch();
}

function addItem(it) {
	lines.value.push({ item_code: it.item_code, item_name: it.item_name, qty: 1, rate: it.standard_rate || 0 });
	clearItemSearch();
}

function clearItemSearch() {
	itemSearch.value = "";
	bundles.value = [];
	items.value = [];
}

function removeLine(i) {
	lines.value.splice(i, 1);
}

async function create() {
	error.value = null;
	if (!selectedCustomer.value) {
		error.value = "Select a customer";
		return;
	}
	if (!lines.value.length) {
		error.value = "Add at least one item";
		return;
	}
	saving.value = true;
	try {
		const result = await call("delite.delite.page.sales_dashboard.sales_dashboard.create_sales_order", {
			customer: selectedCustomer.value.name,
			order_date: orderDate.value,
			delivery_date: deliveryDate.value,
			project_name: projectName.value,
			items: lines.value,
		});
		emit("created", result);
	} catch (e) {
		error.value = e?.message || "Could not create sales order";
	} finally {
		saving.value = false;
	}
}

onMounted(() => {
	orderDate.value = frappe.datetime.nowdate();
	deliveryDate.value = frappe.datetime.add_days(frappe.datetime.nowdate(), 1);
});
</script>
