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

function formatDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function validateReleaseManifest(slug, raw, filePath, releaseRepo = null) {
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

  let expectedPrefix;
  if (releaseRepo) {
    if (typeof releaseRepo !== 'string' || !releaseRepo.startsWith(`${REPO_OWNER}/`)) {
      fail(`${filePath}: releaseRepo must belong to ${REPO_OWNER}/`);
    }
    expectedPrefix = `https://github.com/${releaseRepo}/releases/download/`;
  } else {
    expectedPrefix = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/download/${slug}-`;
  }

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

function renderPlayStoreBadge(playStore) {
  if (!isObject(playStore) || !playStore.status) return '';
  const iconSvg =
    '<svg class="play-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M4.5 3.4a1.5 1.5 0 0 0-1.5 1.5v14.2a1.5 1.5 0 0 0 2.26 1.29l12.4-7.1a1.5 1.5 0 0 0 0-2.58L5.26 3.61A1.5 1.5 0 0 0 4.5 3.4Z"/>' +
    '</svg>';
  const label = escapeHtml(
    playStore.label ||
      (playStore.status === 'live' ? 'Google Play' : 'Play Store · In Closed Testing')
  );
  if (playStore.status === 'live' && typeof playStore.url === 'string' && playStore.url.trim()) {
    return `<a class="badge badge-play badge-play-live" href="${escapeHtml(playStore.url.trim())}" target="_blank" rel="noopener noreferrer">${iconSvg}<span>${label}</span></a>`;
  }
  return `<span class="badge badge-play">${iconSvg}<span>${label}</span></span>`;
}

function renderReleaseNotesHtml(release) {
  if (!release || !release.releaseNotes || release.releaseNotes.length === 0) {
    return '';
  }
  const items = release.releaseNotes
    .map((note) => `        <li>${escapeHtml(note)}</li>`)
    .join('\n');
  return `<ul class="notes-list">\n${items}\n      </ul>`;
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
    release = validateReleaseManifest(slug, raw, releasePath, meta.releaseRepo || null);
    const v1Dir = path.join(DIST_DIR, slug, 'v1');
    fs.mkdirSync(v1Dir, { recursive: true });
    fs.writeFileSync(path.join(v1Dir, 'app.json'), JSON.stringify(release, null, 2) + '\n', 'utf8');
    console.log(`✓ ${slug}: emitted v1/app.json (v${release.version}, code ${release.versionCode})`);
  } else {
    console.log(`ℹ ${slug}: no app-release.json yet (pre-release landing page only)`);
  }

  const isCli = meta.platform === 'cli';
  const apkUrl = isCli
    ? meta.ctaUrl || meta.releaseUrl || `https://github.com/${REPO_OWNER}/${slug}`
    : release
      ? release.apkUrl
      : `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
  const releaseUrl =
    meta.releaseUrl ||
    (release
      ? `https://github.com/${meta.releaseRepo || `${REPO_OWNER}/${REPO_NAME}`}/releases`
      : `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`);
  const versionLabel = isCli
    ? meta.versionLabel || 'CLI Tool'
    : release
      ? `v${release.version} · Android APK · ${formatSizeMb(release.sizeBytes)}`
      : 'Coming soon · Android APK';
  const ctaLabel = isCli
    ? meta.ctaLabel || 'View Project'
    : release
      ? `Download v${release.version} (APK)`
      : 'View Releases on GitHub';
  const publishedDate = release ? formatDate(release.publishedAt) : '';
  const hasIcon = fs.existsSync(path.join(appDir, 'site', 'icon.png'));
  const playStoreHtml = renderPlayStoreBadge(meta.playStore);

  const appSiteDir = path.join(appDir, 'site');
  if (fs.existsSync(appSiteDir)) {
    copyDirRecursive(appSiteDir, path.join(DIST_DIR, slug), {
      __APK_URL__: escapeHtml(apkUrl),
      __VERSION_LABEL__: escapeHtml(versionLabel),
      __CTA_LABEL__: escapeHtml(ctaLabel),
      __RELEASE_URL__: escapeHtml(releaseUrl),
      __PUBLISHED_DATE__: escapeHtml(publishedDate),
      __SHA256__: escapeHtml(release ? release.sha256 : ''),
      __RELEASE_NOTES__: renderReleaseNotesHtml(release),
      __PLAY_STORE_BADGE__: playStoreHtml,
    });
  }

  appSummaries.push({
    slug,
    order: typeof meta.order === 'number' ? meta.order : Number.MAX_SAFE_INTEGER,
    name: meta.name,
    platform: meta.platform || 'android',
    category: meta.category || '',
    tagline: meta.tagline || '',
    summary: meta.summary || meta.tagline || '',
    versionLabel,
    ctaLabel,
    apkUrl,
    releaseUrl,
    publishedDate,
    installCommand: meta.installCommand || '',
    playStoreHtml,
    hasIcon,
    hasRelease: Boolean(release) || isCli,
    isCli,
    links: Array.isArray(meta.links) ? meta.links : [],
  });
}

