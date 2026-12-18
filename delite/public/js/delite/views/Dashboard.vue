<template>
	<div class="delite-dashboard">
		<div class="delite-section delite-filter-section">
			<FilterBar
				placeholder="Search customer..."
				@change="onFilterChange"
			/>
		</div>

		<div class="delite-kpi-grid">
			<KpiCard
				v-for="card in kpiCards"
				:key="card.label"
				v-bind="card"
			/>
		</div>

		<div class="delite-middle-grid">
			<BusinessFlow :stages="businessFlow" />
			<div class="delite-section">
				<div class="delite-section-title-row">
					<div class="delite-section-title"><i class="fa fa-line-chart" /> Sales Overview <span class="delite-muted">(This Month)</span></div>
					<select v-model="salesPeriod" class="delite-period-select" @change="refreshSalesOverview">
						<option value="this_month">This Month</option>
						<option value="last_month">Last Month</option>
					</select>
				</div>
				<div ref="chartRef" id="delite-sales-chart"></div>
			</div>
		</div>

		<div class="delite-bottom-grid">
			<div class="delite-section delite-action-section">
				<div class="delite-section-title"><i class="fa fa-bolt" /> Action Required</div>
				<div class="delite-list">
					<div v-for="item in actions" :key="item.label" class="delite-list-row" :data-route="item.route" @click="openAction(item)">
						<div class="delite-list-left">
							<div class="delite-list-icon" :style="{ background: `${item.color}15`, color: item.color }">
								<i class="fa" :class="item.icon" />
							</div>
							<div class="delite-list-label">{{ item.label }}</div>
						</div>
						<div class="delite-list-badge" :style="{ background: `${item.color}15`, color: item.color }">{{ item.count || 0 }}</div>
					</div>
				</div>
			</div>

			<div class="delite-section delite-activity-section">
				<div class="delite-section-title-row">
					<div class="delite-section-title"><i class="fa fa-history" /> Recent Activities</div>
					<button class="delite-btn-xs" @click="viewAllActivity">View All</button>
				</div>
				<div class="delite-activity-list">
					<div v-for="event in recentActivity" :key="event.name" class="delite-activity-row" @click="openActivity(event)">
						<div class="delite-activity-icon"><i class="fa" :class="activityIcon(event.doctype)" /></div>
						<div class="delite-activity-body">
							<div class="delite-activity-title">{{ event.title }}</div>
							<div class="delite-activity-ref">{{ event.reference }}</div>
						</div>
						<div class="delite-activity-right">
							<StatusBadge :status="event.status" />
							<div class="delite-activity-date">{{ event.date }}</div>
						</div>
					</div>
				</div>
			</div>

			<div class="delite-section">
				<div class="delite-section-title-row">
					<div class="delite-section-title"><i class="fa fa-trophy" /> Top Customers <span class="delite-muted">(This Month)</span></div>
					<button class="delite-btn-xs" @click="viewAllCustomers">View All</button>
				</div>
				<div class="delite-customer-list">
					<div v-for="(c, i) in topCustomers" :key="c.customer" class="delite-customer-row" @click="openCustomer(c)">
						<div class="delite-customer-rank">{{ i + 1 }}.</div>
						<div class="delite-customer-name">{{ c.customer_name }}</div>
						<div class="delite-customer-amount">{{ formatMoney(c.total) }}</div>
					</div>
				</div>
			</div>
		</div>

		<div class="delite-secondary-row">
			<DashboardCard
				v-for="card in secondaryStats"
				:key="card.label"
				v-bind="card"
			/>
		</div>
	</div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick } from "vue";
import KpiCard from "../components/KpiCard.vue";
import BusinessFlow from "../components/BusinessFlow.vue";
import DashboardCard from "../components/DashboardCard.vue";
import StatusBadge from "../components/StatusBadge.vue";
import FilterBar from "../components/FilterBar.vue";
import { useFrappeCall } from "../composables/useFrappeCall.js";

const { call } = useFrappeCall();
const data = ref({});
const salesPeriod = ref("this_month");
const chartRef = ref(null);
const filter = ref({});

function onFilterChange(f) {
	filter.value = f;
	refreshDashboard();
}

const kpiCards = computed(() => {
	const k = data.value.kpis || {};
	return [
		{ label: "Total Orders", value: k.total_orders?.value, icon: "fa-shopping-bag", color: "#000081", trend: k.total_orders?.trend, trendLabel: k.total_orders?.trend_label, route: "sales-order" },
		{ label: "Open Orders", value: k.open_orders?.value, icon: "fa-folder-open-o", color: "#f4a261", trend: k.open_orders?.trend, trendLabel: k.open_orders?.trend_label, route: "sales-order", filters: { docstatus: 1, status: ["not in", ["Completed", "Closed"]] } },
		{ label: "Scheduled Orders", value: k.scheduled_orders?.value, icon: "fa-calendar-check-o", color: "#2a9d8f", trend: k.scheduled_orders?.trend, trendLabel: k.scheduled_orders?.trend_label, route: "delite-order-schedule" },
		{ label: "RM Pending", value: k.rm_pending?.value, icon: "fa-hourglass-half", color: "#e63946", trend: k.rm_pending?.trend, trendLabel: k.rm_pending?.trend_label, route: "material-request", filters: { docstatus: 0, material_request_type: "Purchase" } },
		{ label: "Cooking Today", value: k.cooking_today?.value, icon: "fa-fire", color: "#f4a261", trend: k.cooking_today?.trend, trendLabel: k.cooking_today?.trend_label, route: "work-order", filters: { docstatus: 1, status: "In Process" } },
		{ label: "Deliveries Today", value: k.deliveries_today?.value, icon: "fa-truck", color: "#000081", trend: k.deliveries_today?.trend, trendLabel: k.deliveries_today?.trend_label, route: "delivery-note", filters: { docstatus: 1 } },
		{ label: "Sales (This Month)", value: k.sales_total?.value, icon: "fa-line-chart", color: "#7c3aed", trend: k.sales_total?.trend, trendLabel: k.sales_total?.trend_label, route: "sales-order", money: true, filters: { docstatus: 1 } },
		{ label: "Receivables", value: k.receivables?.value, icon: "fa-credit-card", color: "#f4a261", trend: k.receivables?.trend, trendLabel: k.receivables?.trend_label, route: "sales-invoice", money: true, filters: { docstatus: 1, outstanding_amount: [">", 0] } },
	];
});

