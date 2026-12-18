<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-id-card" /> HR & Payroll</div>
		<p>Employees and payroll.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Employees</div>
				<ActionButton variant="primary" icon="fa-plus" @click="createEmployee">New Employee</ActionButton>
			</div>
			<FilterBar placeholder="Search employee..." @change="onFilterChange" />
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
	{ key: "name", label: "Employee" },
	{ key: "employee_name", label: "Name" },
	{ key: "department", label: "Department" },
	{ key: "designation", label: "Designation" },
	{ key: "status", label: "Status" },
];

async function loadRows() {
	const result = await frappe.db.get_list("Employee", {
		fields: ["name", "employee_name", "department", "designation", "status"],
		filters: { status: "Active" },
		limit: 50,
	});
	rows.value = result || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Employee", row.name);
}

function createEmployee() {
	frappe.new_doc("Employee");
}

onMounted(loadRows);
</script>
