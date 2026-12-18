<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-shopping-cart" /> Sales & Orders</div>

		<div class="delite-kpi-grid delite-crm-kpis">
			<KpiCard
				v-for="card in kpiCards"
				:key="card.label"
				v-bind="card"
			/>
		</div>

		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Sales Orders</div>
				<ActionButton variant="primary" icon="fa-plus" @click="showModal = true">New Sales Order</ActionButton>
			</div>
			<FilterBar
				:filters="statusFilters"
				placeholder="Search customer..."
				@change="onFilterChange"
			/>
			<DataTable :columns="columns" :rows="rows" :row-click="rowClick">
				<template #status="{ row }">
					<span class="delite-status-badge" :style="{ background: statusColor(row.status, row.docstatus) }">
						{{ row.status }}
					</span>
					<button v-if="row.docstatus == 0" class="delite-btn-xs delite-confirm-btn" @click.stop="confirmSO(row)">
						<i class="fa fa-check" /> Confirm
					</button>
				</template>
			</DataTable>
		</div>

		<QuickOrderModal
			v-if="showModal"
			@close="showModal = false"
			@created="onOrderCreated"
		/>
	</div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import KpiCard from "../components/KpiCard.vue";
import DataTable from "../components/DataTable.vue";
import FilterBar from "../components/FilterBar.vue";
import ActionButton from "../components/ActionButton.vue";
import QuickOrderModal from "../components/QuickOrderModal.vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const { call } = useFrappeCall();
const data = ref({});
const rows = ref([]);
const filter = ref({});
const showModal = ref(false);

const statusFilters = [
	{ value: "All", label: "All" },
	{ value: "Draft", label: "Draft" },
	{ value: "Open", label: "Open" },
	{ value: "Delivered", label: "Delivered" },
];

const columns = [
	{ key: "name", label: "Order" },
	{ key: "customer_name", label: "Customer" },
	{ key: "transaction_date", label: "Date", type: "date" },
	{ key: "delivery_date", label: "Delivery", type: "date" },
	{ key: "ordered_qty", label: "Ordered" },
	{ key: "delivered_qty", label: "Delivered" },
	{ key: "open_qty", label: "Open" },
	{ key: "grand_total", label: "Total", type: "currency" },
	{ key: "status", label: "Status" },
];

const kpiCards = computed(() => {
	const k = data.value.kpis || {};
	return [
		{ label: "Total Orders", value: k.total_orders?.value, icon: "fa-shopping-bag", color: "#000081", trend: k.total_orders?.trend, trendLabel: k.total_orders?.trend_label },
		{ label: "Open Orders", value: k.open_orders?.value, icon: "fa-folder-open-o", color: "#f4a261", trend: k.open_orders?.trend, trendLabel: k.open_orders?.trend_label, route: "sales-order", filters: { docstatus: 1, status: ["not in", ["Completed", "Closed"]] } },
		{ label: "Sales This Month", value: k.sales_this_month?.value, icon: "fa-line-chart", color: "#7c3aed", money: true, trend: k.sales_this_month?.trend, trendLabel: k.sales_this_month?.trend_label },
		{ label: "Avg Order Value", value: k.avg_order_value?.value, icon: "fa-inr", color: "#2a9d8f", money: true },
	];
});

async function loadDashboard() {
	data.value = await call("delite.delite.page.sales_dashboard.sales_dashboard.get_dashboard_data");
}

async function loadRows() {
	const result = await call("delite.delite.page.sales_dashboard.sales_dashboard.get_sales_orders", {
		search: filter.value.query,
		status: filter.value.filter || "All",
		from_date: filter.value.from,
		to_date: filter.value.to,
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
	frappe.set_route("Form", "Sales Order", row.name);
}

function statusColor(status, docstatus) {
	if (docstatus == 0) return "#f4a261";
	if (["Completed", "Closed"].includes(status)) return "#2a9d8f";
	if (["Draft", "Not Started"].includes(status)) return "#999";
	return "#000081";
}

async function confirmSO(row) {
	try {
		const result = await call("delite.delite.page.sales_dashboard.sales_dashboard.confirm_sales_order", {
			sales_order: row.name,
		});
		frappe.show_alert({
			message: __("Sales Order {0} confirmed. Project: {1}", [row.name, result.project]),
			indicator: "green",
		});
		loadRows();
	} catch (e) {
		frappe.show_alert({ message: e?.message || "Could not confirm", indicator: "red" });
	}
}

function onOrderCreated(result) {
	showModal.value = false;
	frappe.show_alert({
		message: __("Sales Order {0} created", [result.name]),
		indicator: "green",
	});
	frappe.set_route("Form", "Sales Order", result.name);
}

onMounted(() => {
	loadDashboard();
	loadRows();
});
</script>
