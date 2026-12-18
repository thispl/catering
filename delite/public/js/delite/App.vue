<template>
	<div class="delite-app">
		<Sidebar :active="activeModule" :nav-items="navItems" @navigate="goTo" />
		<div class="delite-main">
			<Header
				:title="activeTitle"
				:user="user"
				:notifications="notifications"
				@toggle-profile="openProfile"
			/>
			<div class="delite-content">
				<component :is="activeView" v-if="loaded" />
				<div v-else class="delite-loading">
					<div class="delite-spinner" />
					<p>Loading DELITE…</p>
				</div>
			</div>
		</div>
	</div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, markRaw, defineExpose } from "vue";
import Sidebar from "./components/Sidebar.vue";
import Header from "./components/Header.vue";
import Dashboard from "./views/Dashboard.vue";
import CRM from "./views/CRM.vue";
import Sales from "./views/Sales.vue";
import Scheduling from "./views/Scheduling.vue";
import MRP from "./views/MRP.vue";
import Procurement from "./views/Procurement.vue";
import Inventory from "./views/Inventory.vue";
import Cooking from "./views/Cooking.vue";
import Delivery from "./views/Delivery.vue";
import Finance from "./views/Finance.vue";
import HR from "./views/HR.vue";
import Reports from "./views/Reports.vue";

const props = defineProps(["page"]);

const loaded = ref(false);
const activeModule = ref("dashboard");
const notifications = ref(0);

const user = ref({
	name: frappe.session.user_fullname || frappe.session.user,
	email: frappe.session.user,
	initials: getInitials(frappe.session.user_fullname || frappe.session.user),
});

function getInitials(name) {
	return name
		.split(" ")
		.map((w) => w[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();
}

const navItems = ref([
	{ key: "dashboard", label: "Dashboard", icon: "fa-home" },
	{ key: "crm", label: "CRM", icon: "fa-users" },
	{ key: "sales", label: "Sales & Orders", icon: "fa-shopping-cart" },
	{ key: "scheduling", label: "Scheduling", icon: "fa-calendar" },
	{ key: "mrp", label: "MRP", icon: "fa-cogs" },
	{ key: "procurement", label: "Procurement", icon: "fa-shopping-bag" },
	{ key: "inventory", label: "Inventory", icon: "fa-cubes" },
	{ key: "cooking", label: "Production / Cooking", icon: "fa-fire" },
	{ key: "delivery", label: "Delivery & Billing", icon: "fa-truck" },
	{ key: "finance", label: "Finance", icon: "fa-money" },
	{ key: "hr", label: "HR & Payroll", icon: "fa-id-card" },
	{ key: "reports", label: "Reports", icon: "fa-bar-chart" },
]);

const moduleLabels = {
	dashboard: "Management Dashboard",
	crm: "CRM",
	sales: "Sales & Orders",
	scheduling: "Scheduling",
	mrp: "MRP",
	procurement: "Procurement",
	inventory: "Inventory",
	cooking: "Production / Cooking",
	delivery: "Delivery & Billing",
	finance: "Finance",
	hr: "HR & Payroll",
	reports: "Reports",
};

const activeTitle = computed(() => moduleLabels[activeModule.value] || "DELITE");

const views = {
	dashboard: markRaw(Dashboard),
	crm: markRaw(CRM),
	sales: markRaw(Sales),
	scheduling: markRaw(Scheduling),
	mrp: markRaw(MRP),
	procurement: markRaw(Procurement),
	inventory: markRaw(Inventory),
	cooking: markRaw(Cooking),
	delivery: markRaw(Delivery),
	finance: markRaw(Finance),
	hr: markRaw(HR),
	reports: markRaw(Reports),
};

const activeView = computed(() => views[activeModule.value] || views.dashboard);

function syncRoute() {
	const route = frappe.get_route() || [];
	const module = route[1] || "dashboard";
	if (module && views[module]) {
		activeModule.value = module;
	} else {
		activeModule.value = "dashboard";
	}
}

function goTo(key) {
	frappe.set_route("delite", key);
}

function openProfile() {
	frappe.set_route("Form", "User", frappe.session.user);
}

function applyChrome() {
	document.body.classList.add("delite-fullscreen");
	$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head").hide();
}

function cleanupChrome() {
	document.body.classList.remove("delite-fullscreen");
	$("#navbar, .navbar, .body-sidebar-container, .body-sidebar, .workspace-sidebar, .standard-sidebar-wrapper, .page-head").show();
}

function updateNotifications() {
	frappe.db.count("Notification Log", { for_user: frappe.session.user, read: 0 }).then((count) => {
		notifications.value = count || 0;
	});
}

let routeHandler;
let popstateHandler;

onMounted(() => {
	loaded.value = true;
	applyChrome();
	syncRoute();
	updateNotifications();

	routeHandler = () => syncRoute();
	popstateHandler = () => setTimeout(syncRoute, 50);

	frappe.router.on("change", routeHandler);
	$(window).on("popstate", popstateHandler);
});

onUnmounted(() => {
	cleanupChrome();
	if (routeHandler) frappe.router.off("change", routeHandler);
	$(window).off("popstate", popstateHandler);
});

defineExpose({ syncRoute, applyChrome });
</script>
