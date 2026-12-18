<template>
	<div class="delite-search">
		<i class="fa fa-search" />
		<input
			type="text"
			class="delite-search-input"
			placeholder="Search..."
			v-model="query"
			@keyup.enter="search"
		/>
	</div>
</template>

<script setup>
import { ref } from "vue";

const query = ref("");

function search() {
	if (!query.value) return;
	frappe.set_route("List", "Sales Order", { customer_name: ["like", `%${query.value}%`] });
}
</script>
