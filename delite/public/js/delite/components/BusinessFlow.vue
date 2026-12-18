<template>
	<div class="delite-section delite-flow-section">
		<div class="delite-section-title"><i class="fa fa-random" /> Business Flow</div>
		<div class="delite-flow-container">
			<div
				v-for="(stage, index) in stages"
				:key="stage.key"
				class="delite-flow-step"
				@click="goTo(stage)"
			>
				<div class="delite-flow-icon"><i class="fa" :class="stage.icon" /></div>
				<div class="delite-flow-label">{{ stage.label }}</div>
				<div v-if="index < stages.length - 1" class="delite-flow-arrow">
					<i class="fa fa-arrow-right" />
				</div>
			</div>
		</div>
	</div>
</template>

<script setup>
const props = defineProps(["stages"]);

function goTo(stage) {
	if (stage.external) {
		frappe.set_route(stage.route);
	} else if (stage.route) {
		frappe.set_route("delite", stage.route);
	}
}
</script>
