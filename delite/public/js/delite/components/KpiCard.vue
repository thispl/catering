<template>
	<div class="delite-kpi-card" :data-route="route" :data-filters="JSON.stringify(filters || {})" @click="clickCard">
		<div class="delite-kpi-icon" :style="{ background: `${color}15`, color: color }">
			<i class="fa" :class="icon" />
		</div>
		<div class="delite-kpi-label">{{ label }}</div>
		<div class="delite-kpi-value">{{ formattedValue }}</div>
		<div v-if="trend" class="delite-kpi-trend" :class="trendClass">
			<i class="fa" :class="trendIcon" />
			{{ Math.abs(trend) }}% {{ trendLabel }}
		</div>
	</div>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps(["label", "value", "icon", "color", "money", "trend", "trendLabel", "route", "filters"]);

const formattedValue = computed(() => {
	if (props.money) {
		return frappe.format(props.value || 0, { fieldtype: "Currency" }, { inline: 1 });
	}
	return props.value || 0;
});

const trendClass = computed(() => {
	if (!props.trend || props.trend === 0) return "delite-trend-flat";
	return props.trend > 0 ? "delite-trend-up" : "delite-trend-down";
});

const trendIcon = computed(() => {
	if (!props.trend || props.trend === 0) return "fa-minus";
	return props.trend > 0 ? "fa-arrow-up" : "fa-arrow-down";
});

function clickCard() {
	if (!props.route) return;
	frappe.route_options = props.filters || {};
	if (props.route.endsWith("-dashboard")) {
		frappe.set_route(props.route);
	} else {
		frappe.set_route("List", props.route);
	}
}
</script>
