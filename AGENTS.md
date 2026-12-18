# DELITE Catering — Agent Notes

## Build & Asset commands

The DELITE Vue SPA is built with Frappe's esbuild (same pattern as Frappe's own `print_format_builder`):

```bash
cd /home/frappe/frappe/catering-bench
node apps/frappe/esbuild/esbuild.js --files delite/delite_app.bundle.js,delite/delite_app.bundle.css
```

After any `Page` JSON/JS change:

```bash
bench --site catering.teamproit.com migrate
```

Then rebuild assets.

## After changes — clear caches & reload workers

This site runs behind gunicorn (`--preload`) + nginx via supervisor; developer_mode is OFF, so:

- After rebuilding JS/CSS bundles, run `bench --site catering.teamproit.com clear-cache` — `assets_json` is cached in Redis and stale hashes 404 ("DELITE bundle not found").
- After changing any Python file, reload the web workers: `kill -HUP <gunicorn master pid>` (find via `ps aux | grep "127.0.0.1:8012"`). `supervisorctl` is root-only; new/changed whitelisted API methods 500 until workers reload.
- Browser needs a hard refresh (Ctrl+Shift+R) to pick up the new boot/assets.

## Architecture

- Single Frappe Page `delite` at `delite/delite/delite/page/delite/`.
- Vue 3 SPA mounted in `delite/delite/public/js/delite_app.bundle.js`.
- Components and views live in `delite/delite/public/js/delite/`.
- Global styles in `delite/delite/public/css/delite_app.bundle.css`.
- `hooks.py` sets `app_home = "/app/delite"`.

## Routing

The SPA reads `frappe.get_route()` and uses `frappe.set_route("delite", <module>)` for navigation.
Supported modules: dashboard, crm, sales, scheduling, mrp, procurement, inventory, cooking, delivery, finance, hr, reports.

## APIs

Existing `delite.delite.page.<module>_<dashboard>.<module>_<dashboard>.<method>` whitelisted methods are reused.

## Notes

- This POC uses Vue 3 SFCs bundled by Frappe esbuild and custom Frappe-UI-style components.
- The in-house `@framework/ui` design rules recommend composing `frappe-ui` atoms via a Vite frontend for production.
