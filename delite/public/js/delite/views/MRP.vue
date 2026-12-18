<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-cogs" /> MRP</div>
		<p>Production planning and material requirements.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Production Plans</div>
				<div class="delite-actions">
					<ActionButton icon="fa-cogs" @click="runMRP">Run MRP / Create MRs</ActionButton>
					<ActionButton variant="primary" icon="fa-plus" @click="createPlan">New Production Plan</ActionButton>
				</div>
			</div>
			<FilterBar placeholder="Search..." @change="onFilterChange" />
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";
import ActionButton from "../components/ActionButton.vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const { call, loading } = useFrappeCall();
const rows = ref([]);
const filter = ref({});

const columns = [
	{ key: "name", label: "Plan" },
	{ key: "status", label: "Status" },
	{ key: "posting_date", label: "Date", type: "date" },
	{ key: "docstatus", label: "Docstatus" },
];

async function loadRows() {
	const result = await frappe.db.get_list("Production Plan", {
		fields: ["name", "status", "posting_date", "docstatus"],
		filters: { docstatus: ["!=", 2] },
		limit: 50,
	});
	rows.value = result || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	frappe.set_route("Form", "Production Plan", row.name);
}

function createPlan() {
	frappe.new_doc("Production Plan");
}

async function runMRP() {
	const from_date = filter.value.from || frappe.datetime.nowdate();
	const to_date = filter.value.to || frappe.datetime.add_days(from_date, 7);
	try {
		const result = await call("delite.delite.page.mrp_dashboard.mrp_dashboard.create_material_requests", {
			from_date,
			to_date,
		});
		if (result.created && result.created.length) {
			frappe.show_alert({
				message: __("Created {0} Material Request(s): {1}", [result.created.length, result.created.join(", ")]),
				indicator: "green",
			});
		} else {
			frappe.show_alert({ message: result.message || "No shortages", indicator: "orange" });
		}
	} catch (e) {
		frappe.show_alert({ message: e?.message || "MRP failed", indicator: "red" });
	}
}

onMounted(loadRows);
</script>
