<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-bar-chart" /> Reports</div>
		<p>ERPNext reports for catering operations.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Available Reports</div>
			</div>
			<FilterBar placeholder="Search report..." @change="onFilterChange" />
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";

const rows = ref([]);
const filter = ref({});

const columns = [
	{ key: "name", label: "Report" },
	{ key: "report_name", label: "Name" },
	{ key: "report_type", label: "Type" },
	{ key: "ref_doctype", label: "DocType" },
];

async function loadRows() {
	const result = await frappe.db.get_list("Report", {
		fields: ["name", "report_name", "report_type", "ref_doctype"],
		filters: { disabled: 0 },
		limit: 50,
	});
	rows.value = result || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("query-report", row.name);
}

onMounted(loadRows);
</script>
