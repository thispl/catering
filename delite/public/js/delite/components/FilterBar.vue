<template>
	<div class="delite-filter-bar">
		<div class="delite-filter-group">
			<select v-if="filters && filters.length" v-model="selected" class="delite-select" @change="update">
				<option v-for="f in filters" :key="f.value" :value="f.value">{{ f.label }}</option>
			</select>
			<input
				type="text"
				class="delite-input"
				:placeholder="placeholder"
				v-model="query"
				@input="debouncedUpdate"
			/>
		</div>
		<div class="delite-date-range">
			<input type="date" class="delite-date-input" v-model="from" @change="update" />
			<span class="delite-date-sep">→</span>
			<input type="date" class="delite-date-input" v-model="to" @change="update" />
		</div>
	</div>
</template>

<script setup>
import { ref, onMounted } from "vue";

const props = defineProps(["filters", "placeholder"]);
const emit = defineEmits(["change"]);

const selected = ref((props.filters && props.filters[0]?.value) || "");
const query = ref("");
const from = ref("");
const to = ref("");

let debounce;

function debouncedUpdate() {
	clearTimeout(debounce);
	debounce = setTimeout(update, 300);
}

function update() {
	emit("change", {
		filter: selected.value,
		query: query.value,
		from: from.value,
		to: to.value,
	});
}
</script>
