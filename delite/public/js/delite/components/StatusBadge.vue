<template>
	<span class="delite-status-badge" :style="{ background: color }">{{ status }}</span>
</template>

<script setup>
const props = defineProps(["status"]);

const statusColors = {
	Draft: "#999",
	Submitted: "#000081",
	Completed: "#2a9d8f",
	"In Process": "#f4a261",
	"Not Started": "#f4a261",
	Cancelled: "#e63946",
	Closed: "#999",
	Pending: "#f4a261",
	"Partially Ordered": "#f4a261",
	Received: "#2a9d8f",
	Paid: "#2a9d8f",
	Unpaid: "#e63946",
	Overdue: "#e63946",
};

const color = statusColors[props.status] || "#64748b";
</script>
