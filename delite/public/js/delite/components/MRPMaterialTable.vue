<template>
	<DataTable :columns="columns" :rows="rows" @row-click="openRow" />
</template>

<script setup>
import DataTable from "./DataTable.vue";

const props = defineProps(["rows"]);

const columns = [
	{ key: "item_code", label: "Item" },
	{ key: "item_name", label: "Item Name" },
	{ key: "required_qty", label: "Required Qty" },
	{ key: "available_qty", label: "Available Qty" },
	{ key: "shortage", label: "Shortage" },
	{ key: "warehouse", label: "Warehouse" },
];

function openRow(row) {
	frappe.set_route("Form", "Item", row.item_code);
}
</script>
