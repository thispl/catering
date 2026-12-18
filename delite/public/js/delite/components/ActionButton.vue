<template>
	<button class="delite-action-button" :class="variant" @click="$emit('click')">
		<i v-if="icon" class="fa" :class="icon" />
		<slot />
	</button>
</template>

<script setup>
defineProps(["icon", "variant"]);
defineEmits(["click"]);
</script>
