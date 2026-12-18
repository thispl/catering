<template>
	<div class="delite-order-card" @click="open">
		<div class="delite-order-header">
			<div class="delite-order-id">{{ order.name }}</div>
			<StatusBadge :status="order.status" />
		</div>
		<div class="delite-order-customer">{{ order.customer_name || order.customer }}</div>
		<div class="delite-order-meta">
			<span><i class="fa fa-calendar" /> {{ formatDate(order.transaction_date || order.posting_date) }}</span>
			<span v-if="order.grand_total"><i class="fa fa-inr" /> {{ formatMoney(order.grand_total) }}</span>
		</div>
	</div>
</template>

<script setup>
const props = defineProps(["order"]);

function formatDate(d) {
	return d ? frappe.format(d, { fieldtype: "Date" }) : "";
}

function formatMoney(v) {
	return frappe.format(v, { fieldtype: "Currency" }, { inline: 1 });
}

function open() {
	frappe.set_route("Form", "Sales Order", props.order.name);
}
</script>
