# Academia de Managers · Hilfernova Agency

Portal web y frontend de la **Academia Manager de Hilfernova Agency** (Timo Club), configurado con despliegue automático en **GitHub Pages** mediante GitHub Actions.

## Enlaces

- **GitHub Pages:** `https://agenciahilfernovaagency-dotcom.github.io/Academia-managers-hilfernova/`
- **Portal oficial (Google Apps Script):** https://script.google.com/macros/s/AKfycbzPu0qyh2l2yQQkD4D5z2VqXEqTi4xSU9S4eJGs65Ub5f0_5FIh-baIorUjPhXKGOI/exec

## Estructura del proyecto

- `index.html`, `styles.css`, `app.js`, `config.js`, `favicon.svg` — Portal público de GitHub Pages y aplicación web en modo dual (`google.script.run`, API JSON o acceso directo al portal oficial).
- `.github/workflows/pages.yml` — Workflow de GitHub Actions que despliega automáticamente cada cambio en la rama `main`.
- `apps-script/Index.html` — Copia limpia del HTML original de Google Apps Script **con el error de sintaxis corregido** (se eliminó un carácter `<` suelto dentro de `<script>` entre `sendQuiz` y `saveProfile`).
- `apps-script/api-bridge.gs` — Puente JSON (`doPost`) opcional con lista blanca de funciones para conectar el inicio de sesión y los paneles directamente desde GitHub Pages.

## Importante sobre el despliegue actual de Google Apps Script

1. **Error de sintaxis en el HTML en vivo:** la versión publicada actualmente en Google Apps Script contiene un carácter `<` suelto dentro del bloque `<script>` (entre `sendQuiz` y `saveProfile`). Puedes pegar el archivo [`apps-script/Index.html`](./apps-script/Index.html) en tu editor de Apps Script y publicar una nueva versión para corregirlo.
2. **Integración directa en GitHub Pages (opcional):** el servidor actual de Apps Script solo expone `google.script.run` (y envía `x-frame-options: SAMEORIGIN`, por lo que no permite `<iframe>`). Por defecto, GitHub Pages muestra el portal oficial con enlace directo al acceso verificado. Si deseas que el login por código y el panel completo funcionen directamente dentro de GitHub Pages:
   1. Pega [`apps-script/api-bridge.gs`](./apps-script/api-bridge.gs) en tu archivo `Code.gs` de Google Apps Script.
   2. Implementa una nueva versión de la app web.
   3. Coloca la URL `/exec` en `API_URL` dentro de `config.js` y haz push a `main`.

## Despliegue automático

Cada `push` a `main` ejecuta `.github/workflows/pages.yml` y actualiza automáticamente el sitio en GitHub Pages. También puede lanzarse manualmente desde la pestaña **Actions**.

## Publicación automática en Google Apps Script

Se agregó `.github/workflows/deploy-apps-script.yml`. Cuando cambien los archivos de `apps-script/` en `main`, GitHub Actions podrá sincronizar el proyecto y actualizar la implementación web existente con `clasp`.

En la primera ejecución, si todavía no hay archivos `.gs` en el repositorio, el workflow descarga el backend que ya existe en el proyecto de Google Apps Script, lo incorpora a `apps-script/` y lo guarda en GitHub. Así no es necesario reconstruir ni copiar manualmente las 12 páginas de `Codigo1.gs`. En las ejecuciones siguientes, la versión guardada en GitHub será la fuente de publicación.

Antes de activar la publicación, configura estos secretos en **Settings → Secrets and variables → Actions → New repository secret**:

- `CLASP_SCRIPT_ID`: ID del proyecto Apps Script (no es la URL /exec).
- `CLASPRC_JSON`: contenido completo del archivo de autenticación `~/.clasprc.json` generado mediante `clasp login`. Nunca lo publiques en archivos del repositorio ni lo compartas en el chat.
- `CLASP_DEPLOYMENT_ID`: ID de la implementación web existente que se debe actualizar para conservar su URL.

Una vez configurados los tres secretos, abre **Actions → Deploy Google Apps Script → Run workflow** para la primera sincronización y publicación. Los cambios posteriores dentro de `apps-script/` se publicarán automáticamente.
