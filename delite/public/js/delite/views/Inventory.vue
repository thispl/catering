<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-cubes" /> Inventory</div>
		<p>Raw material status, RM notifications, and recent receipts.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Raw Material Status</div>
			</div>
			<FilterBar placeholder="Search item..." @change="onFilterChange" />
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Store Stock - {{ storeWarehouse || "Mehta Stock Details" }}</div>
			</div>
			<DataTable :columns="storeColumns" :rows="storeRows" :row-click="rowClick" />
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
const storeRows = ref([]);
const storeWarehouse = ref("");

const columns = [
	{ key: "item_code", label: "Item" },
	{ key: "item_name", label: "Item Name" },
	{ key: "warehouse", label: "Warehouse" },
	{ key: "required_qty", label: "Required" },
	{ key: "available_qty", label: "Available" },
	{ key: "shortage_qty", label: "Shortage" },
	{ key: "mehta_qty", label: "Mehta Stock" },
	{ key: "uom", label: "UOM" },
	{ key: "status", label: "Status" },
];

const storeColumns = [
	{ key: "item_code", label: "Item" },
	{ key: "item_name", label: "Item Name" },
	{ key: "actual_qty", label: "Stock" },
	{ key: "uom", label: "UOM" },
	{ key: "rate", label: "Rate" },
	{ key: "value", label: "Value" },
];

async function loadRows() {
	const result = await call("delite.delite.page.inventory_dashboard.inventory_dashboard.get_raw_material_status", {
		search: filter.value.query,
		limit: 50,
		start: 0,
	});
	rows.value = result.rows || [];
}

async function loadStoreStock() {
	const result = await call("delite.delite.page.inventory_dashboard.inventory_dashboard.get_store_stock");
	storeRows.value = result.rows || [];
	storeWarehouse.value = result.warehouse || "";
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Item", row.item_code);
}

onMounted(() => {
	loadRows();
	loadStoreStock();
});
</script>
