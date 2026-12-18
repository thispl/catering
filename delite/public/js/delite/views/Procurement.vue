<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-shopping-bag" /> Procurement</div>
		<p>Material Request → RFQ → Supplier Quotation → PO → PR / PI.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Material Requirements</div>
			</div>
			<FilterBar placeholder="Search item..." @change="onFilterChange" />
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
	{ key: "material_request", label: "MR" },
	{ key: "item_code", label: "Item" },
	{ key: "item_name", label: "Item Name" },
	{ key: "qty", label: "Required" },
	{ key: "available_qty", label: "Available" },
	{ key: "shortage_qty", label: "Shortage" },
	{ key: "warehouse", label: "Warehouse" },
];

async function loadRows() {
	const result = await call("delite.delite.page.procurement_dashboard.procurement_dashboard.get_material_requirement", {
		search: filter.value.query,
		limit: 50,
		start: 0,
	});
	rows.value = result.rows || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Material Request", row.material_request);
}

onMounted(loadRows);
</script>
