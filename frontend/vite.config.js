import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import frappeui from 'frappe-ui/vite'

export default defineConfig({
	plugins: [vue(), ...frappeui({ buildConfig: false })],
	base: '/assets/delite/frontend/',
	build: {
		outDir: '../delite/public/frontend',
		emptyOutDir: true,
		rollupOptions: {
			output: {
				entryFileNames: 'js/delite_app.js',
				chunkFileNames: 'js/[name].js',
				assetFileNames: (info) => {
					if (info.name && info.name.endsWith('.css')) {
						return 'css/delite_app.css'
					}
					return 'assets/[name][extname]'
				},
			},
		},
	},
})
