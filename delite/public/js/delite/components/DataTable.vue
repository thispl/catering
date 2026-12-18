<template>
	<div class="delite-data-table">
		<table>
			<thead>
				<tr>
					<th v-for="col in columns" :key="col.key">{{ col.label }}</th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="(row, idx) in rows" :key="row.name || idx" @click="onRowClick(row)">
					<td v-for="col in columns" :key="col.key">
						<slot :name="col.key" :row="row" :value="row[col.key]">
							{{ format(row[col.key], col) }}
						</slot>
					</td>
				</tr>
				<tr v-if="!rows.length">
					<td :colspan="columns.length" class="delite-empty-cell">No data</td>
				</tr>
			</tbody>
		</table>
	</div>
</template>

<script setup>
const props = defineProps(["columns", "rows", "rowClick"]);

function format(value, col) {
	if (value == null) return "";
	if (col.type === "currency") {
		return frappe.format(value, { fieldtype: "Currency" }, { inline: 1 });
	}
	if (col.type === "date") {
		return frappe.format(value, { fieldtype: "Date" });
	}
	return value;
}

function onRowClick(row) {
	if (props.rowClick) props.rowClick(row);
}
</script>
