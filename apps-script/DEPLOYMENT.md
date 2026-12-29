# Google Apps Script deployment

The deployment workflow is configured in `.github/workflows/deploy-apps-script.yml`.

The first run imports the current `.gs` backend from the configured Google Apps Script project before syncing the repository and updating the existing web app deployment. Do not replace the imported backend with a partial file.
