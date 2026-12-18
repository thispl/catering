<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-truck" /> Delivery & Billing</div>
		<p>Delivery Notes / POS and Sales Invoices.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Delivery Notes</div>
				<ActionButton variant="primary" icon="fa-plus" @click="createDelivery">New Delivery Note</ActionButton>
			</div>
			<FilterBar placeholder="Search customer..." @change="onFilterChange" />
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";
import ActionButton from "../components/ActionButton.vue";

const rows = ref([]);
const filter = ref({});

const columns = [
	{ key: "name", label: "Delivery" },
	{ key: "customer_name", label: "Customer" },
	{ key: "posting_date", label: "Date", type: "date" },
	{ key: "grand_total", label: "Total", type: "currency" },
	{ key: "status", label: "Status" },
];

async function loadRows() {
	const result = await frappe.db.get_list("Delivery Note", {
		fields: ["name", "customer_name", "posting_date", "grand_total", "status"],
		filters: { docstatus: ["!=", 2] },
		limit: 50,
		order_by: "posting_date desc",
	});
	rows.value = result || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Delivery Note", row.name);
}

function createDelivery() {
	frappe.new_doc("Delivery Note");
}

onMounted(loadRows);
</script>
