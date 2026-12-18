<template>
	<div class="delite-notification-card" @click="open">
		<div class="delite-notification-icon"><i class="fa" :class="icon" /></div>
		<div class="delite-notification-body">
			<div class="delite-notification-title">{{ title }}</div>
			<div class="delite-notification-message">{{ message }}</div>
		</div>
		<div class="delite-notification-time">{{ time }}</div>
	</div>
</template>

<script setup>
const props = defineProps(["title", "message", "icon", "time", "link"]);

function open() {
	if (props.link) {
		frappe.set_route(props.link);
	}
}
</script>
