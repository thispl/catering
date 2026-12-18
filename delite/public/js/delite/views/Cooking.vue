<template>
	<div class="delite-module">
		<div class="delite-section-title"><i class="fa fa-fire" /> Production / Cooking</div>
		<p>Work Orders and cooking queue. Use Stock Entry / Manufacture to finish production.</p>
		<div class="delite-section">
			<div class="delite-section-title-row">
				<div class="delite-section-title">Cooking Queue</div>
				<ActionButton variant="primary" icon="fa-plus" @click="createWorkOrder">New Work Order</ActionButton>
			</div>
			<CookingQueue :orders="rows" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import CookingQueue from "../components/CookingQueue.vue";
import ActionButton from "../components/ActionButton.vue";

const rows = ref([]);

async function loadRows() {
	const result = await frappe.db.get_list("Work Order", {
		fields: ["name", "production_item", "status", "qty", "produced_qty", "planned_start_date"],
		filters: { docstatus: ["!=", 2] },
		limit: 50,
		order_by: "planned_start_date desc",
	});
	rows.value = result || [];
}

function createWorkOrder() {
	frappe.new_doc("Work Order");
}

onMounted(loadRows);
</script>
