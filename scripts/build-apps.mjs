import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APPS_DIR = path.join(ROOT, 'apps');
const SITE_DIR = path.join(ROOT, 'site');
const DIST_DIR = path.join(ROOT, 'dist');

const SCHEMA_VERSION = 1;
const REPO_OWNER = 'imthor';
const REPO_NAME = 'apps';

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function isObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function formatSizeMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function validateReleaseManifest(slug, raw, filePath) {
  if (!isObject(raw)) fail(`${filePath}: root must be an object`);
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    fail(`${filePath}: schemaVersion must be ${SCHEMA_VERSION}`);
  }
  if (typeof raw.version !== 'string' || !raw.version.trim()) {
    fail(`${filePath}: version must be a non-empty string`);
  }
  if (!Number.isInteger(raw.versionCode) || raw.versionCode <= 0) {
    fail(`${filePath}: versionCode must be a positive integer`);
  }
  if (!Number.isInteger(raw.minSupportedVersionCode) || raw.minSupportedVersionCode <= 0) {
    fail(`${filePath}: minSupportedVersionCode must be a positive integer`);
  }
  if (typeof raw.publishedAt !== 'string' || !raw.publishedAt.trim()) {
    fail(`${filePath}: publishedAt must be an ISO timestamp string`);
  }
  const expectedPrefix = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/${slug}-`;
  if (typeof raw.apkUrl !== 'string' || !raw.apkUrl.startsWith(expectedPrefix)) {
    fail(`${filePath}: apkUrl must start with ${expectedPrefix}`);
  }
  if (typeof raw.sizeBytes !== 'number' || !Number.isFinite(raw.sizeBytes) || raw.sizeBytes <= 0) {
    fail(`${filePath}: sizeBytes must be a positive number`);
  }
  if (typeof raw.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(raw.sha256)) {
    fail(`${filePath}: sha256 must be a 64-character hex string`);
  }
  if (!Array.isArray(raw.releaseNotes) || !raw.releaseNotes.every((n) => typeof n === 'string')) {
    fail(`${filePath}: releaseNotes must be an array of strings`);
  }

  let changelog;
  if (raw.changelog !== undefined) {
    if (!Array.isArray(raw.changelog)) fail(`${filePath}: changelog must be an array`);
    const parsedEntries = raw.changelog
      .map((entry, idx) => {
        if (
          !isObject(entry) ||
          typeof entry.version !== 'string' ||
          !entry.version.trim() ||
          !Number.isInteger(entry.versionCode) ||
          entry.versionCode <= 0 ||
          !Array.isArray(entry.notes) ||
          !entry.notes.every((n) => typeof n === 'string')
        ) {
          fail(`${filePath}: invalid changelog entry at index ${idx}`);
        }
        const notes = entry.notes.map((n) => n.trim()).filter(Boolean);
        return {
          version: entry.version.trim(),
          versionCode: entry.versionCode,
          notes,
        };
      })
      .filter((entry) => entry.notes.length > 0);
    if (parsedEntries.length > 0) {
      parsedEntries.sort((a, b) => b.versionCode - a.versionCode);
      changelog = parsedEntries;
    }
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    version: raw.version.trim(),
    versionCode: raw.versionCode,
    minSupportedVersionCode: raw.minSupportedVersionCode,
    publishedAt: raw.publishedAt.trim(),
    apkUrl: raw.apkUrl.trim(),
    sizeBytes: raw.sizeBytes,
    sha256: raw.sha256.toLowerCase(),
    releaseNotes: raw.releaseNotes.map((n) => n.trim()).filter(Boolean),
    ...(changelog ? { changelog } : {}),
  };
}

function copyDirRecursive(src, dest, replacements = null) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, replacements);
    } else if (replacements && entry.name.endsWith('.html')) {
      let html = fs.readFileSync(srcPath, 'utf8');
      for (const [token, value] of Object.entries(replacements)) {
        html = html.split(token).join(value);
      }
      fs.writeFileSync(destPath, html, 'utf8');
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Clean dist
fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

if (!fs.existsSync(APPS_DIR)) {
  fail('apps/ directory not found');
}

const slugs = fs
  .readdirSync(APPS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
  .map((d) => d.name)
  .sort();

const appSummaries = [];

for (const slug of slugs) {
  const appDir = path.join(APPS_DIR, slug);
  const metaPath = path.join(appDir, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    fail(`Missing ${metaPath}`);
  }
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  if (!meta.name || meta.slug !== slug) {
    fail(`${metaPath}: must define "name" and matching "slug": "${slug}"`);
  }

  const releasePath = path.join(appDir, 'app-release.json');
  let release = null;
  if (fs.existsSync(releasePath)) {
    const raw = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
    release = validateReleaseManifest(slug, raw, releasePath);
    const v1Dir = path.join(DIST_DIR, slug, 'v1');
    fs.mkdirSync(v1Dir, { recursive: true });
    fs.writeFileSync(path.join(v1Dir, 'app.json'), JSON.stringify(release, null, 2) + '\n', 'utf8');
    console.log(`✓ ${slug}: emitted v1/app.json (v${release.version}, code ${release.versionCode})`);
  } else {
    console.log(`ℹ ${slug}: no app-release.json yet (pre-release landing page only)`);
  }

  const apkUrl = release ? release.apkUrl : `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
  const versionLabel = release
    ? `v${release.version} · Android APK · ${formatSizeMb(release.sizeBytes)}`
    : 'Coming soon · Android APK';
  const ctaLabel = release ? `Download v${release.version} (APK)` : 'View Releases on GitHub';

  const appSiteDir = path.join(appDir, 'site');
  if (fs.existsSync(appSiteDir)) {
    copyDirRecursive(appSiteDir, path.join(DIST_DIR, slug), {
      __APK_URL__: escapeHtml(apkUrl),
      __VERSION_LABEL__: escapeHtml(versionLabel),
      __CTA_LABEL__: escapeHtml(ctaLabel),
    });
  }

  appSummaries.push({
    slug,
    name: meta.name,
    tagline: meta.tagline || '',
    versionLabel,
    hasRelease: Boolean(release),
  });
}

// Build root hub page
const cardsHtml = appSummaries
  .map(
    (app) => `
      <a class="card" href="./${encodeURIComponent(app.slug)}/">
        <div class="card-head">
          <h2>${escapeHtml(app.name)}</h2>
          <span class="badge">${escapeHtml(app.versionLabel)}</span>
        </div>
        <p>${escapeHtml(app.tagline)}</p>
      </a>`,
  )
  .join('\n');

if (fs.existsSync(SITE_DIR)) {
  copyDirRecursive(SITE_DIR, DIST_DIR, {
    __APP_CARDS__: cardsHtml,
  });
}

// Write .nojekyll so GitHub Pages serves everything cleanly
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '');
console.log(`✓ Built dist/ with ${appSummaries.length} app(s).`);
