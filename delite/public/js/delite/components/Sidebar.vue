<template>
	<aside class="delite-sidebar">
		<div class="delite-logo">
			<img src="/assets/delite/TEAMPRO_New.png" alt="TEAMPRO" />
		</div>
		<nav class="delite-nav">
			<div
				v-for="item in navItems"
				:key="item.key"
				class="delite-nav-item"
				:class="{ active: active === item.key }"
				@click="$emit('navigate', item.key)"
			>
				<i class="fa" :class="item.icon" />
				<span>{{ item.label }}</span>
			</div>
		</nav>
		<div class="delite-nav-item delite-settings-item" @click="goToSettings">
			<i class="fa fa-cog" />
			<span>Settings</span>
		</div>
	</aside>
</template>

<script setup>
defineProps(["navItems", "active"]);
defineEmits(["navigate"]);

function goToSettings() {
	frappe.set_route("Workspaces");
}
</script>
