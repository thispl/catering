<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-money" /> Finance</div>
		<p>Outstanding invoices and payment entries.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Sales Invoices</div>
				<ActionButton variant="primary" icon="fa-plus" @click="createInvoice">New Sales Invoice</ActionButton>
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
	{ key: "name", label: "Invoice" },
	{ key: "customer_name", label: "Customer" },
	{ key: "posting_date", label: "Date", type: "date" },
	{ key: "grand_total", label: "Total", type: "currency" },
	{ key: "outstanding_amount", label: "Outstanding", type: "currency" },
	{ key: "status", label: "Status" },
];

async function loadRows() {
	const result = await frappe.db.get_list("Sales Invoice", {
		fields: ["name", "customer_name", "posting_date", "grand_total", "outstanding_amount", "status"],
		filters: { docstatus: 1 },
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
	frappe.set_route("Form", "Sales Invoice", row.name);
}

function createInvoice() {
	frappe.new_doc("Sales Invoice");
}

onMounted(loadRows);
</script>
