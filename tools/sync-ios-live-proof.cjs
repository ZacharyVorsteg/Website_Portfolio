#!/usr/bin/env node
// Count App Store listings that resolve on apps.apple.com at build time.
// Reads data/ios-apps.json and does not write the catalog, apps/, or data/.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'ios-apps.json');
const LANDINGS = path.join(ROOT, 'data', 'ios-app-landings.json');
const TRUSENDA_ID = '6754225499';
const UA = 'Mozilla/5.0 (compatible; zacharyvorsteg-build/1.0)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function storeUrl(id) {
  return `https://apps.apple.com/app/id${id}`;
}

function decode(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function nameFromTitle(html) {
  const match = html.match(/<title>([^<]+)<\/title>/i);
  if (!match) return '';
  return decode(match[1])
    .replace(/^‎/, '')
    .replace(/\s+App\s+-\s+App Store\s*$/i, '')
    .trim();
}

async function resolveApp(id) {
  const url = `https://apps.apple.com/us/app/id${id}`;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: 'text/html' },
    });
    if (response.status === 429 || response.status >= 500) {
      await sleep(1500 * attempt);
      continue;
    }
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`apps.apple.com returned ${response.status} for id ${id}`);
    }
    const html = await response.text();
    if (!/apps\.apple\.com\//.test(response.url) || !/App Store/i.test(html)) {
      return null;
    }
    return { id: String(id), name: nameFromTitle(html), url: storeUrl(id) };
  }
  throw new Error(`apps.apple.com kept rate-limiting id ${id}`);
}

function replaceCountMarkers(source, count) {
  return source.replace(
    /(<!--ios-live-count-->)(.*?)(<!--\/ios-live-count-->)/gs,
    `$1${count}$3`,
  );
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function proofList(apps) {
  return apps.map((app) => {
    const label = app.name || `App Store ID ${app.id}`;
    const external = /^https?:/.test(app.url);
    const attrs = external ? ' target="_blank" rel="noopener"' : '';
    return `                    <li><a href="${app.url}"${attrs}>${escapeHtml(label)}</a></li>`;
  }).join('\n');
}

function updateFile(relative, transform) {
  const file = path.join(ROOT, relative);
  const before = fs.readFileSync(file, 'utf8');
  const after = transform(before);
  if (after !== before) fs.writeFileSync(file, after);
}

async function main() {
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const landings = fs.existsSync(LANDINGS)
    ? JSON.parse(fs.readFileSync(LANDINGS, 'utf8')).pages
    : [];
  const landingById = new Map(landings.map((page) => [String(page.appStoreId), page]));
  const live = [];
  for (const app of data.apps) {
    if (!app.appStoreId) continue;
    const resolved = await resolveApp(app.appStoreId);
    if (resolved) {
      const id = String(app.appStoreId);
      const landing = landingById.get(id);
      let url = storeUrl(id);
      let name = resolved.name || `App Store ID ${id}`;
      if (id === TRUSENDA_ID) {
        url = 'https://trusenda.com';
        name = 'Trusenda';
      } else if (landing) {
        url = `/apps/${landing.slug}/`;
        name = landing.name;
      }
      live.push({ id, name, url });
    }
    await sleep(400);
  }
  if (!live.length) {
    throw new Error('No catalog apps resolved on apps.apple.com');
  }

  const count = String(live.length);
  const marked = [
    'index.html',
    'ios-app-developer/index.html',
    'facts/index.html',
    'results/index.html',
    'results/get-found/index.html',
    'results/do-more-with-less/index.html',
  ];
  for (const relative of marked) {
    updateFile(relative, (source) => replaceCountMarkers(source, count));
  }

  updateFile('ios-app-developer/index.html', (source) => source
    .replace(
      /<!--ios-live-apps-->[\s\S]*?<!--\/ios-live-apps-->/,
      `<!--ios-live-apps-->\n${proofList(live)}\n                    <!--/ios-live-apps-->`,
    )
    .replace(/\b\d+(?= listings resolved on the App Store)/g, count));

  updateFile('facts.json', (source) => source
    .replace(/"iosAppsLive": \d+/, `"iosAppsLive": ${count}`)
    .replace(/plus \d+ live iOS apps/, `plus ${count} live iOS apps`));

  updateFile('facts/index.html', (source) => source
    .replace(/plus (?:<!--ios-live-count-->)?\d+(?:<!--\/ios-live-count-->)? iOS apps live/g, `plus ${count} iOS apps live`));

  updateFile('llms.txt', (source) => source
    .replace(/plus (?:<!--ios-live-count-->)?\d+(?:<!--\/ios-live-count-->)? live iOS apps/, `plus ${count} live iOS apps`)
    .replace(/(?:<!--ios-live-count-->)?\d+(?:<!--\/ios-live-count-->)? listings resolved on the App Store/, `${count} listings resolved on the App Store`));

  console.log(`iOS live proof: ${count} App Store listings resolved on apps.apple.com`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
