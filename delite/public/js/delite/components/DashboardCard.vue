<template>
	<div class="delite-secondary-card" :data-route="data?.route" :data-filters="JSON.stringify(data?.filters || {})" @click="clickCard">
		<div class="delite-secondary-icon" :style="{ background: `${color}15`, color: color }">
			<i class="fa" :class="icon" />
		</div>
		<div class="delite-secondary-body">
			<div class="delite-secondary-label">{{ label }}</div>
			<div class="delite-secondary-value">{{ formattedValue }}</div>
			<div class="delite-secondary-link">View Details</div>
		</div>
	</div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps(["label", "data", "icon", "color", "money"]);

const formattedValue = computed(() => {
	if (props.money) {
		return frappe.format(props.data?.value || 0, { fieldtype: "Currency" }, { inline: 1 });
	}
	return props.data?.value || 0;
});

function clickCard() {
	if (!props.data?.route) return;
	frappe.route_options = props.data.filters || {};
	frappe.set_route("List", props.data.route);
}
</script>
