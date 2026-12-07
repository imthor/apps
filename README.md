# Apps Distribution Hub (`imthor/apps`)

Central public distribution repository for Android APKs, update manifests, and app landing pages published via GitHub Pages at:

```text
https://imthor.github.io/apps/
```

## Structure

- `apps/<slug>/meta.json` — app display metadata (`name`, `slug`, `tagline`, `platform`).
- `apps/<slug>/app-release.json` — current release manifest (validated and emitted to `dist/<slug>/v1/app.json`).
- `apps/<slug>/site/` — per-app landing page (`index.html` supports `__APK_URL__`, `__VERSION_LABEL__`, `__CTA_LABEL__`).
- `site/index.html` — root hub index page.
- `scripts/build-apps.mjs` — validates all manifests and builds `dist/`.
- `.github/workflows/publish-pages.yml` — builds and deploys `dist/` to GitHub Pages on pushes to `main`.

## Release Convention

- GitHub Release tag: `<slug>-v<version>` (e.g. `worship-cast-local-v0.1.0`)
- APK asset name: `<slug>-v<version>.apk`
- Update manifest URL: `https://imthor.github.io/apps/<slug>/v1/app.json`

## One-time GitHub Setup

Enable **Settings → Pages → Source: GitHub Actions** on `imthor/apps`.

## Local Build & Preview

```sh
npm run build
npm run serve
```
