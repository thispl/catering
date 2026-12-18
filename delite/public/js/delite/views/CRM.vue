<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-users" /> CRM</div>

		<div class="delite-kpi-grid delite-crm-kpis">
			<KpiCard
				v-for="card in kpiCards"
				:key="card.label"
				v-bind="card"
			/>
		</div>

		<div class="delite-section">
			<div class="delite-tabs">
				<div
					v-for="tab in tabs"
					:key="tab.key"
					class="delite-tab"
					:class="{ active: activeTab === tab.key }"
					@click="activeTab = tab.key"
				>
					{{ tab.label }}
				</div>
			</div>
			<FilterBar
				:filters="tabFilters"
				placeholder="Search..."
				@change="onFilterChange"
			/>
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick" />
		</div>
	</div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import KpiCard from "../components/KpiCard.vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const { call } = useFrappeCall();
const data = ref({});
const activeTab = ref("customers");
const filter = ref({ query: "", from: "", to: "" });

const tabs = [
	{ key: "customers", label: "Customers", method: "delite.delite.page.crm_dashboard.crm_dashboard.get_customers" },
	{ key: "leads", label: "Leads", method: "delite.delite.page.crm_dashboard.crm_dashboard.get_leads" },
	{ key: "opportunities", label: "Opportunities", method: "delite.delite.page.crm_dashboard.crm_dashboard.get_opportunities" },
];

const tabFilters = [
	{ value: "All", label: "All" },
	{ value: "Open", label: "Open" },
	{ value: "Converted", label: "Converted" },
];

const kpiCards = computed(() => {
	const k = data.value.kpis || {};
	return [
		{ label: "Total Leads", value: k.total_leads?.value, icon: "fa-user-plus", color: "#7c3aed", trend: k.new_leads?.trend, trendLabel: "vs last month" },
		{ label: "Opportunities", value: k.opportunities?.value, icon: "fa-handshake-o", color: "#2a9d8f" },
		{ label: "Customers", value: k.customers?.value, icon: "fa-users", color: "#000081" },
		{ label: "Conversion Rate", value: k.conversion_rate?.value + "%", icon: "fa-percent", color: "#f4a261" },
	];
});

const columns = computed(() => {
	if (activeTab.value === "customers") {
		return [
			{ key: "customer_name", label: "Customer" },
			{ key: "customer_group", label: "Group" },
			{ key: "customer_type", label: "Type" },
			{ key: "mobile_no", label: "Mobile" },
			{ key: "email_id", label: "Email" },
		];
	}
	if (activeTab.value === "leads") {
		return [
			{ key: "lead_name", label: "Lead" },
			{ key: "company_name", label: "Company" },
			{ key: "status", label: "Status" },
			{ key: "email_id", label: "Email" },
			{ key: "mobile_no", label: "Mobile" },
		];
	}
	return [
		{ key: "party_name", label: "Party" },
		{ key: "customer_name", label: "Customer" },
		{ key: "opportunity_amount", label: "Amount", type: "currency" },
		{ key: "status", label: "Status" },
		{ key: "transaction_date", label: "Date", type: "date" },
	];
});

const rows = ref([]);

async function loadDashboard() {
	data.value = await call("delite.delite.page.crm_dashboard.crm_dashboard.get_dashboard_data");
}

async function loadRows() {
	const tab = tabs.find((t) => t.key === activeTab.value);
	const params = {
		search: filter.value.query,
		from_date: filter.value.from,
		to_date: filter.value.to,
		limit: 50,
		start: 0,
	};
	if (activeTab.value === "customers") {
		params.customer_group = filter.value.filter || "All";
	} else if (filter.value.filter && filter.value.filter !== "All") {
		params.status = filter.value.filter;
	}
	const result = await call(tab.method, params);
	rows.value = result.rows || [];
}

function onFilterChange(f) {
	filter.value = f;
	loadRows();
}

function rowClick(row) {
	const doctype = activeTab.value === "customers" ? "Customer" : activeTab.value === "leads" ? "Lead" : "Opportunity";
	frappe.set_route("Form", doctype, row.name);
}

onMounted(() => {
	loadDashboard();
	loadRows();
});

watch(activeTab, loadRows);
</script>