appSummaries.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

function renderCardHtml(app) {
  const slugEncoded = encodeURIComponent(app.slug);
  const iconHtml = app.hasIcon
    ? `<a class="icon-link" href="./${slugEncoded}/" aria-label="${escapeHtml(app.name)} details">
          <img class="app-icon" src="./${slugEncoded}/icon.png" alt="${escapeHtml(app.name)} logo" width="54" height="54" decoding="async" />
        </a>`
    : app.isCli
      ? `<a class="icon-link" href="./${slugEncoded}/" aria-label="${escapeHtml(app.name)} details">
          <span class="app-icon tool-icon-glyph" aria-hidden="true">&gt;_</span>
        </a>`
      : '';
  const categoryHtml = app.category
    ? `<span class="pill">${escapeHtml(app.category)}</span>`
    : '';
  const badgeClass = app.hasRelease ? 'badge badge-live' : 'badge';

  const extraLinks = [
    `<a class="link-chip" href="./${slugEncoded}/">${app.isCli ? 'Details' : 'App Page'}</a>`,
    ...(!app.isCli && app.hasRelease
      ? [
          `<a class="link-chip" href="${escapeHtml(app.releaseUrl)}" target="_blank" rel="noopener noreferrer">GitHub Release</a>`,
          `<a class="link-chip" href="./${slugEncoded}/v1/app.json">v1/app.json</a>`,
        ]
      : []),
    ...app.links.map((link) => {
      const attrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a class="link-chip" href="${escapeHtml(link.href)}"${attrs}>${escapeHtml(link.label)}</a>`;
    }),
  ].join('\n            ');

  const ctaAttrs = app.isCli ? ' target="_blank" rel="noopener noreferrer"' : '';
  const installHtml = app.installCommand
    ? `<code class="install-cmd">${escapeHtml(app.installCommand)}</code>`
    : '';

  return `
      <article class="app-card">
        <div class="card-top">
          ${iconHtml}
          <div class="card-main">
            <div class="card-head">
              <div class="title-group">
                <h2><a href="./${slugEncoded}/">${escapeHtml(app.name)}</a></h2>
                ${categoryHtml}
              </div>
              <div class="badge-group">
                ${app.playStoreHtml}
                <span class="${badgeClass}">${escapeHtml(app.versionLabel)}</span>
              </div>
            </div>
            <p class="summary">${escapeHtml(app.summary)}</p>
          </div>
        </div>
        <div class="card-actions">
          <div class="cta-row">
            <a class="btn-primary" href="${escapeHtml(app.apkUrl)}"${ctaAttrs}>${escapeHtml(app.ctaLabel)}</a>
            ${installHtml}
          </div>
          <div class="meta-links">
            ${extraLinks}
          </div>
        </div>
      </article>`;
}

const androidApps = appSummaries.filter((a) => !a.isCli);
const cliTools = appSummaries.filter((a) => a.isCli);

// Build root hub page
const cardsHtml = androidApps.map(renderCardHtml).join('\n');
const toolCardsHtml = cliTools.map(renderCardHtml).join('\n');

if (fs.existsSync(SITE_DIR)) {
  const countLabel = `${appSummaries.length} ${appSummaries.length === 1 ? 'project' : 'projects'}`;
  copyDirRecursive(SITE_DIR, DIST_DIR, {
    __APP_CARDS__: cardsHtml,
    __TOOL_CARDS__: toolCardsHtml,
    __APP_COUNT__: escapeHtml(countLabel),
    __TOTAL_COUNT__: String(appSummaries.length),
    __ANDROID_COUNT__: String(androidApps.length),
    __TOOL_COUNT__: String(cliTools.length),
  });
}

// Write .nojekyll so GitHub Pages serves everything cleanly
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '');
console.log(`✓ Built dist/ with ${appSummaries.length} app(s).`);
