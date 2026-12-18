<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-calendar" /> Scheduling</div>
		<p>Schedule open sales order quantities against dates.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Schedule Board</div>
			</div>
			<FilterBar placeholder="Search order..." @change="onFilterChange" />
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const { call } = useFrappeCall();
const rows = ref([]);
const filter = ref({});

const columns = [
	{ key: "sales_order", label: "Sales Order" },
	{ key: "customer_name", label: "Customer" },
	{ key: "item_code", label: "Item" },
	{ key: "total_qty", label: "Total" },
	{ key: "scheduled_qty", label: "Scheduled" },
	{ key: "open_qty", label: "Open" },
	{ key: "delivery_date", label: "Delivery", type: "date" },
];

async function loadRows() {
	const result = await call("delite.delite.page.scheduling_dashboard.scheduling_dashboard.get_schedule_board", {
		week_start: filter.value.from,
		search: filter.value.query,
	});
	rows.value = result.rows || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Sales Order", row.sales_order);
}

onMounted(loadRows);
</script>