const businessFlow = computed(() => {
	const f = data.value.business_flow || {};
	return [
		{ key: "sales_order", label: "Sales Order", count: f.sales_order, icon: "fa-shopping-bag", route: "sales" },
		{ key: "scheduling", label: "Scheduling", count: f.scheduling, icon: "fa-calendar", route: "scheduling" },
		{ key: "mrp", label: "MRP", count: f.mrp, icon: "fa-cogs", route: "mrp" },
		{ key: "procurement", label: "Procurement", count: f.procurement, icon: "fa-shopping-cart", route: "procurement" },
		{ key: "inventory", label: "Inventory", count: f.stock, icon: "fa-cubes", route: "inventory" },
		{ key: "cooking", label: "Cooking", count: f.cooking, icon: "fa-fire", route: "cooking" },
		{ key: "delivery", label: "Delivery", count: f.delivery, icon: "fa-truck", route: "delivery" },
		{ key: "billing", label: "Billing", count: f.invoice, icon: "fa-file-text-o", route: "finance" },
		{ key: "finance", label: "Finance", count: f.payment, icon: "fa-inr", route: "finance" },
	];
});

const actions = computed(() => {
	const a = data.value.actions || {};
	return [
		{ label: "RM Shortage", count: a.rm_shortage, icon: "fa-exclamation-triangle", color: "#e63946", route: "material-request" },
		{ label: "RM Available for Cooking", count: a.rm_ready, icon: "fa-check-circle", color: "#2a9d8f", route: "work-order" },
		{ label: "Cooking Pending", count: a.cooking_pending, icon: "fa-clock-o", color: "#f4a261", route: "work-order" },
		{ label: "Delivery Pending", count: a.delivery_pending, icon: "fa-truck", color: "#000081", route: "sales-order" },
		{ label: "Invoice Pending", count: a.invoice_pending, icon: "fa-file-text-o", color: "#7c3aed", route: "sales-order" },
	];
});

const recentActivity = computed(() => data.value.recent_activity || []);
const topCustomers = computed(() => data.value.top_customers || []);

const secondaryStats = computed(() => {
	const s = data.value.secondary_stats || {};
	return [
		{ label: "MR Pending", data: s.mr_pending, icon: "fa-file-text-o", color: "#e63946" },
		{ label: "RFQ Pending", data: s.rfq_pending, icon: "fa-envelope-o", color: "#7c3aed" },
		{ label: "PO Pending", data: s.po_pending, icon: "fa-shopping-cart", color: "#2a9d8f" },
		{ label: "PR Pending", data: s.pr_pending, icon: "fa-truck", color: "#000081" },
		{ label: "Cooking In Progress", data: s.cooking_in_progress, icon: "fa-fire", color: "#f4a261" },
		{ label: "Ready for Delivery", data: s.ready_for_delivery, icon: "fa-truck", color: "#000081" },
		{ label: "Payments Received", data: s.payments_received, icon: "fa-inr", color: "#2a9d8f", money: true },
	];
});

const activityIcon = (doctype) => ({
	"Sales Order": "fa-shopping-bag",
	"Production Plan": "fa-cogs",
	"Purchase Receipt": "fa-truck",
	"Work Order": "fa-fire",
	"Delivery Note": "fa-truck",
})[doctype] || "fa-file-o";

function formatMoney(v) {
	return frappe.format(v, { fieldtype: "Currency" }, { inline: 1 });
}

function openAction(item) {
	frappe.set_route("List", item.route);
}

function openActivity(event) {
	frappe.set_route("Form", event.doctype, event.name);
}

function openCustomer(c) {
	frappe.set_route("Form", "Customer", c.customer);
}

function viewAllActivity() {
	frappe.set_route("List", "Sales Order");
}

function viewAllCustomers() {
	frappe.set_route("List", "Customer");
}

function renderChart() {
	const overview = data.value.sales_overview;
	if (!overview || !chartRef.value || typeof frappe.Chart === "undefined") return;
	new frappe.Chart(chartRef.value, {
		data: { labels: overview.labels, datasets: [{ name: "Sales", values: overview.values }] },
		type: "line",
		height: 220,
		colors: ["#000081"],
		lineOptions: { regionFill: 1, hideDots: 0 },
		axisOptions: { xAxisMode: "tick", xIsSeries: 1 },
	});
}

async function refreshDashboard() {
	data.value = await call("delite.delite.page.management_dashboard.management_dashboard.get_dashboard_data", {
		from_date: filter.value.from,
		to_date: filter.value.to,
	});
	nextTick(renderChart);
}

async function refreshSalesOverview() {
	const overview = await call("delite.delite.page.management_dashboard.management_dashboard.get_sales_overview", { period: salesPeriod.value });
	data.value.sales_overview = overview;
	nextTick(renderChart);
}

onMounted(refreshDashboard);
watch(() => data.value.sales_overview, renderChart);
</script>
