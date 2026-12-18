<template>
	<header class="delite-header">
		<div class="delite-header-left">
			<div class="delite-title">{{ title }}</div>
			<div class="delite-subtitle">
				Welcome back, <span>{{ user.name }}</span>!
			</div>
		</div>
		<div class="delite-header-right">
			<SearchBar />
			<div class="delite-icon-btn" @click="showNotifications">
				<i class="fa fa-bell" />
				<span v-if="notifications" class="delite-badge">{{ notifications }}</span>
			</div>
			<div class="delite-profile" @click="$emit('toggle-profile')">
				<div class="delite-avatar">{{ user.initials }}</div>
				<div class="delite-profile-text">
					<div class="delite-profile-name">{{ user.name }}</div>
				</div>
			</div>
		</div>
	</header>
</template>

<script setup>
import SearchBar from "./SearchBar.vue";

defineProps(["title", "user", "notifications"]);
defineEmits(["toggle-profile"]);

function showNotifications() {
	frappe.set_route("List", "Notification Log");
}
</script>
