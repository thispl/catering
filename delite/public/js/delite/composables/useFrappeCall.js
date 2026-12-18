import { ref } from "vue";

export function useFrappeCall() {
	const loading = ref(false);
	const error = ref(null);

	async function call(method, args = {}) {
		loading.value = true;
		error.value = null;
		try {
			const r = await frappe.call({ method, args });
			loading.value = false;
			return r.message;
		} catch (e) {
			loading.value = false;
			error.value = e;
			throw e;
		}
	}

	return { loading, error, call };
}
