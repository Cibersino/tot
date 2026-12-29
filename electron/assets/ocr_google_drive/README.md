# Bundled Google OCR Credentials

Place the maintainer-provided desktop OAuth `credentials.json` in this directory to use Google OCR during development or to package a production build:

- expected file name: `credentials.json`
- expected runtime contract:
  - desktop OAuth client
  - system browser
  - loopback callback
  - PKCE
  - `client_secret` included

Important rules:

- Do not commit the real `credentials.json` to git.
- `.gitignore` excludes `electron/assets/ocr_google_drive/credentials.json`.
- Main reads this resource directly from the application directory or from `app.asar` in a packaged build.
- The user authorization token is stored separately under `app.getPath('userData')/config/ocr_google_drive/token.json`.
- End users authorize Google OCR through the system browser.
