<template>
	<div class="delite-cooking-queue">
		<div v-for="wo in orders" :key="wo.name" class="delite-cooking-card" @click="open(wo)">
			<div class="delite-cooking-title">{{ wo.production_item }}</div>
			<div class="delite-cooking-meta">
				<span>{{ wo.name }}</span>
				<StatusBadge :status="wo.status" />
			</div>
			<div class="delite-cooking-progress" v-if="wo.qty">
				<div class="delite-cooking-progress-bar" :style="{ width: progress(wo) + '%' }"></div>
			</div>
		</div>
	</div>
</template>

<script setup>
import { computed } from "vue";
import StatusBadge from "./StatusBadge.vue";

const props = defineProps(["orders"]);

function progress(wo) {
	const produced = wo.produced_qty || 0;
	const qty = wo.qty || 1;
	return Math.min(100, (produced / qty) * 100);
}

function open(wo) {
	frappe.set_route("Form", "Work Order", wo.name);
}
</script>
